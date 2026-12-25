(() => {
  if (window.__KAVACHAI_VOICE_WIDGET_LOADED__) return;
  window.__KAVACHAI_VOICE_WIDGET_LOADED__ = true;

  const currentScript =
    document.currentScript ||
    Array.from(document.scripts).find((s) => s.src && s.src.includes('widget.js'));

  const scriptOrigin = currentScript?.src ? new URL(currentScript.src).origin : window.location.origin;
  const SERVER_URL = (currentScript?.getAttribute('data-server') || scriptOrigin).replace(/\/$/, '');
  const WS_URL = SERVER_URL.replace(/^http/, 'ws') + '/ws/live';
  const DEFAULT_LANG = currentScript?.getAttribute('data-lang') || 'auto';

  const QUICK_QUESTIONS = [
    'KavachAI क्या करता है?',
    'यह काम कैसे करता है (How it works)?',
    'क्या पुराने CCTV पर चलेगा?',
    'कौन-सी industries और internships हैं?',
    'Demo और Pricing कैसे मिलेगा?',
  ];

  // Create Shadow DOM host
  const host = document.createElement('div');
  host.id = 'kavachai-voice-widget-host';
  document.body.appendChild(host);
  const shadow = host.attachShadow({ mode: 'open' });

  shadow.innerHTML = `
    <style>
      :host {
        all: initial;
        font-family: 'Inter', 'Segoe UI', system-ui, -apple-system, sans-serif;
        --kv-bg: #07111F;
        --kv-surface: #0D1B2E;
        --kv-border: rgba(0, 212, 255, 0.22);
        --kv-primary: #00D4FF;
        --kv-accent: #2563EB;
        --kv-danger: #ef4444;
        --kv-text: #f8fafc;
        --kv-muted: #94a3b8;
      }

      * {
        box-sizing: border-box;
      }

      .kv-launcher-wrap {
        position: fixed;
        bottom: 24px;
        right: 24px;
        z-index: 2147483000;
        display: flex;
        align-items: center;
        gap: 12px;
      }

      .kv-launcher-pill {
        background: rgba(11, 18, 32, 0.94);
        color: var(--kv-text);
        border: 1px solid var(--kv-border);
        padding: 10px 14px;
        border-radius: 999px;
        font-size: 13px;
        font-weight: 500;
        box-shadow: 0 10px 25px rgba(0, 0, 0, 0.35);
        cursor: pointer;
        backdrop-filter: blur(10px);
        transition: transform 0.2s ease, opacity 0.2s ease;
        white-space: nowrap;
      }

      .kv-launcher-pill:hover {
        transform: translateY(-2px);
      }

      .kv-launcher-btn {
        width: 62px;
        height: 62px;
        border-radius: 50%;
        border: none;
        background: linear-gradient(135deg, #2563eb 0%, #10b981 100%);
        color: #fff;
        cursor: pointer;
        display: grid;
        place-items: center;
        box-shadow: 0 12px 30px rgba(37, 99, 235, 0.45);
        transition: transform 0.2s ease, box-shadow 0.2s ease;
        position: relative;
      }

      .kv-launcher-btn:hover {
        transform: scale(1.06);
        box-shadow: 0 16px 34px rgba(16, 185, 129, 0.45);
      }

      .kv-launcher-btn svg {
        width: 28px;
        height: 28px;
      }

      .kv-panel {
        position: fixed;
        bottom: 98px;
        right: 24px;
        width: min(390px, calc(100vw - 24px));
        max-height: min(660px, calc(100vh - 110px));
        background: var(--kv-bg);
        color: var(--kv-text);
        border: 1px solid var(--kv-border);
        border-radius: 20px;
        box-shadow: 0 24px 60px rgba(0, 0, 0, 0.55);
        z-index: 2147483001;
        display: none;
        flex-direction: column;
        overflow: hidden;
      }

      .kv-panel.open {
        display: flex;
        animation: kvSlideUp 0.22s ease-out;
      }

      @keyframes kvSlideUp {
        from { opacity: 0; transform: translateY(14px) scale(0.98); }
        to { opacity: 1; transform: translateY(0) scale(1); }
      }

      .kv-header {
        padding: 14px 16px;
        background: linear-gradient(135deg, rgba(37, 99, 235, 0.22), rgba(16, 185, 129, 0.12));
        border-bottom: 1px solid var(--kv-border);
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
      }

      .kv-brand {
        display: flex;
        align-items: center;
        gap: 10px;
      }

      .kv-shield {
        width: 36px;
        height: 36px;
        border-radius: 10px;
        background: linear-gradient(135deg, #2563eb, #10b981);
        display: grid;
        place-items: center;
        font-weight: 700;
        font-size: 16px;
        color: #fff;
        flex-shrink: 0;
      }

      .kv-title {
        font-size: 15px;
        font-weight: 700;
        line-height: 1.2;
      }

      .kv-subtitle {
        font-size: 11px;
        color: var(--kv-muted);
        margin-top: 2px;
      }

      .kv-close {
        background: rgba(255, 255, 255, 0.08);
        border: none;
        color: var(--kv-text);
        width: 30px;
        height: 30px;
        border-radius: 8px;
        cursor: pointer;
        font-size: 16px;
        display: grid;
        place-items: center;
      }

      .kv-close:hover {
        background: rgba(255, 255, 255, 0.16);
      }

      .kv-controls-bar {
        padding: 10px 14px;
        border-bottom: 1px solid var(--kv-border);
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        background: rgba(255, 255, 255, 0.02);
      }

      .kv-lang-group {
        display: flex;
        gap: 4px;
      }

      .kv-lang-btn {
        border: 1px solid var(--kv-border);
        background: transparent;
        color: var(--kv-muted);
        font-size: 11px;
        font-weight: 600;
        padding: 4px 8px;
        border-radius: 999px;
        cursor: pointer;
      }

      .kv-lang-btn.active {
        background: rgba(59, 130, 246, 0.22);
        border-color: var(--kv-primary);
        color: #fff;
      }

      .kv-engine-badge {
        font-size: 10px;
        font-weight: 600;
        padding: 4px 8px;
        border-radius: 999px;
        background: rgba(16, 185, 129, 0.14);
        color: #34d399;
        border: 1px solid rgba(16, 185, 129, 0.3);
        cursor: pointer;
      }

      .kv-engine-badge.fallback {
        background: rgba(245, 158, 11, 0.14);
        color: #fbbf24;
        border-color: rgba(245, 158, 11, 0.3);
      }

      .kv-messages {
        flex: 1 1 auto;
        overflow-y: auto;
        padding: 12px 14px;
        display: flex;
        flex-direction: column;
        gap: 10px;
        min-height: 110px;
      }

      .kv-msg {
        max-width: 86%;
        padding: 10px 13px;
        border-radius: 14px;
        font-size: 13.5px;
        line-height: 1.45;
        word-wrap: break-word;
      }

      .kv-msg.assistant {
        align-self: flex-start;
        background: var(--kv-surface);
        border: 1px solid var(--kv-border);
        border-bottom-left-radius: 4px;
      }

      .kv-msg.user {
        align-self: flex-end;
        background: linear-gradient(135deg, #2563eb, #1d4ed8);
        color: #fff;
        border-bottom-right-radius: 4px;
      }

      .kv-chips {
        padding: 0 14px 8px;
        display: flex;
        flex-wrap: wrap;
        gap: 6px;
        flex-shrink: 0;
      }

      .kv-chip {
        background: rgba(255, 255, 255, 0.05);
        border: 1px solid var(--kv-border);
        color: #e2e8f0;
        font-size: 11.5px;
        padding: 6px 10px;
        border-radius: 999px;
        cursor: pointer;
        text-align: left;
        transition: background 0.15s ease;
      }

      .kv-chip:hover {
        background: rgba(59, 130, 246, 0.22);
        border-color: var(--kv-primary);
      }

      .kv-actions {
        padding: 0 14px 8px;
        display: flex;
        gap: 6px;
        flex-shrink: 0;
      }

      .kv-action-link {
        flex: 1;
        text-align: center;
        text-decoration: none;
        font-size: 11.5px;
        font-weight: 600;
        padding: 7px 8px;
        border-radius: 10px;
        border: 1px solid var(--kv-border);
        color: #f8fafc;
        background: rgba(0, 212, 255, 0.1);
        transition: background 0.15s ease, transform 0.15s ease;
      }

      .kv-action-link:hover {
        background: rgba(0, 212, 255, 0.22);
        transform: translateY(-1px);
      }

      .kv-action-link.primary {
        background: linear-gradient(135deg, #00D4FF, #2563EB);
        color: #04101f;
        border-color: transparent;
      }

      .kv-voice-stage {
        padding: 12px 14px;
        border-top: 1px solid var(--kv-border);
        background: rgba(17, 26, 46, 0.75);
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 8px;
        flex-shrink: 0;
      }

      .kv-mic-btn {
        width: 72px;
        height: 72px;
        border-radius: 50%;
        border: none;
        background: linear-gradient(135deg, #2563eb, #10b981);
        color: #fff;
        cursor: pointer;
        display: grid;
        place-items: center;
        box-shadow: 0 10px 28px rgba(37, 99, 235, 0.4);
        transition: transform 0.18s ease, background 0.2s ease;
        position: relative;
      }

      .kv-mic-btn:hover {
        transform: scale(1.05);
      }

      .kv-mic-btn.listening {
        background: linear-gradient(135deg, #ef4444, #f97316);
        animation: kvPulse 1.4s infinite;
      }

      .kv-mic-btn.speaking {
        background: linear-gradient(135deg, #10b981, #059669);
      }

      @keyframes kvPulse {
        0% { box-shadow: 0 0 0 0 rgba(239, 68, 68, 0.55); }
        70% { box-shadow: 0 0 0 18px rgba(239, 68, 68, 0); }
        100% { box-shadow: 0 0 0 0 rgba(239, 68, 68, 0); }
      }

      .kv-mic-btn svg {
        width: 30px;
        height: 30px;
      }

      .kv-status {
        font-size: 12.5px;
        font-weight: 500;
        color: #cbd5e1;
        text-align: center;
      }

      .kv-text-row {
        width: 100%;
        display: flex;
        gap: 6px;
        margin-top: 2px;
      }

      .kv-text-input {
        flex: 1;
        background: rgba(11, 18, 32, 0.9);
        border: 1px solid var(--kv-border);
        border-radius: 10px;
        color: #fff;
        padding: 8px 10px;
        font-size: 12.5px;
        outline: none;
      }

      .kv-text-input:focus {
        border-color: var(--kv-primary);
      }

      .kv-send-btn {
        background: var(--kv-primary);
        color: #fff;
        border: none;
        border-radius: 10px;
        padding: 0 12px;
        font-size: 12.5px;
        font-weight: 600;
        cursor: pointer;
      }

      @media (max-width: 480px) {
        .kv-launcher-pill {
          display: none;
        }
        .kv-panel {
          right: 12px;
          bottom: 92px;
        }
      }
    </style>

    <div class="kv-launcher-wrap">
      <button class="kv-launcher-pill" id="kv-pill-btn" type="button">
        बोलकर पूछें • Ask by Voice
      </button>
      <button class="kv-launcher-btn" id="kv-launcher-btn" type="button" aria-label="Open KavachAI Voice Assistant">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z"/>
          <path d="M19 10v2a7 7 0 0 1-14 0v-2"/>
          <line x1="12" y1="19" x2="12" y2="22"/>
        </svg>
      </button>
    </div>

    <div class="kv-panel" id="kv-panel" role="dialog" aria-label="KavachAI Voice Assistant">
      <div class="kv-header">
        <div class="kv-brand">
          <div class="kv-shield">K</div>
          <div>
            <div class="kv-title">KavachAI Voice Assistant</div>
            <div class="kv-subtitle">बोलकर सवाल पूछें • Hindi, Hinglish &amp; English</div>
          </div>
        </div>
        <button class="kv-close" id="kv-close-btn" type="button" aria-label="Close">✕</button>
      </div>

      <div class="kv-controls-bar">
        <div class="kv-lang-group" role="group" aria-label="Language">
          <button class="kv-lang-btn" data-lang="auto" type="button">Auto / Hinglish</button>
          <button class="kv-lang-btn" data-lang="hi" type="button">हिंदी</button>
          <button class="kv-lang-btn" data-lang="en" type="button">English</button>
        </div>
        <button class="kv-engine-badge" id="kv-engine-badge" type="button" title="Click to switch voice mode">
          Checking...
        </button>
      </div>

      <div class="kv-messages" id="kv-messages"></div>

      <div class="kv-chips" id="kv-chips"></div>

      <div class="kv-actions">
        <a class="kv-action-link primary" href="https://cal.com/kavachai/30min" target="_blank" rel="noopener">Book a Demo</a>
        <a class="kv-action-link" href="https://wa.me/917239961270" target="_blank" rel="noopener">WhatsApp</a>
        <a class="kv-action-link" href="tel:+917239961270">Call</a>
      </div>

      <div class="kv-voice-stage">
        <button class="kv-mic-btn" id="kv-mic-btn" type="button" aria-label="Tap to Speak">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z"/>
            <path d="M19 10v2a7 7 0 0 1-14 0v-2"/>
            <line x1="12" y1="19" x2="12" y2="22"/>
          </svg>
        </button>
        <div class="kv-status" id="kv-status">माइक दबाएं और अपनी भाषा में पूछें • Tap mic to speak</div>
        <form class="kv-text-row" id="kv-text-form">
          <input class="kv-text-input" id="kv-text-input" type="text" placeholder="या यहाँ लिखें (optional)..." />
          <button class="kv-send-btn" type="submit">Send</button>
        </form>
      </div>
    </div>
  `;

  // DOM refs
  const panel = shadow.getElementById('kv-panel');
  const launcherBtn = shadow.getElementById('kv-launcher-btn');
  const pillBtn = shadow.getElementById('kv-pill-btn');
  const closeBtn = shadow.getElementById('kv-close-btn');
  const messagesEl = shadow.getElementById('kv-messages');
  const chipsEl = shadow.getElementById('kv-chips');
  const micBtn = shadow.getElementById('kv-mic-btn');
  const statusEl = shadow.getElementById('kv-status');
  const engineBadge = shadow.getElementById('kv-engine-badge');
  const textForm = shadow.getElementById('kv-text-form');
  const textInput = shadow.getElementById('kv-text-input');
  const langButtons = Array.from(shadow.querySelectorAll('.kv-lang-btn'));

  // State
  let selectedLang = DEFAULT_LANG;
  let liveApiAvailable = false;
  let useLiveMode = true;
  let isListening = false;
  let chatHistory = [];

  // Gemini Live state
  let liveWs = null;
  let captureCtx = null;
  let captureStream = null;
  let processorNode = null;
  let playCtx = null;
  let nextPlayTime = 0;
  let activeSources = [];
  let currentUserBubble = null;
  let currentAssistantBubble = null;

  // Web Speech fallback state
  let recognition = null;

  function setStatus(text) {
    statusEl.textContent = text;
  }

  function updateEngineBadge() {
    if (liveApiAvailable && useLiveMode) {
      engineBadge.textContent = 'HD Voice';
      engineBadge.classList.remove('fallback');
    } else {
      engineBadge.textContent = 'Standard Voice';
      engineBadge.classList.add('fallback');
    }
  }

  function addMessage(role, text) {
    const div = document.createElement('div');
    div.className = `kv-msg ${role}`;
    div.textContent = text;
    messagesEl.appendChild(div);
    messagesEl.scrollTop = messagesEl.scrollHeight;
    return div;
  }

  function renderChips() {
    chipsEl.innerHTML = '';
    QUICK_QUESTIONS.forEach((q) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'kv-chip';
      btn.textContent = q;
      btn.addEventListener('click', () => handleUserText(q));
      chipsEl.appendChild(btn);
    });
  }

  function syncLangButtons() {
    langButtons.forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.lang === selectedLang);
    });
  }

  langButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      selectedLang = btn.dataset.lang;
      syncLangButtons();
      if (liveWs) {
        disconnectLive();
      }
    });
  });

  engineBadge.addEventListener('click', () => {
    if (!liveApiAvailable) {
      setStatus('HD Voice is currently unavailable. Using Standard Voice.');
      return;
    }
    stopListening();
    useLiveMode = !useLiveMode;
    updateEngineBadge();
    setStatus(useLiveMode ? 'Switched to HD Voice' : 'Switched to Standard Voice');
  });

  function togglePanel(forceOpen) {
    const open = typeof forceOpen === 'boolean' ? forceOpen : !panel.classList.contains('open');
    panel.classList.toggle('open', open);
    pillBtn.style.display = open ? 'none' : '';
  }

  launcherBtn.addEventListener('click', () => togglePanel());
  pillBtn.addEventListener('click', () => togglePanel(true));
  closeBtn.addEventListener('click', () => {
    stopListening();
    togglePanel(false);
  });

  // Check backend health on init
  fetch(`${SERVER_URL}/api/health`)
    .then((r) => r.json())
    .then((data) => {
      liveApiAvailable = Boolean(data?.liveApiReady);
      useLiveMode = liveApiAvailable;
      updateEngineBadge();
    })
    .catch(() => {
      liveApiAvailable = false;
      useLiveMode = false;
      updateEngineBadge();
    });

  // Initial welcome message
  addMessage(
    'assistant',
    'नमस्ते! मैं KavachAI Voice Assistant हूँ। आप बिना टाइप किए अपनी भाषा (हिंदी, Hinglish या English) में KavachAI के बारे में कुछ भी पूछ सकते हैं।'
  );
  syncLangButtons();
  renderChips();

  // ---------------- Audio Helpers (Gemini Live 16kHz in / 24kHz out) ----------------
  function floatTo16BitPCMBase64(float32Array, inputSampleRate) {
    const targetRate = 16000;
    const ratio = inputSampleRate / targetRate;
    const newLength = Math.floor(float32Array.length / ratio);
    const buffer = new ArrayBuffer(newLength * 2);
    const view = new DataView(buffer);

    for (let i = 0; i < newLength; i++) {
      const idx = Math.floor(i * ratio);
      let sample = Math.max(-1, Math.min(1, float32Array[idx]));
      view.setInt16(i * 2, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
    }

    const bytes = new Uint8Array(buffer);
    let binary = '';
    for (let i = 0; i < bytes.byteLength; i++) {
      binary += String.fromCharCode(bytes[i]);
    }
    return btoa(binary);
  }

  function clearAudioQueue() {
    activeSources.forEach((src) => {
      try {
        src.stop();
      } catch {
        // ignore
      }
    });
    activeSources = [];
    if (playCtx) {
      nextPlayTime = playCtx.currentTime;
    }
  }

  function playPCM24kBase64(base64) {
    if (!playCtx) {
      playCtx = new (window.AudioContext || window.webkitAudioContext)({ sampleRate: 24000 });
      nextPlayTime = playCtx.currentTime;
    }
    if (playCtx.state === 'suspended') {
      playCtx.resume();
    }

    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    const int16 = new Int16Array(bytes.buffer);
    const float32 = new Float32Array(int16.length);
    for (let i = 0; i < int16.length; i++) {
      float32[i] = int16[i] / 32768;
    }

    const audioBuffer = playCtx.createBuffer(1, float32.length, 24000);
    audioBuffer.getChannelData(0).set(float32);

    const source = playCtx.createBufferSource();
    source.buffer = audioBuffer;
    source.connect(playCtx.destination);

    const startAt = Math.max(playCtx.currentTime, nextPlayTime);
    source.start(startAt);
    nextPlayTime = startAt + audioBuffer.duration;
    activeSources.push(source);

    micBtn.classList.add('speaking');
    source.onended = () => {
      activeSources = activeSources.filter((s) => s !== source);
      if (activeSources.length === 0) {
        micBtn.classList.remove('speaking');
      }
    };
  }

  function disconnectLive() {
    if (processorNode) {
      processorNode.disconnect();
      processorNode = null;
    }
    if (captureStream) {
      captureStream.getTracks().forEach((t) => t.stop());
      captureStream = null;
    }
    if (captureCtx) {
      captureCtx.close().catch(() => {});
      captureCtx = null;
    }
    if (liveWs) {
      try {
        liveWs.close();
      } catch {
        // ignore
      }
      liveWs = null;
    }
  }

  function ensureLiveConnection() {
    return new Promise((resolve, reject) => {
      if (liveWs && liveWs.readyState === WebSocket.OPEN) {
        return resolve(liveWs);
      }

      const ws = new WebSocket(`${WS_URL}?lang=${encodeURIComponent(selectedLang)}`);
      liveWs = ws;

      const timeout = setTimeout(() => {
        reject(new Error('Live connection timed out'));
      }, 8000);

      ws.onmessage = (event) => {
        const msg = JSON.parse(event.data);
        if (msg.type === 'ready') {
          clearTimeout(timeout);
          resolve(ws);
        } else if (msg.type === 'fallback') {
          clearTimeout(timeout);
          useLiveMode = false;
          liveApiAvailable = false;
          updateEngineBadge();
          disconnectLive();
          reject(new Error(msg.reason || 'Fallback to Web Speech'));
        } else if (msg.type === 'audio' && msg.data) {
          setStatus('बोल रहा हूँ... • KavachAI is speaking');
          playPCM24kBase64(msg.data);
        } else if (msg.type === 'input_transcript' && msg.text) {
          if (!currentUserBubble) {
            currentUserBubble = addMessage('user', msg.text);
          } else {
            currentUserBubble.textContent += msg.text;
          }
          messagesEl.scrollTop = messagesEl.scrollHeight;
        } else if (msg.type === 'output_transcript' && msg.text) {
          if (!currentAssistantBubble) {
            currentAssistantBubble = addMessage('assistant', msg.text);
          } else {
            currentAssistantBubble.textContent += msg.text;
          }
          messagesEl.scrollTop = messagesEl.scrollHeight;
        } else if (msg.type === 'interrupted') {
          clearAudioQueue();
          currentAssistantBubble = null;
        } else if (msg.type === 'turn_complete') {
          currentUserBubble = null;
          currentAssistantBubble = null;
          if (!isListening) {
            setStatus('माइक दबाएं और अपनी भाषा में पूछें • Tap mic to speak');
          }
        }
      };

      ws.onerror = () => {
        clearTimeout(timeout);
        reject(new Error('WebSocket error'));
      };

      ws.onclose = () => {
        if (liveWs === ws) liveWs = null;
        if (isListening) {
          stopLiveMic();
          setStatus('कनेक्शन टूट गया। दोबारा बोलने के लिए माइक दबाएं • Connection lost. Tap mic to reconnect.');
        }
      };
    });
  }

  async function startLiveMic() {
    try {
      setStatus('Connecting HD Voice...');
      await ensureLiveConnection();

      captureStream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });

      captureCtx = new (window.AudioContext || window.webkitAudioContext)();
      const source = captureCtx.createMediaStreamSource(captureStream);
      processorNode = captureCtx.createScriptProcessor(4096, 1, 1);

      processorNode.onaudioprocess = (e) => {
        if (!isListening || !liveWs || liveWs.readyState !== WebSocket.OPEN) return;
        const input = e.inputBuffer.getChannelData(0);
        const base64 = floatTo16BitPCMBase64(input, captureCtx.sampleRate);
        liveWs.send(JSON.stringify({ type: 'audio', data: base64 }));
      };

      source.connect(processorNode);
      processorNode.connect(captureCtx.destination);

      isListening = true;
      micBtn.classList.add('listening');
      setStatus('सुन रहा हूँ... बोलिए (रोकने के लिए फिर दबाएं)');
    } catch (err) {
      if (err?.name === 'NotAllowedError' || err?.name === 'PermissionDeniedError') {
        setStatus('माइक्रोफ़ोन की अनुमति नहीं मिली। कृपया ब्राउज़र में Mic allow करें • Microphone permission denied.');
        return;
      }
      if (err?.name === 'NotFoundError' || err?.name === 'DevicesNotFoundError') {
        setStatus('कोई माइक्रोफ़ोन नहीं मिला • No microphone found.');
        return;
      }
      console.warn('[KavachAI] Live mic failed, switching to Web Speech fallback:', err?.message);
      useLiveMode = false;
      updateEngineBadge();
      startWebSpeechMic();
    }
  }

  function stopLiveMic() {
    isListening = false;
    micBtn.classList.remove('listening');
    if (liveWs && liveWs.readyState === WebSocket.OPEN) {
      liveWs.send(JSON.stringify({ type: 'audio_end' }));
    }
    if (processorNode) {
      processorNode.disconnect();
      processorNode = null;
    }
    if (captureStream) {
      captureStream.getTracks().forEach((t) => t.stop());
      captureStream = null;
    }
    if (captureCtx) {
      captureCtx.close().catch(() => {});
      captureCtx = null;
    }
    setStatus('सोच रहा हूँ... • Thinking...');
  }

  // ---------------- Web Speech Fallback (SpeechRecognition + /api/chat + speechSynthesis) ----------------
  function speakWithBrowserTTS(text) {
    if (!('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    const hasDevanagari = /[\u0900-\u097F]/.test(text);
    const targetLang = hasDevanagari || selectedLang === 'hi' ? 'hi-IN' : 'en-IN';
    utter.lang = targetLang;

    const voices = window.speechSynthesis.getVoices();
    const matched =
      voices.find((v) => v.lang.toLowerCase().startsWith(targetLang.toLowerCase())) ||
      voices.find((v) => v.lang.toLowerCase().startsWith(targetLang.slice(0, 2)));
    if (matched) utter.voice = matched;

    utter.onstart = () => {
      micBtn.classList.add('speaking');
      setStatus('बोल रहा हूँ... • Speaking...');
    };
    utter.onend = () => {
      micBtn.classList.remove('speaking');
      setStatus('माइक दबाएं और अपनी भाषा में पूछें • Tap mic to speak');
    };
    window.speechSynthesis.speak(utter);
  }

  async function askChatFallback(userText) {
    setStatus('सोच रहा हूँ... • Thinking...');
    try {
      const res = await fetch(`${SERVER_URL}/api/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: userText,
          history: chatHistory,
          lang: selectedLang,
        }),
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        const msg = errData.error || 'कृपया कुछ सेकंड बाद दोबारा प्रयास करें।';
        addMessage('assistant', msg);
        setStatus(msg);
        return;
      }
      const data = await res.json();
      const reply = data.reply || 'माफ़ कीजिए, कृपया दोबारा पूछें।';
      addMessage('assistant', reply);
      chatHistory.push({ role: 'user', text: userText }, { role: 'model', text: reply });
      speakWithBrowserTTS(reply);
    } catch {
      const errMsg = 'सर्वर से कनेक्ट नहीं हो पाया। कृपया +91 72399 61270 पर संपर्क करें।';
      addMessage('assistant', errMsg);
      speakWithBrowserTTS(errMsg);
    }
  }

  function startWebSpeechMic() {
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRec) {
      setStatus('इस ब्राउज़र में Voice Input सपोर्ट नहीं है। नीचे लिखें या Chrome उपयोग करें।');
      return;
    }

    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }

    recognition = new SpeechRec();
    recognition.lang = selectedLang === 'en' ? 'en-IN' : 'hi-IN';
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;

    recognition.onstart = () => {
      isListening = true;
      micBtn.classList.add('listening');
      setStatus('सुन रहा हूँ... बोलिए • Listening...');
    };

    recognition.onresult = (event) => {
      const transcript = event.results?.[0]?.[0]?.transcript?.trim();
      if (transcript) {
        addMessage('user', transcript);
        askChatFallback(transcript);
      }
    };

    recognition.onerror = (event) => {
      isListening = false;
      micBtn.classList.remove('listening');
      setStatus(
        event.error === 'not-allowed'
          ? 'Microphone permission denied. Please allow mic access.'
          : 'आवाज़ साफ़ नहीं आई, कृपया फिर से दबाएं और बोलें।'
      );
    };

    recognition.onend = () => {
      isListening = false;
      micBtn.classList.remove('listening');
    };

    recognition.start();
  }

  function stopWebSpeechMic() {
    isListening = false;
    micBtn.classList.remove('listening');
    try {
      recognition?.stop();
    } catch {
      // ignore
    }
  }

  function stopListening() {
    if (!isListening) return;
    if (useLiveMode && liveApiAvailable) {
      stopLiveMic();
    } else {
      stopWebSpeechMic();
    }
  }

  async function handleUserText(text) {
    const clean = text.trim();
    if (!clean) return;
    addMessage('user', clean);

    if (useLiveMode && liveApiAvailable) {
      try {
        setStatus('Connecting HD Voice...');
        const ws = await ensureLiveConnection();
        currentUserBubble = null;
        currentAssistantBubble = null;
        ws.send(JSON.stringify({ type: 'text', text: clean }));
        setStatus('सोच रहा हूँ... • Thinking...');
        return;
      } catch {
        useLiveMode = false;
        updateEngineBadge();
      }
    }

    await askChatFallback(clean);
  }

  micBtn.addEventListener('click', () => {
    clearAudioQueue();
    if (isListening) {
      stopListening();
      return;
    }
    if (useLiveMode && liveApiAvailable) {
      startLiveMic();
    } else {
      startWebSpeechMic();
    }
  });

  textForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const val = textInput.value;
    if (!val.trim()) return;
    textInput.value = '';
    handleUserText(val);
  });

  window.addEventListener('beforeunload', () => {
    stopListening();
    clearAudioQueue();
    disconnectLive();
  });
})();
