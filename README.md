# KavachAI Multilingual Voice Assistant

An embeddable, zero-keyboard-friendly **Voice Assistant** for [kavachai.in](https://kavachai.in/), enabling visitors to ask questions about KavachAI by speaking in **Hindi (हिंदी)**, **Hinglish**, or **English**.

## Architecture

- **Primary Voice Engine:** **Gemini Live API** (`gemini-3.8-live`) over WebSocket (`/ws/live`) for real-time bidirectional voice-to-voice responses with barge-in/interruption support and live transcription.
- **Automatic Fallback:** **Browser Web Speech API** (`SpeechRecognition` + `speechSynthesis`) backed by `/api/chat` (`gemini-3-flash-preview`, plus an offline FAQ fallback if `GEMINI_API_KEY` is not yet configured).
- **Embeddable Widget:** `public/widget.js` renders inside a **Shadow DOM** so it can be dropped onto `kavachai.in` without CSS conflicts.

## Quick Start

1. Install dependencies:
   ```bash
   npm install
   ```
2. Configure environment variables:
   ```bash
   cp .env.example .env
   ```
   Set `GEMINI_API_KEY` in `.env` (get one from [Google AI Studio](https://aistudio.google.com/apikey)).
   *(Even without `GEMINI_API_KEY`, the server runs in Web Speech + offline FAQ fallback mode so you can test the UI immediately.)*
3. Start the server:
   ```bash
   npm start
   ```
4. Open `http://localhost:3000` in Chrome/Edge and click **"बोलकर पूछें • Ask by Voice"** in the bottom-right corner.

## Embed on `kavachai.in`

Deploy this Node.js server (e.g., on Render, Railway, Cloud Run, or a VPS with HTTPS/WSS) and add one `<script>` tag before `</body>` on `kavachai.in`:

```html
<script src="https://your-voice-assistant-host.com/widget.js" data-lang="auto" defer></script>
```

### Optional `<script>` attributes
- `data-server="https://your-voice-assistant-host.com"` — Override backend URL if `widget.js` is hosted on a CDN.
- `data-lang="auto"` — Default language (`auto`, `hi`, or `en`).
