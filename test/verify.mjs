import assert from 'node:assert/strict';
import WebSocket from 'ws';

const BASE = process.env.TEST_URL || 'http://localhost:3000';
const WS_BASE = BASE.replace(/^http/, 'ws');

async function run() {
  console.log(`Running KavachAI v1.1 verification suite against ${BASE}...\n`);

  // 1. Health & security headers check
  const healthRes = await fetch(`${BASE}/api/health`);
  assert.equal(healthRes.status, 200, '/api/health must return 200');
  assert.equal(healthRes.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(healthRes.headers.get('referrer-policy'), 'strict-origin-when-cross-origin');
  assert.ok(healthRes.headers.get('permissions-policy')?.includes('microphone=(self)'));
  const health = await healthRes.json();
  assert.equal(health.ok, true);
  assert.equal(typeof health.uptimeSeconds, 'number');
  assert.equal(typeof health.activeLiveSessions, 'number');
  assert.ok(Array.isArray(health.availableVoices) && health.availableVoices.includes('Aoede'));
  console.log('PASS [1/7] GET /api/health & security headers ->', JSON.stringify(health));

  // 2. Dashboard assets & /api/knowledge
  const [homeRes, cssRes, jsRes, widgetRes, knowledgeRes] = await Promise.all([
    fetch(`${BASE}/`),
    fetch(`${BASE}/app.css`),
    fetch(`${BASE}/app.js`),
    fetch(`${BASE}/widget.js`),
    fetch(`${BASE}/api/knowledge`),
  ]);
  assert.equal(homeRes.status, 200);
  assert.equal(cssRes.status, 200);
  assert.equal(jsRes.status, 200);
  assert.equal(widgetRes.status, 200);
  assert.equal(knowledgeRes.status, 200);
  const homeHtml = await homeRes.text();
  const widgetCode = await widgetRes.text();
  const knowledgeData = await knowledgeRes.json();
  assert.ok(!/gemini|web speech/i.test(homeHtml), 'Public UI must not expose internal tech names');
  assert.ok(widgetCode.includes('KavachAI Voice Assistant'));
  assert.ok(widgetCode.includes('cal.com/kavachai/30min'));
  assert.ok(Array.isArray(knowledgeData.sections) && knowledgeData.sections.length >= 5);
  console.log(`PASS [2/7] Dashboard assets & /api/knowledge (widget.js = ${widgetCode.length} bytes, ${knowledgeData.sections.length} sections)`);

  // 3. Input validation & malformed JSON handling
  const invalidPayloads = [
    { name: 'empty object', body: JSON.stringify({}) },
    { name: 'whitespace message', body: JSON.stringify({ message: '   ' }) },
    { name: 'non-string message', body: JSON.stringify({ message: 12345 }) },
    { name: 'over 2000 chars', body: JSON.stringify({ message: 'a'.repeat(2001) }) },
    { name: 'malformed JSON', body: '{"message": ' },
  ];
  for (const p of invalidPayloads) {
    const res = await fetch(`${BASE}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: p.body,
    });
    assert.equal(res.status, 400, `${p.name} should return 400, got ${res.status}`);
  }
  console.log('PASS [3/7] POST /api/chat validation rejects all 5 invalid/malformed payloads (400)');

  // 4. Multilingual & domain intelligence flows
  const cases = [
    {
      name: 'Hinglish Home CCTV Sizing',
      body: { message: 'Mujhe ghar ke liye CCTV camera chahiye.', lang: 'auto' },
      expect: /entry points|layout|72399 61270|CCTV|DVR/i,
    },
    {
      name: 'English Existing DVR Compatibility',
      body: { message: 'Can I connect this camera with my existing DVR?', lang: 'en' },
      expect: /RTSP|existing|DVR|NVR|CCTV/i,
    },
    {
      name: 'Hindi Office Camera Count',
      body: { message: 'मेरे ऑफिस में कितने कैमरे लगाने चाहिए?', lang: 'hi' },
      expect: /72399 61270|layout|entry|एंट्री|कैमर|संपर्क|WhatsApp/i,
    },
    {
      name: 'Hinglish Mobile Connection Troubleshooting',
      body: { message: 'Mera camera mobile par connect nahi ho raha.', lang: 'auto' },
      expect: /kavachai\.live|kavachai dot live|72399 61270|seven two three nine|RTSP|info@kavachai\.in|video intelligence/i,
    },
    {
      name: 'In-Development Guardrail (Panic/Distress)',
      body: { message: 'Does KavachAI detect panic or distress right now?', lang: 'en' },
      expect: /in development/i,
    },
    {
      name: 'Natural Language Video Search',
      body: { message: 'Can I search recorded CCTV footage?', lang: 'en' },
      expect: /Ask Your Footage|plain|language|search/i,
    },
  ];

  for (const c of cases) {
    const res = await fetch(`${BASE}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(c.body),
    });
    assert.equal(res.status, 200, `${c.name} should return 200`);
    const data = await res.json();
    assert.match(data.reply, c.expect, `${c.name} reply mismatch: ${data.reply}`);
    console.log(`PASS [4/7] Chat (${c.name}) [${data.source}] -> "${data.reply.slice(0, 70)}..."`);
  }

  // 5. CORS header check
  const corsRes = await fetch(`${BASE}/api/health`, {
    headers: { Origin: 'https://kavachai.in' },
  });
  const acao = corsRes.headers.get('access-control-allow-origin');
  assert.ok(acao === '*' || acao === 'https://kavachai.in', `Expected CORS header, got: ${acao}`);
  console.log(`PASS [5/7] CORS header allows kavachai.in (${acao})`);

  // 6. WebSocket /ws/live handshake & invalid-message resilience
  await new Promise((resolve, reject) => {
    const ws = new WebSocket(`${WS_BASE}/ws/live?lang=auto&voice=Kore`);
    const timer = setTimeout(() => {
      ws.close();
      reject(new Error('WebSocket /ws/live timed out'));
    }, 8000);

    ws.on('message', (raw) => {
      clearTimeout(timer);
      const msg = JSON.parse(raw.toString());
      assert.ok(msg.type === 'ready' || msg.type === 'fallback', `Unexpected WS message: ${raw}`);
      if (msg.type === 'ready') {
        // Send malformed JSON to verify server handles it without crashing
        ws.send('not-valid-json{{{');
      }
      console.log(`PASS [6/7] WS /ws/live (voice=Kore) -> "${msg.type}"`);
      setTimeout(() => {
        ws.close();
        resolve();
      }, 150);
    });
    ws.on('error', (err) => {
      clearTimeout(timer);
      reject(err);
    });
  });

  // 7. Verify server still healthy after invalid WebSocket frame
  const postWsHealth = await fetch(`${BASE}/api/health`);
  assert.equal(postWsHealth.status, 200);
  console.log('PASS [7/8] Server healthy after WebSocket session cleanup');

  // 8. Phone + OTP Auth & Strict Per-User Isolated Chat History
  const unauthRes = await fetch(`${BASE}/api/conversations`);
  assert.equal(unauthRes.status, 401, 'Unauthenticated /api/conversations must return 401');

  // User A requests & verifies OTP
  const phoneA = '9876543210';
  const otpReqA = await (await fetch(`${BASE}/api/auth/request-otp`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ phone: phoneA }),
  })).json();
  assert.equal(otpReqA.ok, true);
  assert.match(otpReqA.demoOtp, /^\d{6}$/);

  const badVerify = await fetch(`${BASE}/api/auth/verify-otp`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ phone: phoneA, otp: '000000' }),
  });
  assert.equal(badVerify.status, 400, 'Wrong OTP must return 400');

  const verifyA = await fetch(`${BASE}/api/auth/verify-otp`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ phone: phoneA, otp: otpReqA.demoOtp, name: 'Abhishek' }),
  });
  assert.equal(verifyA.status, 200);
  const cookieA = verifyA.headers.get('set-cookie').split(';')[0];

  const createdA = await (await fetch(`${BASE}/api/conversations`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: cookieA },
    body: JSON.stringify({ lang: 'auto' }),
  })).json();
  const convIdA = createdA.conversation.id;

  await fetch(`${BASE}/api/conversations/${convIdA}/messages`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: cookieA },
    body: JSON.stringify({ role: 'user', text: 'Private User A message' }),
  });

  // User B logs in with a different phone number and must NOT see User A's chat
  const phoneB = '9123456789';
  const otpReqB = await (await fetch(`${BASE}/api/auth/request-otp`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ phone: phoneB }),
  })).json();
  const verifyB = await fetch(`${BASE}/api/auth/verify-otp`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ phone: phoneB, otp: otpReqB.demoOtp, name: 'User B' }),
  });
  const cookieB = verifyB.headers.get('set-cookie').split(';')[0];

  const listB = await (await fetch(`${BASE}/api/conversations`, {
    headers: { Cookie: cookieB },
  })).json();
  assert.equal(
    listB.conversations.some((c) => c.id === convIdA),
    false,
    'User B must NOT see User A conversations'
  );

  // Clean up User A test conversation
  const delA = await fetch(`${BASE}/api/conversations/${convIdA}`, {
    method: 'DELETE',
    headers: { Cookie: cookieA },
  });
  assert.equal(delA.status, 200);
  console.log('PASS [8/8] Phone + OTP auth & strict per-user chat isolation verified');

  console.log('\nALL 8 VERIFICATION SUITES PASSED!');
}

run().catch((err) => {
  console.error('\nTEST FAILED:', err);
  process.exit(1);
});
