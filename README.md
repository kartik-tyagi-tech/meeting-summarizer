# Huddleloom

> Meetings end. The useful part should not disappear with them.

Huddleloom is a small meeting intelligence app built around a simple idea: a transcript is not the final output of a meeting. The final output is what the team decided, who is doing what next, and what could still get in the way.

Give it a recording or a transcript and it turns the conversation into a Meeting Map: a short recap, decisions, action items, owners, due dates, risks, and the original transcript for context.

![Huddleloom interface](public/preview.svg)

## What it does

- Accepts MP3, M4A, and WAV meeting recordings (up to 25 MB).
- Transcribes audio with OpenAI when an API key is configured.
- Distils a transcript into a concise overview, decisions, next moves, and risks.
- Keeps a local archive so earlier meeting maps can be reopened or removed.
- Lets you paste a transcript directly, which is handy for testing, demos, and notes taken elsewhere.

The interface deliberately avoids the usual dashboard look. It uses a quieter editorial layout - ink, paper, coral, and a small hit of chartreuse - so the information feels like a working brief rather than another pile of cards.

## Running it locally

You only need Node.js 20 or later.

```bash
git clone <your-repository-url>
cd meeting-summarizer
copy .env.example .env
npm start
```

Open [http://localhost:4173](http://localhost:4173) in your browser.

### Using OpenAI

Open `.env` and add your key:

```env
OPENAI_API_KEY=your_key_here
```

With a valid, funded OpenAI API project, Huddleloom will use:

- `gpt-4o-mini-transcribe` for speech-to-text
- `gpt-4.1-mini` to structure the meeting map

If no key is configured, pasted transcripts still work in local mode. Local mode uses a lightweight rule-based pass to identify likely decisions, tasks, and risks; it is intentionally a fallback, not a replacement for the AI path.

## A quick test

Paste the following into **Transcript Lab** and select **weave the meeting**:

```text
Maya: We agreed to ship the onboarding refresh next Thursday.
Arjun: I will complete the empty states by Tuesday.
Maya: I will share final copy with the team on Monday.
Priya: Legal approval for the new claims is still the main risk. I will follow up tomorrow.
```

You should see the launch decision, two assigned tasks, and the legal-approval risk reflected in the Meeting Map.

## Project layout

```text
public/
  index.html       The app shell
  styles.css       Visual system and responsive layout
  app.js           Browser-side interaction and rendering
  preview.svg      README preview image
server.js          HTTP server, API routes, local storage, AI integration
data/              Created at runtime; contains private local meeting records
.env.example       Configuration template - never put a real key here
```

There are no runtime packages to install. The app uses Node's built-in HTTP server and browser APIs, keeping the project easy to inspect and run.

## How the flow works

```text
audio file or pasted transcript
            |
            v
     transcript generation
            |
            v
  structured meeting analysis
            |
            v
  saved Meeting Map in local archive
```

The backend owns the API key; it is never sent to the browser. Meeting records are saved in `data/meetings.json`, which is excluded from Git so actual meeting content does not end up in the repository.

## Design and implementation notes

The summary prompt asks for strict JSON and specifically instructs the model not to invent decisions, commitments, people, or dates. When the meeting does not state an owner or deadline, the UI shows `Unassigned` or `Not set` instead of pretending to know.

For a production version, I would move recordings and meeting records to managed storage, add sign-in and access control, process longer recordings in the background, and introduce a database. Those pieces are deliberately out of scope here so the core workflow stays transparent and runnable.

## Demo checklist

1. Start with the empty archive.
2. Paste the sample transcript or upload a short recording.
3. Show the generated decision, tasks, and risk.
4. Open the source transcript from the Meeting Map.
5. Refresh the page to show that the meeting remains in the archive.
