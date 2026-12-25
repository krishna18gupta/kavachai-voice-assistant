import 'dotenv/config';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import cors from 'cors';
import { WebSocketServer } from 'ws';
import { GoogleGenAI } from '@google/genai';
import { buildSystemInstruction, getOfflineFallbackReply, KAVACHAI_FAQ_SECTIONS } from './kavachKnowledge.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const publicDir = path.join(__dirname, '..', 'public');

const PORT = Number(process.env.PORT || 3000);
const LIVE_MODEL = process.env.LIVE_MODEL || 'gemini-3.8-live';
const CHAT_MODEL = process.env.CHAT_MODEL || 'gemini-3-flash-preview';
const VOICE_NAME = process.env.VOICE_NAME || 'Aoede';
const ALLOWED_VOICES = new Set(['Aoede', 'Kore', 'Puck', 'Charon']);

function getApiKey() {
  const key = (process.env.GEMINI_API_KEY || '').trim();
  if (!key || key === 'your_gemini_api_key_here') return null;
  return key;
}

const app = express();
app.use(cors());
app.use(express.json({ limit: '1mb' }));
app.use(express.static(publicDir));

app.get('/api/health', (_req, res) => {
  const hasKey = Boolean(getApiKey());
  res.json({
    ok: true,
    liveApiReady: hasKey,
    chatApiReady: hasKey,
    liveModel: LIVE_MODEL,
    chatModel: CHAT_MODEL,
    defaultVoice: VOICE_NAME,
    availableVoices: Array.from(ALLOWED_VOICES),
  });
});

app.get('/api/knowledge', (_req, res) => {
  res.json({ sections: KAVACHAI_FAQ_SECTIONS });
});

/**
 * Fallback chat endpoint used when browser is in Web Speech API mode
 * (or when Gemini Live WebSocket is unavailable).
 */
app.post('/api/chat', async (req, res) => {
  const { message, history = [], lang = 'auto' } = req.body || {};
  if (!message || typeof message !== 'string' || !message.trim()) {
    return res.status(400).json({ error: 'message is required' });
  }
  if (message.length > 2000) {
    return res.status(400).json({ error: 'message must be 2000 characters or fewer' });
  }

  const apiKey = getApiKey();
  if (!apiKey) {
    return res.json({
      reply: getOfflineFallbackReply(message, lang),
      source: 'offline-faq',
    });
  }

  try {
    const ai = new GoogleGenAI({ apiKey });
    const recentHistory = Array.isArray(history) ? history.slice(-8) : [];
    const contents = [
      ...recentHistory
        .filter((turn) => turn && typeof turn.text === 'string' && (turn.role === 'user' || turn.role === 'model'))
        .map((turn) => ({
          role: turn.role,
          parts: [{ text: turn.text }],
        })),
      { role: 'user', parts: [{ text: message }] },
    ];

    const response = await ai.models.generateContent({
      model: CHAT_MODEL,
      contents,
      config: {
        systemInstruction: buildSystemInstruction(lang),
        temperature: 0.4,
      },
    });

    const replyText = (response.text || '').trim() || getOfflineFallbackReply(message, lang);
    return res.json({ reply: replyText, source: 'gemini-chat' });
  } catch (err) {
    console.error('[chat] Gemini error:', err?.message || err);
    return res.json({
      reply: getOfflineFallbackReply(message, lang),
      source: 'offline-faq-fallback',
    });
  }
});

const server = http.createServer(app);
const wss = new WebSocketServer({ server, path: '/ws/live' });

wss.on('connection', async (clientWs, req) => {
  const url = new URL(req.url || '/ws/live', `http://${req.headers.host || 'localhost'}`);
  const lang = url.searchParams.get('lang') || 'auto';
  const requestedVoice = url.searchParams.get('voice') || VOICE_NAME;
  const activeVoice = ALLOWED_VOICES.has(requestedVoice) ? requestedVoice : VOICE_NAME;
  const apiKey = getApiKey();

  if (!apiKey) {
    clientWs.send(
      JSON.stringify({
        type: 'fallback',
        reason: 'GEMINI_API_KEY is not configured on the server. Using Web Speech fallback.',
      })
    );
    clientWs.close(1000, 'API key missing');
    return;
  }

  let session = null;
  let closed = false;

  const sendToClient = (payload) => {
    if (!closed && clientWs.readyState === 1) {
      clientWs.send(JSON.stringify(payload));
    }
  };

  try {
    const ai = new GoogleGenAI({ apiKey });
    session = await ai.live.connect({
      model: LIVE_MODEL,
      config: {
        responseModalities: ['audio'],
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: { voiceName: activeVoice },
          },
        },
        systemInstruction: {
          parts: [{ text: buildSystemInstruction(lang) }],
        },
        inputAudioTranscription: {},
        outputAudioTranscription: {},
      },
      callbacks: {
        onopen: () => {
          sendToClient({ type: 'ready', model: LIVE_MODEL });
        },
        onmessage: (response) => {
          const content = response?.serverContent;
          if (!content) return;

          if (content.modelTurn?.parts) {
            for (const part of content.modelTurn.parts) {
              if (part?.inlineData?.data) {
                sendToClient({
                  type: 'audio',
                  data: part.inlineData.data,
                  mimeType: part.inlineData.mimeType || 'audio/pcm;rate=24000',
                });
              }
            }
          }

          if (content.inputTranscription?.text) {
            sendToClient({
              type: 'input_transcript',
              text: content.inputTranscription.text,
            });
          }

          if (content.outputTranscription?.text) {
            sendToClient({
              type: 'output_transcript',
              text: content.outputTranscription.text,
            });
          }

          if (content.interrupted) {
            sendToClient({ type: 'interrupted' });
          }

          if (content.turnComplete) {
            sendToClient({ type: 'turn_complete' });
          }
        },
        onerror: (err) => {
          console.error('[live] Gemini Live error:', err?.message || err);
          sendToClient({
            type: 'fallback',
            reason: err?.message || 'Gemini Live connection error',
          });
        },
        onclose: () => {
          if (!closed) {
            sendToClient({ type: 'closed' });
          }
        },
      },
    });
  } catch (err) {
    console.error('[live] Failed to connect to Gemini Live:', err?.message || err);
    sendToClient({
      type: 'fallback',
      reason: err?.message || 'Could not start Gemini Live session',
    });
    clientWs.close(1011, 'Live init failed');
    return;
  }

  clientWs.on('message', (raw) => {
    if (!session) return;
    try {
      const msg = JSON.parse(raw.toString());
      if (msg.type === 'audio' && typeof msg.data === 'string') {
        session.sendRealtimeInput({
          audio: { data: msg.data, mimeType: 'audio/pcm;rate=16000' },
        });
      } else if (msg.type === 'audio_end') {
        session.sendRealtimeInput({ audioStreamEnd: true });
      } else if (msg.type === 'text' && typeof msg.text === 'string' && msg.text.trim()) {
        session.sendRealtimeInput({ text: msg.text.trim() });
      }
    } catch (err) {
      console.error('[live] Invalid client message:', err?.message || err);
    }
  });

  clientWs.on('close', () => {
    closed = true;
    try {
      session?.close?.();
    } catch {
      // ignore close errors
    }
  });
});

server.listen(PORT, () => {
  console.log(`KavachAI Voice Assistant server running at http://localhost:${PORT}`);
  if (!getApiKey()) {
    console.log('Note: GEMINI_API_KEY not set — Web Speech + offline FAQ fallback mode is active.');
  }
});
