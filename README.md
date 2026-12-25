# KavachAI Voice Assistant

A multilingual, zero-keyboard-friendly **AI Voice Assistant & SaaS Workspace** built for [kavachai.in](https://kavachai.in/), enabling visitors to ask questions about KavachAI by speaking in **English, Hindi (हिंदी), or Hinglish** and receive natural spoken responses.

- **Live Production App:** https://kavachai-voice-assistant.onrender.com
- **Embeddable Widget URL:** `https://kavachai-voice-assistant.onrender.com/widget.js`

---

## 1. Problem Statement
Many website visitors—especially field staff, facility managers, and non-English-first users—prefer speaking in their own language rather than typing queries into a text box or navigating multiple pages to find answers about compatibility, deployment, or demos.

## 2. Project Objectives
- Provide an intuitive, **zero-keyboard** voice assistant that understands **English, Hindi, and Hinglish** (including natural code-switching).
- Deliver a clean, **SaaS-style Workspace Dashboard** (Overview, Voice Assistant, Conversations, Knowledge & FAQs, Voice & Settings) without exposing internal implementation details on the public UI.
- Offer a **drop-in, Shadow DOM-isolated widget** (`widget.js`) that teammates can embed on `kavachai.in` with a single `<script>` tag.
- Maintain strict **API key security**, **rate limiting**, **input validation**, and **graceful offline/fallback behavior**.

## 3. Key Features
- **Real-Time HD Voice & Standard Fallback:** Streams 16kHz PCM audio input and 24kHz PCM spoken output over WebSockets (`/ws/live`), with automatic fallback to browser Speech Recognition + `/api/chat` + Speech Synthesis.
- **Voice Selection:** Supports `Aoede` (Warm Female, default), `Kore` (Clear Female), `Puck` (Friendly Male), and `Charon` (Deep Male).
- **Live Audio Waveform & Barge-In:** Real-time `AnalyserNode` waveform visualization and automatic audio queue interruption when the user speaks.
- **Browser-Local Conversation History:** Stores conversations privately in `localStorage` with search, language filtering, and real measured Overview stats (no fabricated analytics).
- **Verified Knowledge & FAQs:** Structured 5-category FAQ section served from `/api/knowledge` with 1-click **"Ask in Voice Assistant"** triggers.

## 4. Supported Languages
- **Auto / Hinglish** (Hindi + English mixed conversational speech)
- **Hindi (हिंदी)**
- **English**

## 5. Technology Stack
- **Backend:** Node.js 20+, Express, `ws` (WebSocket server), `@google/genai`, `cors`, `dotenv`
- **Frontend:** Vanilla HTML5, CSS3 design system, ES6 JavaScript, Web Audio API (`AudioContext`, `AnalyserNode`), Shadow DOM (`widget.js`), Web Speech API (fallback)
- **CI/CD & Hosting:** GitHub Actions, Docker (`Dockerfile`), Render (`render.yaml`)

## 6. System Architecture

```mermaid
flowchart LR
    User["Visitor / Browser"] -->|"UI & Local Storage"| Dashboard["SaaS Dashboard (/index.html)"]
    HostSite["kavachai.in (Teammate)"] -->|"<script src=/widget.js>"| Widget["Shadow DOM Widget (/widget.js)"]

    Dashboard -->|"WS /ws/live (16kHz/24kHz PCM)"| Server["Node.js + Express + ws (src/server.js)"]
    Widget -->|"WS /ws/live"| Server
    Dashboard -->|"POST /api/chat & GET /api/knowledge"| Server
    Widget -->|"POST /api/chat & GET /api/health"| Server

    Server -->|"Live Audio Session"| GeminiLive["Gemini Live API (gemini-3.8-live)"]
    Server -->|"Text Chat Fallback"| GeminiChat["Gemini API (gemini-3-flash-preview)"]
    Server -->|"No Key / API Error Fallback"| OfflineFAQ["Verified Offline FAQ (src/kavachKnowledge.js)"]
```

## 7. Voice Conversation Workflow

```mermaid
sequenceDiagram
    participant U as Visitor
    participant B as Browser (app.js / widget.js)
    participant S as Server (/ws/live)
    participant G as Gemini Live API

    U->>B: Tap Microphone & Speak (Hindi / Hinglish / English)
    B->>S: Connect WS /ws/live?lang=auto&voice=Aoede
    S->>G: Open live session with KavachAI knowledge + speechConfig
    G-->>S: Session ready
    S-->>B: { type: "ready" }
    B->>S: Stream 16kHz PCM audio chunks
    S->>G: Forward realtime audio input
    G-->>S: 24kHz PCM audio + input/output transcriptions
    S-->>B: Stream audio + transcripts
    B-->>U: Play human-like voice reply & render transcript
```

## 8. API Documentation

### `GET /api/health`
Returns service readiness, active session count, and voice configuration:
```json
{
  "ok": true,
  "liveApiReady": true,
  "chatApiReady": true,
  "liveModel": "gemini-3.8-live",
  "chatModel": "gemini-3-flash-preview",
  "defaultVoice": "Aoede",
  "availableVoices": ["Aoede", "Kore", "Puck", "Charon"],
  "uptimeSeconds": 120,
  "activeLiveSessions": 0
}
```

### `GET /api/knowledge`
Returns the structured, verified KavachAI FAQ categories (`{ sections: [...] }`).

### `POST /api/chat`
- **Rate Limit:** 30 requests / minute per IP (`429` with `Retry-After: 60` when exceeded).
- **Body:** `{ "message": "string (1..2000 chars)", "history": [...], "lang": "auto" | "hi" | "en" }`
- **Response:** `{ "reply": "string", "source": "gemini-chat" | "offline-faq" | "offline-faq-fallback" }`

### `WS /ws/live?lang=auto|hi|en&voice=Aoede|Kore|Puck|Charon`
- **Rate Limit:** 12 connections / minute per IP; max payload `256 KB`; 25s ping/pong heartbeat.
- **Client → Server:** `{ type: "audio", data: base64Pcm16k }`, `{ type: "audio_end" }`, `{ type: "text", text }`
- **Server → Client:** `{ type: "ready" }`, `{ type: "audio", data, mimeType }`, `{ type: "input_transcript", text }`, `{ type: "output_transcript", text }`, `{ type: "interrupted" }`, `{ type: "turn_complete" }`, `{ type: "fallback", reason }`

## 9. Environment Setup & Local Installation

1. **Clone and install:**
   ```bash
   git clone https://github.com/krishna18gupta/kavachai-voice-assistant.git
   cd kavachai-voice-assistant
   npm install
   ```
2. **Configure environment variables:**
   ```bash
   cp .env.example .env
   ```
   | Variable | Required | Default | Description |
   | :--- | :--- | :--- | :--- |
   | `GEMINI_API_KEY` | Recommended | — | Google AI Studio API key (server-only; never commit `.env`) |
   | `PORT` | No | `3000` | HTTP/WebSocket port |
   | `LIVE_MODEL` | No | `gemini-3.8-live` | Real-time voice model |
   | `CHAT_MODEL` | No | `gemini-3-flash-preview` | Fallback text model |
   | `VOICE_NAME` | No | `Aoede` | Default voice (`Aoede`, `Kore`, `Puck`, `Charon`) |
3. **Run locally:**
   ```bash
   npm start
   ```
   Open `http://localhost:3000` in Chrome or Edge.

## 10. Deployment Instructions (Render)
1. Connect the GitHub repository in Render as a **Blueprint** (`render.yaml` configures Docker, `/api/health`, and `PORT=3000`).
2. Add `GEMINI_API_KEY` under **Render → Environment** and click **Save, rebuild, and deploy**.
3. To embed the standalone widget on `kavachai.in`, add before `</body>`:
   ```html
   <script src="https://kavachai-voice-assistant.onrender.com/widget.js" data-lang="auto" defer></script>
   ```
   *(If `kavachai.in` uses a `Content-Security-Policy`, allow `https://kavachai-voice-assistant.onrender.com` in `script-src` and `https://kavachai-voice-assistant.onrender.com` + `wss://kavachai-voice-assistant.onrender.com` in `connect-src`.)*

## 11. Security Considerations
- `GEMINI_API_KEY` is read strictly on the backend and never exposed in frontend JS, API responses, or structured logs.
- Security headers (`X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy: microphone=(self)`) are set on all responses.
- Sliding-window rate limiting protects `/api/chat` and `/ws/live` against abuse; `express.json` is capped at `32kb` and WebSocket frames at `256KB`.
- Visitor conversations are stored locally in the user's browser (`localStorage`), preventing cross-visitor data leakage.

## 12. Testing Instructions
Run the automated verification suite (starts against `TEST_URL` or `http://localhost:3000`):
```bash
npm test
```
GitHub Actions (`.github/workflows/ci.yml`) automatically runs syntax checks and `npm test` on every push and pull request to `main`.

## 13. Current Limitations & Future Improvements
- **Render Free Tier Cold Starts:** Free web services spin down after ~15 minutes of inactivity (~30–50s wake-up on the first request).
- **Microphone Capture:** Requires HTTPS in production (localhost is exempt) and works best in Chromium-based browsers (Chrome/Edge).
- **Future Improvements:** Optional authenticated admin analytics, automatic knowledge sync from `kavachai.in`, and additional Indian regional language presets (Tamil, Telugu, Marathi, Bengali).
