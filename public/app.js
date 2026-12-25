(() => {
  const STORAGE_CONV_KEY = 'kavachai_conversations_v1';
  const STORAGE_SET_KEY = 'kavachai_settings_v1';

  const QUICK_QUESTIONS = [
    'KavachAI क्या करता है?',
    'यह काम कैसे करता है?',
    'क्या पुराने CCTV पर चलेगा?',
    'Demo और Pricing कैसे मिलेगा?',
  ];

  const VIEW_TITLES = {
    overview: 'Overview',
    voice: 'Voice Assistant',
    conversations: 'Conversations',
    knowledge: 'Knowledge & FAQs',
    settings: 'Voice & Settings',
  };

  // ---------------- State ----------------
  let settings = loadSettings();
  let conversations = loadConversations();
  let activeConvId = null;
  let activeView = 'overview';
  let liveApiReady = false;
  let isMuted = false;
  let isListening = false;
  let faqSections = [];
  let selectedConvId = null;

  // Live audio state
  let liveWs = null;
  let captureCtx = null;
  let captureStream = null;
  let processorNode = null;
  let analyserNode = null;
  let waveRaf = null;
  let playCtx = null;
  let nextPlayTime = 0;
  let activeSources = [];
  let currentUserBubble = null;
  let currentAssistantBubble = null;
  let liveUserText = '';
  let liveAssistantText = '';
  let recognition = null;

  // ---------------- DOM Refs ----------------
  const sidebar = document.getElementById('sidebar');
  const backdrop = document.getElementById('sidebar-backdrop');
  const menuBtn = document.getElementById('menu-btn');
  const topbarTitle = document.getElementById('topbar-title');
  const navItems = Array.from(document.querySelectorAll('.nav-item'));
  const views = Array.from(document.querySelectorAll('.view'));

  const sidebarDot = document.getElementById('sidebar-dot');
  const sidebarStatusTitle = document.getElementById('sidebar-status-title');
  const sidebarStatusSub = document.getElementById('sidebar-status-sub');
  const topbarDot = document.getElementById('topbar-dot');
  const topbarModeLabel = document.getElementById('topbar-mode-label');

  // Overview refs
  const statAvailability = document.getElementById('stat-availability');
  const statAvailabilityMeta = document.getElementById('stat-availability-meta');
  const statConvCount = document.getElementById('stat-conv-count');
  const statMsgCount = document.getElementById('stat-msg-count');
  const statVoiceProfile = document.getElementById('stat-voice-profile');
  const statLangProfile = document.getElementById('stat-lang-profile');
  const overviewLangUsage = document.getElementById('overview-lang-usage');
  const overviewRecent = document.getElementById('overview-recent-activity');

  // Voice workspace refs
  const langButtons = Array.from(document.querySelectorAll('.seg-btn'));
  const micOrb = document.getElementById('mic-orb');
  const waveformEl = document.getElementById('waveform');
  const voiceStatusEl = document.getElementById('voice-status');
  const voiceErrorEl = document.getElementById('voice-error');
  const muteBtn = document.getElementById('mute-btn');
  const newChatBtn = document.getElementById('new-chat-btn');
  const voiceEnginePill = document.getElementById('voice-engine-pill');
  const transcriptEl = document.getElementById('transcript-messages');
  const voiceChipsEl = document.getElementById('voice-chips');
  const voiceTextForm = document.getElementById('voice-text-form');
  const voiceTextInput = document.getElementById('voice-text-input');

  // Conversations refs
  const convSearch = document.getElementById('conv-search');
  const convLangFilter = document.getElementById('conv-lang-filter');
  const clearConvBtn = document.getElementById('clear-conv-btn');
  const convContainer = document.getElementById('conversations-container');

  // Knowledge refs
  const faqSearch = document.getElementById('faq-search');
  const knowledgeContainer = document.getElementById('knowledge-container');

  // Settings refs
  const settingVoice = document.getElementById('setting-voice');
  const settingLang = document.getElementById('setting-lang');
  const settingMode = document.getElementById('setting-mode');
  const settingAutospeak = document.getElementById('setting-autospeak');
  const copyEmbedBtn = document.getElementById('copy-embed-btn');
  const copyEmbedStatus = document.getElementById('copy-embed-status');
  const embedCodeEl = document.getElementById('embed-code');

  // ---------------- Storage Helpers ----------------
  function loadSettings() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_SET_KEY) || '{}');
      return {
        voice: saved.voice || 'Aoede',
        lang: saved.lang || 'auto',
        mode: saved.mode || 'hd',
        autoSpeak: saved.autoSpeak !== false,
      };
    } catch {
      return { voice: 'Aoede', lang: 'auto', mode: 'hd', autoSpeak: true };
    }
  }

  function saveSettings() {
    localStorage.setItem(STORAGE_SET_KEY, JSON.stringify(settings));
    syncSettingsUI();
    renderOverview();
  }

  function loadConversations() {
    try {
      const raw = JSON.parse(localStorage.getItem(STORAGE_CONV_KEY) || '[]');
      return Array.isArray(raw) ? raw : [];
    } catch {
      return [];
    }
  }

  function saveConversations() {
    localStorage.setItem(STORAGE_CONV_KEY, JSON.stringify(conversations));
    renderOverview();
    if (activeView === 'conversations') renderConversations();
  }

  function getOrCreateActiveConversation() {
    let conv = conversations.find((c) => c.id === activeConvId);
    if (!conv) {
      const now = new Date().toISOString();
      conv = {
        id: 'conv_' + Date.now(),
        createdAt: now,
        updatedAt: now,
        lang: settings.lang,
        messages: [],
      };
      conversations.unshift(conv);
      activeConvId = conv.id;
    }
    return conv;
  }

  function recordMessage(role, text) {
    if (!text || !text.trim()) return;
    const conv = getOrCreateActiveConversation();
    conv.lang = settings.lang;
    conv.updatedAt = new Date().toISOString();
    conv.messages.push({ role, text: text.trim(), time: conv.updatedAt });
    saveConversations();
  }

  // ---------------- Navigation ----------------
  function switchView(viewName) {
    activeView = viewName;
    topbarTitle.textContent = VIEW_TITLES[viewName] || 'Overview';
    navItems.forEach((btn) => btn.classList.toggle('active', btn.dataset.view === viewName));
    views.forEach((v) => v.classList.toggle('active', v.id === `view-${viewName}`));
    sidebar.classList.remove('open');
    backdrop.classList.remove('open');

    if (viewName === 'overview') renderOverview();
    if (viewName === 'conversations') renderConversations();
    if (viewName === 'knowledge') renderKnowledge();
  }

  navItems.forEach((btn) => btn.addEventListener('click', () => switchView(btn.dataset.view)));
  document.getElementById('topbar-start-voice').addEventListener('click', () => switchView('voice'));
  document.getElementById('hero-start-btn').addEventListener('click', () => switchView('voice'));
  document.getElementById('hero-faq-btn').addEventListener('click', () => switchView('knowledge'));
  document.getElementById('overview-view-all-btn').addEventListener('click', () => switchView('conversations'));

  menuBtn.addEventListener('click', () => {
    sidebar.classList.toggle('open');
    backdrop.classList.toggle('open');
  });
  backdrop.addEventListener('click', () => {
    sidebar.classList.remove('open');
    backdrop.classList.remove('open');
  });

  // ---------------- Waveform ----------------
  const waveBars = [];
  for (let i = 0; i < 16; i++) {
    const bar = document.createElement('div');
    bar.className = 'wave-bar';
    waveformEl.appendChild(bar);
    waveBars.push(bar);
  }

  function startWaveformAnimation() {
    waveformEl.classList.add('active');
    const data = analyserNode ? new Uint8Array(analyserNode.frequencyBinCount) : null;
    const tick = () => {
      if (!isListening) {
        stopWaveformAnimation();
        return;
      }
      if (analyserNode && data) {
        analyserNode.getByteFrequencyData(data);
        for (let i = 0; i < waveBars.length; i++) {
          const val = data[i * 2] || 0;
          const h = Math.max(6, Math.min(32, Math.round((val / 255) * 32)));
          waveBars[i].style.height = `${h}px`;
        }
      }
      waveRaf = requestAnimationFrame(tick);
    };
    waveRaf = requestAnimationFrame(tick);
  }

  function stopWaveformAnimation() {
    if (waveRaf) cancelAnimationFrame(waveRaf);
    waveRaf = null;
    waveformEl.classList.remove('active');
    waveBars.forEach((b) => {
      b.style.height = '8px';
    });
  }

  // ---------------- Helpers ----------------
  function escapeHtml(str = '') {
    return str
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function formatLangLabel(code) {
    if (code === 'hi') return 'Hindi';
    if (code === 'en') return 'English';
    return 'Auto / Hinglish';
  }

  function formatTime(iso) {
    try {
      return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    } catch {
      return '';
    }
  }

  function useHdMode() {
    return liveApiReady && settings.mode === 'hd';
  }

  function showVoiceError(msg) {
    if (!msg) {
      voiceErrorEl.textContent = '';
      voiceErrorEl.classList.remove('visible');
      return;
    }
    voiceErrorEl.textContent = msg;
    voiceErrorEl.classList.add('visible');
  }

  function updateStatusIndicators() {
    const hd = useHdMode();
    const label = hd ? 'HD Voice Ready' : 'Standard Voice Ready';
    sidebarDot.classList.add('online');
    topbarDot.classList.add('online');
    sidebarStatusTitle.textContent = 'Assistant Online';
    sidebarStatusSub.textContent = label;
    topbarModeLabel.textContent = hd ? 'HD Voice' : 'Standard Voice';
    voiceEnginePill.textContent = hd ? 'HD Voice' : 'Standard Voice';
    statAvailability.textContent = 'Online';
    statAvailabilityMeta.textContent = hd ? 'Natural HD voice active' : 'Standard voice fallback active';
  }

  // ---------------- Overview Rendering (100% Real Data) ----------------
  function renderOverview() {
    const totalConvs = conversations.length;
    const totalMsgs = conversations.reduce((sum, c) => sum + c.messages.length, 0);

    statConvCount.textContent = String(totalConvs);
    statMsgCount.textContent = String(totalMsgs);
    statVoiceProfile.textContent = settings.voice;
    statLangProfile.textContent = formatLangLabel(settings.lang);

    if (totalConvs === 0) {
      overviewLangUsage.innerHTML =
        '<div class="empty-state">No conversations recorded yet. Start a voice or text conversation to measure language usage.</div>';
      overviewRecent.innerHTML =
        '<div class="empty-state">No recent activity yet. Your recorded sessions will appear here.</div>';
      return;
    }

    // Real language breakdown
    const counts = { auto: 0, hi: 0, en: 0 };
    conversations.forEach((c) => {
      const k = counts[c.lang] !== undefined ? c.lang : 'auto';
      counts[k] += 1;
    });

    overviewLangUsage.innerHTML = `<div class="lang-bar-list">${Object.entries(counts)
      .map(([code, count]) => {
        const pct = Math.round((count / totalConvs) * 100);
        return `
          <div class="lang-bar-row">
            <div class="lang-bar-meta">
              <span>${formatLangLabel(code)}</span>
              <span style="color: var(--text-secondary);">${count} (${pct}%)</span>
            </div>
            <div class="lang-track"><div class="lang-fill" style="width:${pct}%"></div></div>
          </div>`;
      })
      .join('')}</div>`;

    const recent = conversations.slice(0, 4);
    overviewRecent.innerHTML = `<div class="conv-list">${recent
      .map((c) => {
        const firstUser = c.messages.find((m) => m.role === 'user')?.text || 'Voice session';
        return `
          <button class="conv-item" data-open-conv="${c.id}" type="button">
            <div class="conv-title">${escapeHtml(firstUser)}</div>
            <div class="conv-sub">${formatLangLabel(c.lang)} · ${c.messages.length} messages · ${formatTime(c.updatedAt)}</div>
          </button>`;
      })
      .join('')}</div>`;

    overviewRecent.querySelectorAll('[data-open-conv]').forEach((btn) => {
      btn.addEventListener('click', () => {
        selectedConvId = btn.dataset.openConv;
        switchView('conversations');
      });
    });
  }

  // ---------------- Transcript & Chips ----------------
  function appendTranscriptBubble(role, text, timeIso = new Date().toISOString()) {
    const row = document.createElement('div');
    row.className = `msg-row ${role}`;
    const meta = document.createElement('div');
    meta.className = 'msg-meta';
    meta.textContent = `${role === 'user' ? 'You' : 'KavachAI'} · ${formatTime(timeIso)}`;
    const bubble = document.createElement('div');
    bubble.className = 'msg-bubble';
    bubble.textContent = text;
    row.appendChild(meta);
    row.appendChild(bubble);
    transcriptEl.appendChild(row);
    transcriptEl.scrollTop = transcriptEl.scrollHeight;
    return bubble;
  }

  function resetTranscriptView() {
    transcriptEl.innerHTML = '';
    appendTranscriptBubble(
      'assistant',
      'नमस्ते! मैं KavachAI Voice Assistant हूँ। आप बिना टाइप किए अपनी भाषा (हिंदी, Hinglish या English) में KavachAI के बारे में कुछ भी पूछ सकते हैं।'
    );
  }

  function renderChips() {
    voiceChipsEl.innerHTML = '';
    QUICK_QUESTIONS.forEach((q) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'chip-btn';
      btn.textContent = q;
      btn.addEventListener('click', () => handleUserText(q));
      voiceChipsEl.appendChild(btn);
    });
  }

  // ---------------- Audio Playback & Capture (16kHz in / 24kHz out) ----------------
  function floatTo16BitPCMBase64(float32Array, inputSampleRate) {
    const targetRate = 16000;
    const ratio = inputSampleRate / targetRate;
    const newLength = Math.floor(float32Array.length / ratio);
    const buffer = new ArrayBuffer(newLength * 2);
    const view = new DataView(buffer);
    for (let i = 0; i < newLength; i++) {
      const idx = Math.floor(i * ratio);
      const sample = Math.max(-1, Math.min(1, float32Array[idx]));
      view.setInt16(i * 2, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
    }
    const bytes = new Uint8Array(buffer);
    let binary = '';
    for (let i = 0; i < bytes.byteLength; i++) binary += String.fromCharCode(bytes[i]);
    return btoa(binary);
  }

  function clearAudioQueue() {
    activeSources.forEach((s) => {
      try { s.stop(); } catch {}
    });
    activeSources = [];
    if (playCtx) nextPlayTime = playCtx.currentTime;
  }

  function playPCM24kBase64(base64) {
    if (isMuted || !settings.autoSpeak) return;
    if (!playCtx) {
      playCtx = new (window.AudioContext || window.webkitAudioContext)({ sampleRate: 24000 });
      nextPlayTime = playCtx.currentTime;
    }
    if (playCtx.state === 'suspended') playCtx.resume();

    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    const int16 = new Int16Array(bytes.buffer);
    const float32 = new Float32Array(int16.length);
    for (let i = 0; i < int16.length; i++) float32[i] = int16[i] / 32768;

    const audioBuffer = playCtx.createBuffer(1, float32.length, 24000);
    audioBuffer.getChannelData(0).set(float32);

    const source = playCtx.createBufferSource();
    source.buffer = audioBuffer;
    source.connect(playCtx.destination);

    const startAt = Math.max(playCtx.currentTime, nextPlayTime);
    source.start(startAt);
    nextPlayTime = startAt + audioBuffer.duration;
    activeSources.push(source);

    micOrb.classList.add('speaking');
    source.onended = () => {
      activeSources = activeSources.filter((s) => s !== source);
      if (activeSources.length === 0) micOrb.classList.remove('speaking');
    };
  }

  function disconnectLive() {
    if (processorNode) { processorNode.disconnect(); processorNode = null; }
    if (analyserNode) { analyserNode.disconnect(); analyserNode = null; }
    if (captureStream) { captureStream.getTracks().forEach((t) => t.stop()); captureStream = null; }
    if (captureCtx) { captureCtx.close().catch(() => {}); captureCtx = null; }
    if (liveWs) { try { liveWs.close(); } catch {} liveWs = null; }
  }

  function ensureLiveConnection() {
    return new Promise((resolve, reject) => {
      if (liveWs && liveWs.readyState === WebSocket.OPEN) return resolve(liveWs);
      const wsProto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const wsUrl = `${wsProto}//${window.location.host}/ws/live?lang=${encodeURIComponent(settings.lang)}&voice=${encodeURIComponent(settings.voice)}`;
      const ws = new WebSocket(wsUrl);
      liveWs = ws;

      const timeout = setTimeout(() => reject(new Error('Connection timed out')), 9000);

      ws.onmessage = (event) => {
        const msg = JSON.parse(event.data);
        if (msg.type === 'ready') {
          clearTimeout(timeout);
          resolve(ws);
        } else if (msg.type === 'fallback') {
          clearTimeout(timeout);
          liveApiReady = false;
          updateStatusIndicators();
          disconnectLive();
          reject(new Error(msg.reason || 'Switched to Standard Voice'));
        } else if (msg.type === 'audio' && msg.data) {
          voiceStatusEl.textContent = 'बोल रहा हूँ... • Speaking...';
          playPCM24kBase64(msg.data);
        } else if (msg.type === 'input_transcript' && msg.text) {
          liveUserText += msg.text;
          if (!currentUserBubble) currentUserBubble = appendTranscriptBubble('user', msg.text);
          else currentUserBubble.textContent += msg.text;
          transcriptEl.scrollTop = transcriptEl.scrollHeight;
        } else if (msg.type === 'output_transcript' && msg.text) {
          liveAssistantText += msg.text;
          if (!currentAssistantBubble) currentAssistantBubble = appendTranscriptBubble('assistant', msg.text);
          else currentAssistantBubble.textContent += msg.text;
          transcriptEl.scrollTop = transcriptEl.scrollHeight;
        } else if (msg.type === 'interrupted') {
          clearAudioQueue();
          currentAssistantBubble = null;
        } else if (msg.type === 'turn_complete') {
          if (liveUserText) recordMessage('user', liveUserText);
          if (liveAssistantText) recordMessage('assistant', liveAssistantText);
          liveUserText = '';
          liveAssistantText = '';
          currentUserBubble = null;
          currentAssistantBubble = null;
          if (!isListening) {
            voiceStatusEl.textContent = 'Tap the microphone and speak in English, Hindi, or Hinglish';
          }
        }
      };

      ws.onerror = () => {
        clearTimeout(timeout);
        reject(new Error('Unable to reach voice server'));
      };

      ws.onclose = () => {
        if (liveWs === ws) liveWs = null;
        if (isListening) {
          stopLiveMic();
          showVoiceError('Connection lost. Please check your internet and tap the mic to reconnect.');
        }
      };
    });
  }

  async function startLiveMic() {
    showVoiceError('');
    try {
      voiceStatusEl.textContent = 'Connecting HD Voice...';
      await ensureLiveConnection();

      captureStream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      });

      captureCtx = new (window.AudioContext || window.webkitAudioContext)();
      const source = captureCtx.createMediaStreamSource(captureStream);
      analyserNode = captureCtx.createAnalyser();
      analyserNode.fftSize = 64;
      processorNode = captureCtx.createScriptProcessor(4096, 1, 1);

      processorNode.onaudioprocess = (e) => {
        if (!isListening || !liveWs || liveWs.readyState !== WebSocket.OPEN) return;
        const input = e.inputBuffer.getChannelData(0);
        liveWs.send(JSON.stringify({ type: 'audio', data: floatTo16BitPCMBase64(input, captureCtx.sampleRate) }));
      };

      source.connect(analyserNode);
      analyserNode.connect(processorNode);
      processorNode.connect(captureCtx.destination);

      isListening = true;
      micOrb.classList.add('listening');
      startWaveformAnimation();
      voiceStatusEl.textContent = 'सुन रहा हूँ... बोलिए (रोकने के लिए फिर दबाएं)';
    } catch (err) {
      if (err?.name === 'NotAllowedError' || err?.name === 'PermissionDeniedError') {
        showVoiceError('Microphone permission denied. Please allow microphone access in your browser settings.');
        voiceStatusEl.textContent = 'Microphone access required';
        return;
      }
      if (err?.name === 'NotFoundError' || err?.name === 'DevicesNotFoundError') {
        showVoiceError('No microphone device found on this computer.');
        voiceStatusEl.textContent = 'No microphone detected';
        return;
      }
      settings.mode = 'standard';
      saveSettings();
      updateStatusIndicators();
      startWebSpeechMic();
    }
  }

  function stopLiveMic() {
    isListening = false;
    micOrb.classList.remove('listening');
    stopWaveformAnimation();
    if (liveWs && liveWs.readyState === WebSocket.OPEN) {
      liveWs.send(JSON.stringify({ type: 'audio_end' }));
    }
    if (processorNode) { processorNode.disconnect(); processorNode = null; }
    if (analyserNode) { analyserNode.disconnect(); analyserNode = null; }
    if (captureStream) { captureStream.getTracks().forEach((t) => t.stop()); captureStream = null; }
    if (captureCtx) { captureCtx.close().catch(() => {}); captureCtx = null; }
    voiceStatusEl.textContent = 'सोच रहा हूँ... • Thinking...';
  }

  // ---------------- Standard Voice Fallback ----------------
  function speakWithBrowserTTS(text) {
    if (isMuted || !settings.autoSpeak || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    const hasDevanagari = /[\u0900-\u097F]/.test(text);
    const targetLang = hasDevanagari || settings.lang === 'hi' ? 'hi-IN' : 'en-IN';
    utter.lang = targetLang;
    const voices = window.speechSynthesis.getVoices();
    const matched =
      voices.find((v) => v.lang.toLowerCase().startsWith(targetLang.toLowerCase())) ||
      voices.find((v) => v.lang.toLowerCase().startsWith(targetLang.slice(0, 2)));
    if (matched) utter.voice = matched;
    utter.onstart = () => {
      micOrb.classList.add('speaking');
      voiceStatusEl.textContent = 'बोल रहा हूँ... • Speaking...';
    };
    utter.onend = () => {
      micOrb.classList.remove('speaking');
      voiceStatusEl.textContent = 'Tap the microphone and speak in English, Hindi, or Hinglish';
    };
    window.speechSynthesis.speak(utter);
  }

  async function askChatFallback(userText) {
    voiceStatusEl.textContent = 'सोच रहा हूँ... • Thinking...';
    const conv = getOrCreateActiveConversation();
    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: userText,
          history: conv.messages.slice(-8).map((m) => ({ role: m.role === 'user' ? 'user' : 'model', text: m.text })),
          lang: settings.lang,
        }),
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        const errMsg = errData.error || 'Unable to reach the server right now. Please try again.';
        showVoiceError(errMsg);
        voiceStatusEl.textContent = 'Please try again';
        return;
      }
      const data = await res.json();
      const reply = data.reply || 'माफ़ कीजिए, कृपया दोबारा पूछें।';
      appendTranscriptBubble('assistant', reply);
      recordMessage('assistant', reply);
      speakWithBrowserTTS(reply);
    } catch {
      const errMsg = 'Unable to reach the server right now. Please check your connection and try again.';
      showVoiceError(errMsg);
      voiceStatusEl.textContent = 'Connection error';
    }
  }

  function startWebSpeechMic() {
    showVoiceError('');
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRec) {
      showVoiceError('Voice recognition is not supported in this browser. Please use Chrome/Edge or type below.');
      return;
    }
    if ('speechSynthesis' in window) window.speechSynthesis.cancel();
    recognition = new SpeechRec();
    recognition.lang = settings.lang === 'en' ? 'en-IN' : 'hi-IN';
    recognition.interimResults = false;
    recognition.onstart = () => {
      isListening = true;
      micOrb.classList.add('listening');
      voiceStatusEl.textContent = 'सुन रहा हूँ... बोलिए • Listening...';
    };
    recognition.onresult = (e) => {
      const transcript = e.results?.[0]?.[0]?.transcript?.trim();
      if (transcript) {
        appendTranscriptBubble('user', transcript);
        recordMessage('user', transcript);
        askChatFallback(transcript);
      }
    };
    recognition.onerror = (e) => {
      isListening = false;
      micOrb.classList.remove('listening');
      if (e.error === 'not-allowed') {
        showVoiceError('Microphone permission denied. Please allow microphone access.');
      } else {
        showVoiceError('Could not hear clearly. Please tap the mic and speak again.');
      }
    };
    recognition.onend = () => {
      isListening = false;
      micOrb.classList.remove('listening');
    };
    recognition.start();
  }

  function stopListening() {
    if (!isListening) return;
    if (useHdMode()) stopLiveMic();
    else {
      isListening = false;
      micOrb.classList.remove('listening');
      try { recognition?.stop(); } catch {}
    }
  }

  async function handleUserText(text) {
    const clean = text.trim();
    if (!clean) return;
    showVoiceError('');
    appendTranscriptBubble('user', clean);

    if (useHdMode()) {
      try {
        voiceStatusEl.textContent = 'Connecting HD Voice...';
        const ws = await ensureLiveConnection();
        liveUserText = clean;
        liveAssistantText = '';
        currentUserBubble = null;
        currentAssistantBubble = null;
        ws.send(JSON.stringify({ type: 'text', text: clean }));
        voiceStatusEl.textContent = 'सोच रहा हूँ... • Thinking...';
        return;
      } catch {
        // Fallback smoothly to /api/chat
      }
    }

    recordMessage('user', clean);
    await askChatFallback(clean);
  }

  // Voice controls
  micOrb.addEventListener('click', () => {
    clearAudioQueue();
    if (isListening) {
      stopListening();
      return;
    }
    if (useHdMode()) startLiveMic();
    else startWebSpeechMic();
  });

  muteBtn.addEventListener('click', () => {
    isMuted = !isMuted;
    if (isMuted) {
      clearAudioQueue();
      if ('speechSynthesis' in window) window.speechSynthesis.cancel();
    }
    muteBtn.textContent = isMuted ? 'Audio: Muted' : 'Audio: On';
  });

  newChatBtn.addEventListener('click', () => {
    stopListening();
    clearAudioQueue();
    disconnectLive();
    activeConvId = null;
    resetTranscriptView();
    showVoiceError('');
    voiceStatusEl.textContent = 'Tap the microphone and speak in English, Hindi, or Hinglish';
  });

  langButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      settings.lang = btn.dataset.lang;
      saveSettings();
      if (liveWs) disconnectLive();
    });
  });

  voiceTextForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const val = voiceTextInput.value;
    if (!val.trim()) return;
    voiceTextInput.value = '';
    handleUserText(val);
  });

  // ---------------- Conversations View ----------------
  function renderConversations() {
    const query = (convSearch.value || '').trim().toLowerCase();
    const langFilter = convLangFilter.value;

    const filtered = conversations.filter((c) => {
      if (langFilter !== 'all' && c.lang !== langFilter) return false;
      if (!query) return true;
      return c.messages.some((m) => m.text.toLowerCase().includes(query));
    });

    if (filtered.length === 0) {
      convContainer.innerHTML = `
        <div class="empty-state">
          ${conversations.length === 0
            ? 'No saved conversations yet. Start a voice or text chat in the Voice Assistant tab and it will appear here.'
            : 'No conversations match your search or filter.'}
        </div>`;
      return;
    }

    if (!selectedConvId || !filtered.some((c) => c.id === selectedConvId)) {
      selectedConvId = filtered[0].id;
    }
    const active = filtered.find((c) => c.id === selectedConvId) || filtered[0];

    convContainer.innerHTML = `
      <div class="conv-grid">
        <div class="conv-list">
          ${filtered
            .map((c) => {
              const title = c.messages.find((m) => m.role === 'user')?.text || 'Voice session';
              return `
                <button class="conv-item ${c.id === active.id ? 'active' : ''}" data-conv-id="${c.id}" type="button">
                  <div class="conv-title">${escapeHtml(title)}</div>
                  <div class="conv-sub">${formatLangLabel(c.lang)} · ${c.messages.length} msgs · ${formatTime(c.updatedAt)}</div>
                </button>`;
            })
            .join('')}
        </div>
        <div class="panel-card">
          <div class="panel-header">
            <h3 class="panel-title">Transcript (${formatLangLabel(active.lang)})</h3>
            <span style="font-size: 12px; color: var(--text-secondary);">${new Date(active.createdAt).toLocaleString()}</span>
          </div>
          <div style="display: flex; flex-direction: column; gap: 10px; max-height: 460px; overflow-y: auto;">
            ${active.messages
              .map(
                (m) => `
              <div class="msg-row ${m.role}">
                <div class="msg-meta">${m.role === 'user' ? 'Visitor' : 'KavachAI'} · ${formatTime(m.time)}</div>
                <div class="msg-bubble">${escapeHtml(m.text)}</div>
              </div>`
              )
              .join('')}
          </div>
        </div>
      </div>`;

    convContainer.querySelectorAll('[data-conv-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        selectedConvId = btn.dataset.convId;
        renderConversations();
      });
    });
  }

  convSearch.addEventListener('input', renderConversations);
  convLangFilter.addEventListener('change', renderConversations);
  clearConvBtn.addEventListener('click', () => {
    conversations = [];
    selectedConvId = null;
    activeConvId = null;
    saveConversations();
  });

  // ---------------- Knowledge & FAQs View ----------------
  function renderKnowledge() {
    if (faqSections.length === 0) {
      knowledgeContainer.innerHTML = '<div class="empty-state">Loading KavachAI knowledge base...</div>';
      return;
    }
    const q = (faqSearch.value || '').trim().toLowerCase();
    const html = faqSections
      .map((sec) => {
        const items = sec.items.filter(
          (item) => !q || item.q.toLowerCase().includes(q) || item.a.toLowerCase().includes(q)
        );
        if (items.length === 0) return '';
        return `
          <div class="faq-section">
            <h3>${escapeHtml(sec.category)}</h3>
            <div class="faq-grid">
              ${items
                .map(
                  (item) => `
                <div class="faq-card">
                  <div>
                    <div class="faq-q">${escapeHtml(item.q)}</div>
                    <div class="faq-a">${escapeHtml(item.a)}</div>
                  </div>
                  <div>
                    <button class="btn btn-secondary btn-sm" data-ask-faq="${escapeHtml(item.q)}" type="button">
                      Ask in Voice Assistant
                    </button>
                  </div>
                </div>`
                )
                .join('')}
            </div>
          </div>`;
      })
      .join('');

    knowledgeContainer.innerHTML = html || '<div class="empty-state">No matching FAQ topics found.</div>';
    knowledgeContainer.querySelectorAll('[data-ask-faq]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const question = btn.dataset.askFaq;
        switchView('voice');
        handleUserText(question);
      });
    });
  }

  faqSearch.addEventListener('input', renderKnowledge);

  // ---------------- Settings View ----------------
  function syncSettingsUI() {
    settingVoice.value = settings.voice;
    settingLang.value = settings.lang;
    settingMode.value = settings.mode;
    settingAutospeak.checked = settings.autoSpeak;
    langButtons.forEach((b) => b.classList.toggle('active', b.dataset.lang === settings.lang));
    updateStatusIndicators();
  }

  settingVoice.addEventListener('change', () => {
    settings.voice = settingVoice.value;
    saveSettings();
    if (liveWs) disconnectLive();
  });

  settingLang.addEventListener('change', () => {
    settings.lang = settingLang.value;
    saveSettings();
    if (liveWs) disconnectLive();
  });

  settingMode.addEventListener('change', () => {
    settings.mode = settingMode.value;
    saveSettings();
    if (liveWs) disconnectLive();
  });

  settingAutospeak.addEventListener('change', () => {
    settings.autoSpeak = settingAutospeak.checked;
    saveSettings();
  });

  copyEmbedBtn.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(embedCodeEl.textContent);
      copyEmbedStatus.textContent = 'Copied!';
      setTimeout(() => { copyEmbedStatus.textContent = ''; }, 2000);
    } catch {
      copyEmbedStatus.textContent = 'Select and copy manually';
    }
  });

  window.addEventListener('beforeunload', () => {
    stopListening();
    clearAudioQueue();
    disconnectLive();
  });

  // ---------------- Init ----------------
  syncSettingsUI();
  resetTranscriptView();
  renderChips();
  renderOverview();

  fetch('/api/health')
    .then((r) => r.json())
    .then((data) => {
      liveApiReady = Boolean(data?.liveApiReady);
      updateStatusIndicators();
      renderOverview();
    })
    .catch(() => {
      liveApiReady = false;
      updateStatusIndicators();
    });

  fetch('/api/knowledge')
    .then((r) => r.json())
    .then((data) => {
      faqSections = Array.isArray(data?.sections) ? data.sections : [];
      if (activeView === 'knowledge') renderKnowledge();
    })
    .catch(() => {
      faqSections = [];
    });
})();
