const http = require('node:http');
const fs = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');

// Load a small local .env file without adding a runtime dependency.
try {
  for (const line of require('node:fs').readFileSync(require('node:path').join(__dirname, '.env'), 'utf8').split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Z][A-Z0-9_]*)\s*=\s*(.*)\s*$/);
    if (match && !process.env[match[1]]) process.env[match[1]] = match[2].replace(/^['"]|['"]$/g, '');
  }
} catch { /* .env is optional */ }

const root = __dirname;
const publicDir = path.join(root, 'public');
const dataDir = path.join(root, 'data');
const storePath = path.join(dataDir, 'meetings.json');
const port = Number(process.env.PORT || 4173);

function send(res, status, body, type = 'application/json') {
  res.writeHead(status, { 'Content-Type': type, 'Cache-Control': 'no-store' });
  res.end(type === 'application/json' ? JSON.stringify(body) : body);
}

async function readBody(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > 26 * 1024 * 1024) throw new Error('Upload is limited to 25 MB.');
    chunks.push(chunk);
  }
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8')); }
  catch { throw new Error('The request payload was invalid.'); }
}

async function meetings() {
  await fs.mkdir(dataDir, { recursive: true });
  try { return JSON.parse(await fs.readFile(storePath, 'utf8')); }
  catch { return []; }
}
async function save(items) { await fs.writeFile(storePath, JSON.stringify(items, null, 2)); }

function extractJson(text) {
  const match = text.match(/\{[\s\S]*\}/);
  if (!match) throw new Error('The AI returned an unexpected format. Please try again.');
  return JSON.parse(match[0]);
}

function localSummary(transcript) {
  const sentences = transcript.replace(/\s+/g, ' ').match(/[^.!?]+[.!?]+|[^.!?]+$/g) || [];
  const actionLines = sentences.filter(s => /\b(will|need to|action|follow up|owner|by \w+day|deadline|todo)\b/i.test(s));
  return {
    overview: sentences.slice(0, 3).join(' ').trim() || 'Transcript saved for review.',
    decisions: sentences.filter(s => /\b(decided|agreed|approved|confirmed|choose|ship)\b/i.test(s)).slice(0, 5).map(s => s.trim()),
    actionItems: actionLines.slice(0, 6).map((text, i) => ({ task: text.trim(), owner: 'Unassigned', due: 'Not set', id: `local-${i}` })),
    risks: sentences.filter(s => /\b(risk|blocker|concern|issue|delay)\b/i.test(s)).slice(0, 4).map(s => s.trim())
  };
}

async function generateSummary(transcript) {
  if (!process.env.OPENAI_API_KEY) return { ...localSummary(transcript), mode: 'local' };
  const response = await fetch('https://api.openai.com/v1/responses', {
    method: 'POST',
    headers: { Authorization: `Bearer ${process.env.OPENAI_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: 'gpt-4.1-mini',
      input: `You are an exacting meeting chief of staff. Return ONLY valid JSON with keys overview (string), decisions (array of concise strings), actionItems (array of {task,owner,due}), risks (array of concise strings). Do not invent people, dates, commitments, or decisions. Use "Unassigned" and "Not set" when absent.\n\nTRANSCRIPT:\n${transcript}`
    })
  });
  const payload = await response.json();
  if (!response.ok) throw new Error(payload.error?.message || 'Summary generation failed.');
  const text = payload.output_text || payload.output?.flatMap(x => x.content || []).map(x => x.text || '').join('') || '';
  return { ...extractJson(text), mode: 'ai' };
}

async function transcribe(file) {
  if (!process.env.OPENAI_API_KEY) throw new Error('Add OPENAI_API_KEY to .env to transcribe an audio file. You can still use Transcript Lab below.');
  const bytes = Buffer.from(file.data.split(',').pop(), 'base64');
  const form = new FormData();
  form.append('model', 'gpt-4o-mini-transcribe');
  form.append('file', new Blob([bytes], { type: file.type || 'audio/mpeg' }), file.name || 'meeting-audio');
  const response = await fetch('https://api.openai.com/v1/audio/transcriptions', { method: 'POST', headers: { Authorization: `Bearer ${process.env.OPENAI_API_KEY}` }, body: form });
  const payload = await response.json();
  if (!response.ok) throw new Error(payload.error?.message || 'Transcription failed.');
  return payload.text;
}

async function createMeeting(input) {
  const transcript = (input.transcript || '').trim();
  if (transcript.length < 20) throw new Error('Please provide a transcript with at least a sentence or two.');
  const intelligence = await generateSummary(transcript);
  const meeting = { id: crypto.randomUUID(), title: (input.title || 'Untitled meeting').trim(), createdAt: new Date().toISOString(), transcript, ...intelligence };
  const all = await meetings(); all.unshift(meeting); await save(all); return meeting;
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://${req.headers.host}`);
    if (req.method === 'GET' && url.pathname === '/api/meetings') return send(res, 200, await meetings());
    if (req.method === 'POST' && url.pathname === '/api/meetings') return send(res, 201, await createMeeting(await readBody(req)));
    if (req.method === 'POST' && url.pathname === '/api/transcribe') {
      const body = await readBody(req); const transcript = await transcribe(body.file || {}); return send(res, 200, { transcript });
    }
    if (req.method === 'DELETE' && url.pathname.startsWith('/api/meetings/')) {
      const id = url.pathname.split('/').pop(); const all = await meetings(); await save(all.filter(x => x.id !== id)); return send(res, 204, '');
    }
    if (req.method === 'GET') {
      const relative = url.pathname === '/' ? 'index.html' : url.pathname.replace(/^\/+/, '');
      const file = path.resolve(publicDir, relative);
      if (!file.startsWith(publicDir)) return send(res, 403, { error: 'Forbidden' });
      const content = await fs.readFile(file);
      const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml' };
      return send(res, 200, content, types[path.extname(file)] || 'application/octet-stream');
    }
    return send(res, 404, { error: 'Not found' });
  } catch (error) {
    console.error(error); return send(res, error.message.includes('limited') ? 413 : 400, { error: error.message || 'Something went wrong.' });
  }
});
server.listen(port, () => console.log(`Huddleloom is running at http://localhost:${port}`));
