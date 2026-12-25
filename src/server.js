import 'dotenv/config';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import cors from 'cors';
import { WebSocketServer } from 'ws';
import { GoogleGenAI } from '@google/genai';
import { buildSystemInstruction, getOfflineFallbackReply, KAVACHAI_FAQ_SECTIONS } from './kavachKnowledge.js';
import {
  appendUserMessage,
  createOtpChallenge,
  createUserConversation,
  deleteUserConversation,
  getUserConversations,
  verifyOtpChallenge,
  verifySessionToken,
} from './authStore.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const publicDir = path.join(__dirname, '..', 'public');

const PORT = Number(process.env.PORT || 3000);
const LIVE_MODEL = process.env.LIVE_MODEL || 'gemini-3.8-live';
const CHAT_MODEL = process.env.CHAT_MODEL || 'gemini-3-flash-preview';
const VOICE_NAME = process.env.VOICE_NAME || 'Aoede';

const ALLOWED_VOICES = new Set(['Aoede', 'Kore', 'Puck', 'Charon']);
const ALLOWED_LANGS = new Set(['auto', 'hi', 'en']);
const MAX_MESSAGE_CHARS = 2000;
const MAX_HISTORY_TURNS = 8;
const MAX_HISTORY_CHARS = 1500;
const CHAT_RATE_LIMIT = Number(process.env.CHAT_RATE_LIMIT || 30);
const WS_RATE_LIMIT = Number(process.env.WS_RATE_LIMIT || 12);
const RATE_WINDOW_MS = 60_000;

function getApiKey() {
  const key = (process.env.GEMINI_API_KEY || '').trim();
  if (!key || key === 'your_gemini_api_key_here') return null;
  return key;
}

function normalizeLang(lang) {
  return ALLOWED_LANGS.has(lang) ? lang : 'auto';
}

function getClientIp(req) {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.trim()) {
    return forwarded.split(',')[0].trim();
  }
  return req.socket?.remoteAddress || 'unknown';
}

/**
 * Structured logger — never logs API keys or full user prompts.
 */
function logEvent(level, scope, details = {}) {
  const entry = {
    ts: new Date().toISOString(),
    level,
    scope,
    ...details,
  };
  const line = JSON.stringify(entry);
  if (level === 'error') console.error(line);
  else console.log(line);
}

/**
 * Lightweight sliding-window in-memory rate limiter.
 */
function createRateLimiter(limit, windowMs) {
  const hits = new Map();
  const cleanupTimer = setInterval(() => {
    const now = Date.now();
    for (const [ip, timestamps] of hits.entries()) {
      const recent = timestamps.filter((t) => now - t < windowMs);
      if (recent.length === 0) hits.delete(ip);
      else hits.set(ip, recent);
    }
  }, windowMs);
  cleanupTimer.unref();

  return (ip) => {
    const now = Date.now();
    const recent = (hits.get(ip) || []).filter((t) => now - t < windowMs);
    if (recent.length >= limit) {
      hits.set(ip, recent);
      return { allowed: false, remaining: 0 };
    }
    recent.push(now);
    hits.set(ip, recent);
    return { allowed: true, remaining: limit - recent.length };
  };
}

const checkChatRate = createRateLimiter(CHAT_RATE_LIMIT, RATE_WINDOW_MS);
const checkWsRate = createRateLimiter(WS_RATE_LIMIT, RATE_WINDOW_MS);
const checkOtpRate = createRateLimiter(6, RATE_WINDOW_MS);
let activeLiveSessions = 0;

const SESSION_COOKIE = 'kavachai_session';

function parseCookies(req) {
  const header = req.headers.cookie || '';
  const out = {};
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx > 0) {
      out[part.slice(0, idx).trim()] = decodeURIComponent(part.slice(idx + 1).trim());
    }
  }
  return out;
}

function getAuthenticatedUser(req) {
  const cookies = parseCookies(req);
  const bearer = (req.headers.authorization || '').startsWith('Bearer ')
    ? req.headers.authorization.slice(7).trim()
    : null;
  return verifySessionToken(cookies[SESSION_COOKIE] || bearer);
}

function requireAuth(req, res, next) {
  const user = getAuthenticatedUser(req);
  if (!user) {
    return res.status(401).json({ error: 'Authentication required. Please sign in with your phone number.' });
  }
  req.user = user;
  return next();
}

const app = express();
app.disable('x-powered-by');
app.use(cors());
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'microphone=(self)');
  next();
});
app.use(express.json({ limit: '32kb' }));

// Handle malformed JSON bodies cleanly
app.use((err, _req, res, next) => {
  if (err?.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'Invalid JSON request body' });
  }
  return next(err);
});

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
    uptimeSeconds: Math.floor(process.uptime()),
    activeLiveSessions,
  });
});

app.get('/api/knowledge', (_req, res) => {
  res.json({ sections: KAVACHAI_FAQ_SECTIONS });
});

// ---------------- Phone + OTP Auth Endpoints ----------------
app.post('/api/auth/request-otp', (req, res) => {
  const rate = checkOtpRate(getClientIp(req));
  if (!rate.allowed) {
    res.setHeader('Retry-After', '60');
    return res.status(429).json({ error: 'Too many OTP requests. Please wait a minute.' });
  }
  const { phone } = req.body || {};
  const result = createOtpChallenge(phone);
  if (result.error) {
    return res.status(400).json({ error: result.error });
  }
  logEvent('info', 'auth', { event: 'otp-requested' });
  return res.json({
    ok: true,
    phone: result.phone,
    demoMode: true,
    demoOtp: result.demoOtp,
    expiresInSeconds: result.expiresInSeconds,
  });
});

app.post('/api/auth/verify-otp', (req, res) => {
  const { phone, otp, name } = req.body || {};
  const result = verifyOtpChallenge(phone, otp, name);
  if (result.error) {
    return res.status(400).json({ error: result.error });
  }
  const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
  const cookieParts = [
    `${SESSION_COOKIE}=${encodeURIComponent(result.token)}`,
    'HttpOnly',
    'SameSite=Lax',
    'Path=/',
    'Max-Age=604800',
  ];
  if (isHttps) cookieParts.push('Secure');
  res.setHeader('Set-Cookie', cookieParts.join('; '));
  logEvent('info', 'auth', { event: 'otp-verified' });
  return res.json({ ok: true, user: result.user });
});

app.get('/api/auth/me', (req, res) => {
  const user = getAuthenticatedUser(req);
  if (!user) return res.status(401).json({ authenticated: false });
  return res.json({ authenticated: true, user });
});

app.post('/api/auth/logout', (_req, res) => {
  res.setHeader('Set-Cookie', `${SESSION_COOKIE}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0`);
  return res.json({ ok: true });
});

// ---------------- Separate Per-User Chat History Endpoints ----------------
app.get('/api/conversations', requireAuth, (req, res) => {
  return res.json({ conversations: getUserConversations(req.user.phone) });
});

app.post('/api/conversations', requireAuth, (req, res) => {
  const { lang = 'auto', title } = req.body || {};
  const conv = createUserConversation(req.user.phone, normalizeLang(lang), title);
  return res.status(201).json({ conversation: conv });
});

app.post('/api/conversations/:id/messages', requireAuth, (req, res) => {
  const { role, text, lang = 'auto' } = req.body || {};
  if (!text || typeof text !== 'string' || !text.trim()) {
    return res.status(400).json({ error: 'text is required' });
  }
  const conv = appendUserMessage(req.user.phone, req.params.id, role, text, normalizeLang(lang));
  if (!conv) return res.status(404).json({ error: 'Conversation not found' });
  return res.json({ conversation: conv });
});

app.delete('/api/conversations/:id', requireAuth, (req, res) => {
  const deleted = deleteUserConversation(req.user.phone, req.params.id);
  if (!deleted) return res.status(404).json({ error: 'Conversation not found' });
  return res.json({ ok: true });
});

app.post('/api/chat', async (req, res) => {
  const ip = getClientIp(req);
  const rate = checkChatRate(ip);
  if (!rate.allowed) {
    logEvent('warn', 'rate-limit', { endpoint: '/api/chat' });
    res.setHeader('Retry-After', '60');
    return res.status(429).json({
      error: 'Too many requests. Please wait a moment and try again.',
    });
  }

  const { message, history = [], lang = 'auto' } = req.body || {};
  if (!message || typeof message !== 'string' || !message.trim()) {
    return res.status(400).json({ error: 'message is required' });
  }
  const cleanMessage = message.trim();
  if (cleanMessage.length > MAX_MESSAGE_CHARS) {
    return res.status(400).json({ error: `message must be ${MAX_MESSAGE_CHARS} characters or fewer` });
  }

  const normalizedLang = normalizeLang(lang);
  const startedAt = Date.now();
  const apiKey = getApiKey();

  if (!apiKey) {
    return res.json({
      reply: getOfflineFallbackReply(cleanMessage, normalizedLang),
      source: 'offline-faq',
    });
  }

  try {
    const ai = new GoogleGenAI({ apiKey });
    const recentHistory = Array.isArray(history) ? history.slice(-MAX_HISTORY_TURNS) : [];
    const contents = [
      ...recentHistory
        .filter((turn) => turn && typeof turn.text === 'string' && turn.text.trim() && (turn.role === 'user' || turn.role === 'model'))
        .map((turn) => ({
          role: turn.role,
          parts: [{ text: turn.text.trim().slice(0, MAX_HISTORY_CHARS) }],
        })),
      { role: 'user', parts: [{ text: cleanMessage }] },
    ];

    const response = await ai.models.generateContent({
      model: CHAT_MODEL,
      contents,
      config: {
        systemInstruction: buildSystemInstruction(normalizedLang),
        temperature: 0.4,
      },
    });

    const replyText = (response.text || '').trim() || getOfflineFallbackReply(cleanMessage, normalizedLang);
    logEvent('info', 'chat', {
      status: 'ok',
      source: 'gemini-chat',
      lang: normalizedLang,
      latencyMs: Date.now() - startedAt,
    });
    return res.json({ reply: replyText, source: 'gemini-chat' });
  } catch (err) {
    logEvent('error', 'chat', {
      status: 'fallback',
      category: 'gemini-api-error',
      latencyMs: Date.now() - startedAt,
      message: (err?.message || 'Unknown error').slice(0, 180),
    });
    return res.json({
      reply: getOfflineFallbackReply(cleanMessage, normalizedLang),
      source: 'offline-faq-fallback',
    });
  }
});

const server = http.createServer(app);
const wss = new WebSocketServer({
  server,
  path: '/ws/live',
  maxPayload: 256 * 1024,
});

// Keepalive ping every 25s to prevent idle proxy drops and clean dead sockets
const wsHeartbeat = setInterval(() => {
  wss.clients.forEach((ws) => {
    if (ws.isAlive === false) {
      ws.terminate();
      return;
    }
    ws.isAlive = false;
    ws.ping();
  });
}, 25_000);
wsHeartbeat.unref();

wss.on('connection', async (clientWs, req) => {
  const ip = getClientIp(req);
  const rate = checkWsRate(ip);
  if (!rate.allowed) {
    logEvent('warn', 'rate-limit', { endpoint: '/ws/live' });
    clientWs.send(JSON.stringify({ type: 'fallback', reason: 'Too many voice connections. Please wait a moment.' }));
    clientWs.close(1008, 'Rate limit exceeded');
    return;
  }

  clientWs.isAlive = true;
  clientWs.on('pong', () => {
    clientWs.isAlive = true;
  });

  const url = new URL(req.url || '/ws/live', `http://${req.headers.host || 'localhost'}`);
  const lang = normalizeLang(url.searchParams.get('lang') || 'auto');
  const requestedVoice = url.searchParams.get('voice') || VOICE_NAME;
  const activeVoice = ALLOWED_VOICES.has(requestedVoice) ? requestedVoice : VOICE_NAME;
  const apiKey = getApiKey();

  if (!apiKey) {
    clientWs.send(
      JSON.stringify({
        type: 'fallback',
        reason: 'HD Voice is currently unavailable. Switching to Standard Voice.',
      })
    );
    clientWs.close(1000, 'API key missing');
    return;
  }

  let session = null;
  let closed = false;
  activeLiveSessions += 1;
  const sessionStart = Date.now();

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
          logEvent('info', 'live', { event: 'session-open', lang, voice: activeVoice });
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
            sendToClient({ type: 'input_transcript', text: content.inputTranscription.text });
          }

          if (content.outputTranscription?.text) {
            sendToClient({ type: 'output_transcript', text: content.outputTranscription.text });
          }

          if (content.interrupted) {
            sendToClient({ type: 'interrupted' });
          }

          if (content.turnComplete) {
            sendToClient({ type: 'turn_complete' });
          }
        },
        onerror: (err) => {
          logEvent('error', 'live', {
            event: 'session-error',
            category: 'gemini-live-error',
            message: (err?.message || 'Unknown error').slice(0, 180),
          });
          sendToClient({
            type: 'fallback',
            reason: 'HD Voice connection interrupted. Switching to Standard Voice.',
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
    activeLiveSessions = Math.max(0, activeLiveSessions - 1);
    logEvent('error', 'live', {
      event: 'init-failed',
      category: 'gemini-live-init-error',
      message: (err?.message || 'Unknown error').slice(0, 180),
    });
    sendToClient({
      type: 'fallback',
      reason: 'Could not start HD Voice session. Switching to Standard Voice.',
    });
    clientWs.close(1011, 'Live init failed');
    return;
  }

  clientWs.on('message', (raw) => {
    if (!session) return;
    try {
      const msg = JSON.parse(raw.toString());
      if (msg.type === 'audio' && typeof msg.data === 'string' && msg.data.length <= 200_000) {
        session.sendRealtimeInput({
          audio: { data: msg.data, mimeType: 'audio/pcm;rate=16000' },
        });
      } else if (msg.type === 'audio_end') {
        session.sendRealtimeInput({ audioStreamEnd: true });
      } else if (msg.type === 'text' && typeof msg.text === 'string') {
        const cleanText = msg.text.trim();
        if (cleanText && cleanText.length <= MAX_MESSAGE_CHARS) {
          session.sendRealtimeInput({ text: cleanText });
        }
      }
    } catch {
      logEvent('warn', 'live', { event: 'invalid-client-payload' });
    }
  });

  clientWs.on('close', () => {
    if (!closed) {
      closed = true;
      activeLiveSessions = Math.max(0, activeLiveSessions - 1);
      logEvent('info', 'live', {
        event: 'session-close',
        durationMs: Date.now() - sessionStart,
      });
    }
    try {
      session?.close?.();
    } catch {
      // ignore close errors
    }
  });
});

server.listen(PORT, () => {
  logEvent('info', 'server', {
    event: 'listening',
    port: PORT,
    liveApiReady: Boolean(getApiKey()),
  });
});
