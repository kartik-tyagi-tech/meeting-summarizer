# Huddleloom

Huddleloom is an action-first meeting intelligence workspace. Drop a recording or paste a transcript; it produces a readable meeting map with decisions, action items, owners, dates, risks, and a retained source transcript.

![Huddleloom interface](public/preview.svg)

## Why it stands out

- A distinct editorial interface: ink, parchment, coral, and chartreuse rather than a generic dashboard.
- Audio transcription via OpenAI's `gpt-4o-mini-transcribe` when configured.
- Structured AI analysis using the Responses API, with deliberate guardrails against invented decisions, people, or dates.
- A graceful local transcript mode, useful for demos and development without an API key.
- Persistent local archive stored in `data/meetings.json` (ignored by Git to keep meeting content private).
- Zero third-party runtime dependencies. The app runs with Node 20+.

## Run locally

1. Copy `.env.example` to `.env`.
2. For AI transcription and summaries, set `OPENAI_API_KEY` in `.env`. Leave it blank to use local transcript mode.
3. Run `npm start`.
4. Open `http://localhost:4173`.

## Demo path

For a deterministic demo, paste a short transcript into **Transcript Lab**, give it a title, and choose **weave the meeting**. The app will create a saved Meeting Map. With an API key, show the same flow with an MP3, WAV, or M4A recording to demonstrate transcription first.

Example transcript:

> Maya: We agreed to ship the onboarding refresh next Thursday. Arjun will finish the empty states by Tuesday. I will share the final copy with the team on Monday. The remaining risk is legal approval for the new claims; Priya will follow up with Legal tomorrow.

## Architecture

```text
Browser UI -> Node HTTP server -> OpenAI Transcription API (optional)
                              -> OpenAI Responses API (optional)
                              -> local JSON meeting archive
```

The backend owns the API key and validates request size. The summary prompt requests strict JSON and explicitly prohibits invented facts. If no API key is present, a deterministic local extractor identifies likely decision, action, and risk language.

## Project structure

```text
public/       interface assets
server.js     HTTP API, storage, transcription, and summarization logic
data/         runtime meeting archive (created automatically)
.env.example  configuration reference
```

## Notes for production

Use a database and object storage for recordings, user authentication, encrypted secrets, background jobs for longer audio, and an authorization layer before deploying. The 25 MB request limit is intentional for a compact interview project.
