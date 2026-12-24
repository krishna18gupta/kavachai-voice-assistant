# KavachAI Multilingual Voice Assistant

An independently deployed, zero-keyboard-friendly **AI Voice Assistant** for [kavachai.in](https://kavachai.in/), allowing visitors to ask questions by speaking in **English, Hindi (हिंदी), or Hinglish** and receive spoken + transcribed answers.

**Live Production URL:** https://kavachai-voice-assistant.onrender.com  
**Embeddable Widget URL:** `https://kavachai-voice-assistant.onrender.com/widget.js`

---

## Features
- **Zero-Keyboard Voice UX:** Large **Tap to Speak** microphone button, spoken responses, 5 one-tap Hindi/Hinglish quick questions, and 1-tap **Book a Demo**, **WhatsApp**, and **Call** actions.
- **Dual-Engine Voice Architecture:**
  - **Primary (`Gemini Live HD`):** Real-time bidirectional 16kHz/24kHz PCM audio streaming over WebSockets (`/ws/live`) powered by `gemini-3.8-live` with barge-in/interruption support and live input/output transcriptions.
  - **Automatic Fallback (`Web Speech Mode`):** Browser `SpeechRecognition` + `speechSynthesis` backed by `/api/chat` (`gemini-3-flash-preview`), plus an offline FAQ fallback if no API key is configured or Gemini is unreachable.
- **Language Support:** `Auto / Hinglish`, `हिंदी (Hindi)`, and `English`.
- **Shadow DOM Isolation:** `public/widget.js` renders inside a closed/open Shadow DOM so it never clashes with host website styles.
- **Verified KavachAI Knowledge Base:** Covers the 4-step pipeline (*See → Understand → Decide → Act*), second-look VLM false-alarm verification, 194 events across 11 industries, DPDP/GDPR + SHA-256 compliance, open internships, team, and demo/contact flows.

---

## Technologies & Architecture
- **Backend:** Node.js (v20+), Express, `ws` (WebSocket server), `@google/genai`, `cors`, `dotenv`
- **Frontend Widget:** Vanilla JS + Shadow DOM + Web Audio API (16kHz Int16 PCM capture, 24kHz PCM playback) + Web Speech API fallback
- **Deployment:** Docker (`Dockerfile`) with `render.yaml` (Render) and `railway.json` (Railway)

```text
Browser (public/widget.js)
  ├── WS  /ws/live   ──► Node.js (src/server.js) ──► Gemini Live API (gemini-3.8-live)
  ├── POST /api/chat ──► Node.js (src/server.js) ──► Gemini API (gemini-3-flash-preview) / Offline FAQ
  └── GET /api/health ─► Readiness & active model metadata
```

---

## Local Setup

1. **Install dependencies:**
   ```bash
   npm install
   ```
2. **Configure environment variables:**
   Copy `.env.example` to `.env`:
   ```bash
   cp .env.example .env
   ```
   Variables:
   - `GEMINI_API_KEY` — Your Gemini API key from [Google AI Studio](https://aistudio.google.com/apikey) *(keep secret; never commit `.env`)*.
   - `PORT` — Server port (default: `3000`).
   - `LIVE_MODEL` — Live API model (default: `gemini-3.8-live`).
   - `CHAT_MODEL` — Text/fallback chat model (default: `gemini-3-flash-preview`).
3. **Run the server:**
   ```bash
   npm start
   ```
   Open `http://localhost:3000` in Chrome or Edge.
4. **Run automated flow tests:**
   ```bash
   npm test
   ```

---

## Deployment Instructions (Render)
1. Push this repository to GitHub (`.gitignore` excludes `node_modules/` and `.env`).
2. In Render, create a **Blueprint** from the repository (`render.yaml` configures Docker, `/api/health`, and `PORT=3000`).
3. Add `GEMINI_API_KEY` in **Render → Environment** and click **Save, rebuild, and deploy**.

### Embedding on a Website
Add one `<script>` tag before `</body>`:
```html
<script src="https://kavachai-voice-assistant.onrender.com/widget.js" data-lang="auto" defer></script>
```
If the host site uses a `Content-Security-Policy` header, allow:
- `script-src`: `https://kavachai-voice-assistant.onrender.com`
- `connect-src`: `https://kavachai-voice-assistant.onrender.com wss://kavachai-voice-assistant.onrender.com`

---

## API Endpoints & WebSocket Details
- **`GET /api/health`** → `{ ok, liveApiReady, chatApiReady, liveModel, chatModel }`
- **`POST /api/chat`** → Body: `{ message: string (max 2000 chars), history?: Array, lang?: 'auto'|'hi'|'en' }` → `{ reply, source }`
- **`WS /ws/live?lang=auto|hi|en`**
  - Client sends: `{ type: 'audio', data: base64Pcm16k }`, `{ type: 'audio_end' }`, or `{ type: 'text', text }`
  - Server sends: `{ type: 'ready' }`, `{ type: 'audio', data, mimeType }`, `{ type: 'input_transcript', text }`, `{ type: 'output_transcript', text }`, `{ type: 'interrupted' }`, `{ type: 'turn_complete' }`, or `{ type: 'fallback', reason }`

---

## Known Limitations & Troubleshooting
- **Render Free Tier Cold Starts:** Free services spin down after ~15 minutes of inactivity; the first request after idle takes ~30–50 seconds to wake up.
- **HTTPS Required for Microphone:** Browsers block `getUserMedia` on non-HTTPS origins (except `localhost`).
- **Offline Fallback Active?** Check `GET /api/health` — if `liveApiReady` is `false`, verify `GEMINI_API_KEY` is set in Render Environment Variables and redeploy.
- **Widget Blocked on Host Site?** Check the browser console for `Content-Security-Policy` errors and whitelist `https://kavachai-voice-assistant.onrender.com` and `wss://kavachai-voice-assistant.onrender.com`.
