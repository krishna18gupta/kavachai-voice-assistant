import assert from 'node:assert/strict';
import WebSocket from 'ws';

const BASE = process.env.TEST_URL || 'http://localhost:3000';
const WS_BASE = BASE.replace(/^http/, 'ws');

async function run() {
  console.log(`Running KavachAI Voice Assistant flow tests against ${BASE}...\n`);

  // 1. Health check
  const healthRes = await fetch(`${BASE}/api/health`);
  assert.equal(healthRes.status, 200, '/api/health must return 200');
  const health = await healthRes.json();
  assert.equal(health.ok, true);
  console.log('PASS [1/6] GET /api/health ->', JSON.stringify(health));

  // 2. Static assets & knowledge API (index.html, app.css, app.js, widget.js, /api/knowledge)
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
  const widgetCode = await widgetRes.text();
  const knowledgeData = await knowledgeRes.json();
  assert.ok(widgetCode.includes('KavachAI Voice Assistant'));
  assert.ok(widgetCode.includes('cal.com/kavachai/30min'));
  assert.ok(Array.isArray(knowledgeData.sections) && knowledgeData.sections.length >= 5);
  console.log(`PASS [2/6] Dashboard assets & /api/knowledge served (widget.js = ${widgetCode.length} bytes, ${knowledgeData.sections.length} FAQ sections)`);

  // 3. Input validation on /api/chat
  const badRes = await fetch(`${BASE}/api/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({}),
  });
  assert.equal(badRes.status, 400, 'Empty message should return 400');
  console.log('PASS [3/6] POST /api/chat validation rejects empty payload (400)');

  // 4. Multilingual chat flows (Hindi, Hinglish, English, In-Development, Video Search)
  const cases = [
    {
      name: 'Hinglish How-It-Works',
      body: { message: 'KavachAI kaise kaam karta hai?', lang: 'auto' },
      expect: /RTSP|second-look|WhatsApp/i,
    },
    {
      name: 'English Industries',
      body: { message: 'Which industries does KavachAI support?', lang: 'en' },
      expect: /194 events|Campuses|Hospitals/i,
    },
    {
      name: 'In-Development Guardrail (Panic/Distress)',
      body: { message: 'Does KavachAI detect panic or distress right now?', lang: 'en' },
      expect: /in development/i,
    },
    {
      name: 'Natural Language Video Search',
      body: { message: 'Can I search recorded CCTV footage?', lang: 'en' },
      expect: /Ask Your Footage|plain everyday language/i,
    },
    {
      name: 'Careers / Internships',
      body: { message: 'Kaun si internships khuli hain?', lang: 'hi' },
      expect: /AI\/ML Intern|Noida/i,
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
    console.log(`PASS [4/6] Chat flow (${c.name}) -> "${data.reply.slice(0, 75)}..."`);
  }

  // 5. CORS header check (required so kavachai.in can call the widget backend)
  const corsRes = await fetch(`${BASE}/api/health`, {
    headers: { Origin: 'https://kavachai.in' },
  });
  const acao = corsRes.headers.get('access-control-allow-origin');
  assert.ok(acao === '*' || acao === 'https://kavachai.in', `Expected CORS header, got: ${acao}`);
  console.log(`PASS [5/6] CORS header allows kavachai.in (${acao})`);

  // 6. WebSocket /ws/live handshake & graceful fallback
  await new Promise((resolve, reject) => {
    const ws = new WebSocket(`${WS_BASE}/ws/live?lang=auto`);
    const timer = setTimeout(() => {
      ws.close();
      reject(new Error('WebSocket /ws/live timed out'));
    }, 6000);

    ws.on('message', (raw) => {
      clearTimeout(timer);
      const msg = JSON.parse(raw.toString());
      assert.ok(msg.type === 'ready' || msg.type === 'fallback', `Unexpected WS message: ${raw}`);
      console.log(`PASS [6/6] WS /ws/live -> received "${msg.type}"${msg.reason ? ` (${msg.reason})` : ''}`);
      ws.close();
      resolve();
    });
    ws.on('error', (err) => {
      clearTimeout(timer);
      reject(err);
    });
  });

  console.log('\nALL 6 END-TO-END FLOW CHECKS PASSED!');
}

run().catch((err) => {
  console.error('\nTEST FAILED:', err);
  process.exit(1);
});
