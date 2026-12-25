import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DATA_DIR = path.join(__dirname, '..', 'data');
const STORE_PATH = path.join(DATA_DIR, 'store.json');

const OTP_TTL_MS = 5 * 60 * 1000;
const MAX_OTP_ATTEMPTS = 5;
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const SESSION_SECRET = (process.env.SESSION_SECRET || '').trim() || crypto.randomBytes(32).toString('hex');

// In-memory OTP challenges: phone -> { hash, expiresAt, attempts }
const pendingOtps = new Map();

function ensureStore() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(STORE_PATH)) {
    fs.writeFileSync(STORE_PATH, JSON.stringify({ users: {}, conversations: [] }, null, 2), 'utf8');
  }
}

function readStore() {
  ensureStore();
  try {
    const parsed = JSON.parse(fs.readFileSync(STORE_PATH, 'utf8'));
    return {
      users: parsed?.users && typeof parsed.users === 'object' ? parsed.users : {},
      conversations: Array.isArray(parsed?.conversations) ? parsed.conversations : [],
    };
  } catch {
    return { users: {}, conversations: [] };
  }
}

function writeStore(data) {
  ensureStore();
  fs.writeFileSync(STORE_PATH, JSON.stringify(data, null, 2), 'utf8');
}

/**
 * Normalize phone number to E.164-like format (defaults 10-digit Indian numbers to +91).
 */
export function normalizePhone(raw = '') {
  const cleaned = String(raw).replace(/[\s\-()]/g, '');
  if (/^\d{10}$/.test(cleaned)) return `+91${cleaned}`;
  if (/^\+\d{10,15}$/.test(cleaned)) return cleaned;
  if (/^\d{11,15}$/.test(cleaned)) return `+${cleaned}`;
  return null;
}

function hashOtp(phone, code) {
  return crypto.createHash('sha256').update(`${phone}:${code}:${SESSION_SECRET}`).digest('hex');
}

export function createOtpChallenge(rawPhone) {
  const phone = normalizePhone(rawPhone);
  if (!phone) return { error: 'Please enter a valid 10-digit or international phone number.' };

  const code = String(crypto.randomInt(100000, 999999));
  pendingOtps.set(phone, {
    hash: hashOtp(phone, code),
    expiresAt: Date.now() + OTP_TTL_MS,
    attempts: 0,
  });

  return {
    ok: true,
    phone,
    demoOtp: code,
    expiresInSeconds: Math.floor(OTP_TTL_MS / 1000),
  };
}

export function verifyOtpChallenge(rawPhone, rawOtp, rawName = '') {
  const phone = normalizePhone(rawPhone);
  if (!phone) return { error: 'Invalid phone number.' };

  const otp = String(rawOtp || '').trim();
  if (!/^\d{6}$/.test(otp)) return { error: 'Please enter the 6-digit OTP.' };

  const record = pendingOtps.get(phone);
  if (!record) return { error: 'No active OTP found. Please request a new OTP.' };

  if (Date.now() > record.expiresAt) {
    pendingOtps.delete(phone);
    return { error: 'OTP has expired. Please request a new OTP.' };
  }

  record.attempts += 1;
  if (record.attempts > MAX_OTP_ATTEMPTS) {
    pendingOtps.delete(phone);
    return { error: 'Too many invalid attempts. Please request a new OTP.' };
  }

  const expected = Buffer.from(record.hash, 'hex');
  const actual = Buffer.from(hashOtp(phone, otp), 'hex');
  if (expected.length !== actual.length || !crypto.timingSafeEqual(expected, actual)) {
    return { error: 'Incorrect OTP. Please try again.' };
  }

  pendingOtps.delete(phone);

  // Upsert user in store
  const store = readStore();
  const existing = store.users[phone] || { phone, createdAt: new Date().toISOString() };
  const cleanName = String(rawName || '').trim().slice(0, 60);
  store.users[phone] = {
    ...existing,
    name: cleanName || existing.name || 'KavachAI User',
    lastLoginAt: new Date().toISOString(),
  };
  writeStore(store);

  const token = signSessionToken(phone);
  return { ok: true, user: store.users[phone], token };
}

export function signSessionToken(phone) {
  const payload = Buffer.from(
    JSON.stringify({ phone, exp: Date.now() + SESSION_TTL_MS }),
    'utf8'
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

export function verifySessionToken(token) {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;

  const expectedSig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;

  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (!parsed?.phone || Date.now() > parsed.exp) return null;
    const store = readStore();
    return store.users[parsed.phone] || { phone: parsed.phone, name: 'KavachAI User' };
  } catch {
    return null;
  }
}

export function getUserConversations(phone) {
  const store = readStore();
  return store.conversations
    .filter((c) => c.ownerPhone === phone)
    .sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt));
}

export function createUserConversation(phone, lang = 'auto', title = 'New voice chat') {
  const store = readStore();
  const now = new Date().toISOString();
  const conv = {
    id: `conv_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
    ownerPhone: phone,
    title: String(title || 'New voice chat').slice(0, 80),
    lang,
    createdAt: now,
    updatedAt: now,
    messages: [],
  };
  store.conversations.push(conv);
  writeStore(store);
  return conv;
}

export function appendUserMessage(phone, convId, role, text, lang = 'auto') {
  const store = readStore();
  const conv = store.conversations.find((c) => c.id === convId && c.ownerPhone === phone);
  if (!conv) return null;

  const now = new Date().toISOString();
  const cleanText = String(text || '').trim().slice(0, 4000);
  if (!cleanText) return conv;

  conv.lang = lang;
  conv.updatedAt = now;
  conv.messages.push({ role: role === 'user' ? 'user' : 'assistant', text: cleanText, time: now });
  if (role === 'user' && (conv.title === 'New voice chat' || conv.messages.length <= 2)) {
    conv.title = cleanText.slice(0, 60);
  }
  writeStore(store);
  return conv;
}

export function deleteUserConversation(phone, convId) {
  const store = readStore();
  const before = store.conversations.length;
  store.conversations = store.conversations.filter(
    (c) => !(c.id === convId && c.ownerPhone === phone)
  );
  if (store.conversations.length === before) return false;
  writeStore(store);
  return true;
}
