(() => {
  const SETTINGS_KEY = 'kavachai_settings_v2';
  const STARTER_CHIPS = [
    'KavachAI क्या करता है?',
    'Can I connect with my existing DVR?',
    'Mujhe ghar ke liye CCTV chahiye',
    'Demo aur pricing ke baare mein batao',
  ];

  // ---------------- State ----------------
  let currentUser = null;
  let pendingPhone = '';
  let conversations = [];
  let activeConvId = null;
  let liveApiReady = false;
  let isMuted = false;
  let isListening = false;
  let faqSections = [];
  let settings = loadSettings();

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
  const authScreen = document.getElementById('auth-screen');
  const appScreen = document.getElementById('app-screen');
  const authError = document.getElementById('auth-error');
  const phoneForm = document.getElementById('phone-form');
  const otpForm = document.getElementById('otp-form');
  const authName = document.getElementById('auth-name');
  const authPhone = document.getElementById('auth-phone');
  const authOtp = document.getElementById('auth-otp');
  const otpPhoneLabel = document.getElementById('otp-phone-label');
  const demoOtpCode = document.getElementById('demo-otp-code');
  const fillOtpBtn = document.getElementById('fill-otp-btn');
  const changePhoneBtn = document.getElementById('change-phone-btn');

  const sidebar = document.getElementById('sidebar');
  const backdrop = document.getElementById('sidebar-backdrop');
  const toggleSidebarBtn = document.getElementById('toggle-sidebar-btn');
  const newChatBtn = document.getElementById('new-chat-btn');
  const historySearch = document.getElementById('history-search');
  const historyList = document.getElementById('history-list');
  const userNameLabel = document.getElementById('user-name-label');
  const userPhoneLabel = document.getElementById('user-phone-label');
  const logoutBtn = document.getElementById('logout-btn');

  const modePillText = document.getElementById('mode-pill-text');
  const langButtons = Array.from(document.querySelectorAll('.seg-btn'));
  const muteBtn = document.getElementById('mute-btn');
  const welcomeCenter = document.getElementById('welcome-center');
  const starterChips = document.getElementById('starter-chips');
  const messagesWrap = document.getElementById('messages-wrap');
  const chatScroll = document.getElementById('chat-scroll');
  const voiceError = document.getElementById('voice-error');
  const micOrb = document.getElementById('mic-orb');
  const waveformEl = document.getElementById('waveform');
  const voiceStatus = document.getElementById('voice-status');
  const textForm = document.getElementById('text-form');
  const textInput = document.getElementById('text-input');

  const faqModal = document.getElementById('faq-modal');
  const faqBody = document.getElementById('faq-body');
  const faqSearch = document.getElementById('faq-search');
  const settingsModal = document.getElementById('settings-modal');
  const settingVoice = document.getElementById('setting-voice');
  const settingMode = document.getElementById('setting-mode');
  const settingAutospeak = document.getElementById('setting-autospeak');
  const copyEmbedBtn = document.getElementById('copy-embed-btn');
  const copyEmbedStatus = document.getElementById('copy-embed-status');
  const embedCode = document.getElementById('embed-code');

  // ---------------- Settings ----------------
  function loadSettings() {
    try {
      const s = JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}');
      return { voice: s.voice || 'Aoede', lang: s.lang || 'auto', mode: s.mode || 'hd', autoSpeak: s.autoSpeak !== false };
    } catch {
      return { voice: 'Aoede', lang: 'auto', mode: 'hd', autoSpeak: true };
    }
  }

  function saveSettings() {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
    syncSettingsUI();
  }

  function useHdMode() {
    return liveApiReady && settings.mode === 'hd';
  }

  function syncSettingsUI() {
    settingVoice.value = settings.voice;
    settingMode.value = settings.mode;
    settingAutospeak.checked = settings.autoSpeak;
    langButtons.forEach((b) => b.classList.toggle('active', b.dataset.lang === settings.lang));
    modePillText.textContent = useHdMode() ? 'HD Voice' : 'Standard Voice';
  }

  // ---------------- Auth Flow ----------------
  function showAuthError(msg) {
    authError.textContent = msg || '';
    authError.classList.toggle('visible', Boolean(msg));
  }

  function showWorkspace(user) {
    currentUser = user;
    userNameLabel.textContent = user.name || 'KavachAI User';
    userPhoneLabel.textContent = user.phone;
    authScreen.style.display = 'none';
    appScreen.style.display = 'flex';
    loadUserConversations();
  }

  function showLoginScreen() {
    currentUser = null;
    conversations = [];
    activeConvId = null;
    stopListening();
    disconnectLive();
    appScreen.style.display = 'none';
    authScreen.style.display = 'grid';
    phoneForm.style.display = 'block';
    otpForm.style.display = 'none';
    showAuthError('');
  }

  phoneForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    showAuthError('');
    try {
      const res = await fetch('/api/auth/request-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: authPhone.value }),
      });
      const data = await res.json();
      if (!res.ok) return showAuthError(data.error || 'Could not send OTP.');
      pendingPhone = data.phone;
      otpPhoneLabel.textContent = pendingPhone;
      demoOtpCode.textContent = data.demoOtp || '------';
      phoneForm.style.display = 'none';
      otpForm.style.display = 'block';
      authOtp.value = '';
      authOtp.focus();
    } catch {
      showAuthError('Network error. Please try again.');
    }
  });

  fillOtpBtn.addEventListener('click', () => {
    authOtp.value = demoOtpCode.textContent.trim();
  });

  changePhoneBtn.addEventListener('click', () => {
    otpForm.style.display = 'none';
    phoneForm.style.display = 'block';
    showAuthError('');
  });

  otpForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    showAuthError('');
    try {
      const res = await fetch('/api/auth/verify-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: pendingPhone, otp: authOtp.value, name: authName.value }),
      });
      const data = await res.json();
      if (!res.ok) return showAuthError(data.error || 'Invalid OTP.');
      showWorkspace(data.user);
    } catch {
      showAuthError('Verification failed. Please try again.');
    }
  });

  logoutBtn.addEventListener('click', async () => {
    await fetch('/api/auth/logout', { method: 'POST' }).catch(() => {});
    showLoginScreen();
  });

  // ---------------- Separate Per-User Chat History ----------------
  async function loadUserConversations() {
    try {
      const res = await fetch('/api/conversations');
      if (res.status === 401) return showLoginScreen();
      const data = await res.json();
      conversations = Array.isArray(data.conversations) ? data.conversations : [];
      if (conversations.length > 0 && !activeConvId) {
        selectConversation(conversations[0].id);
      } else {
        renderHistory();
        renderActiveMessages();
      }
    } catch {
      conversations = [];
      renderHistory();
    }
  }

  async function ensureActiveConversation() {
    if (activeConvId && conversations.some((c) => c.id === activeConvId)) return activeConvId;
    const res = await fetch('/api/conversations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ lang: settings.lang }),
    });
    const data = await res.json();
    if (data.conversation) {
      conversations.unshift(data.conversation);
      activeConvId = data.conversation.id;
      renderHistory();
      return activeConvId;
    }
    return null;
  }

  async function persistMessage(role, text) {
    if (!text || !text.trim()) return;
    const convId = await ensureActiveConversation();
    if (!convId) return;
    const res = await fetch(`/api/conversations/${encodeURIComponent(convId)}/messages`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ role, text: text.trim(), lang: settings.lang }),
    });
    const data = await res.json();
    if (data.conversation) {
      const idx = conversations.findIndex((c) => c.id === convId);
      if (idx >= 0) conversations[idx] = data.conversation;
      renderHistory();
    }
  }

  function selectConversation(convId) {
    activeConvId = convId;
    renderHistory();
    renderActiveMessages();
    sidebar.classList.remove('open');
    backdrop.classList.remove('open');
  }

  function renderHistory() {
    const q = (historySearch.value || '').trim().toLowerCase();
    const list = conversations.filter(
      (c) => !q || (c.title || '').toLowerCase().includes(q) || c.messages.some((m) => m.text.toLowerCase().includes(q))
    );

    if (list.length === 0) {
      historyList.innerHTML = `<div class="history-empty">${conversations.length === 0 ? 'No conversations yet' : 'No matching chats'}</div>`;
      return;
    }

    historyList.innerHTML = '';
    list.forEach((c) => {
      const item = document.createElement('div');
      item.className = `history-item ${c.id === activeConvId ? 'active' : ''}`;
      const title = document.createElement('div');
      title.className = 'history-title';
      title.textContent = c.title || 'New voice chat';
      item.addEventListener('click', () => selectConversation(c.id));

      const del = document.createElement('button');
      del.className = 'history-del';
      del.type = 'button';
      del.textContent = '×';
      del.title = 'Delete chat';
      del.addEventListener('click', async (e) => {
        e.stopPropagation();
        await fetch(`/api/conversations/${encodeURIComponent(c.id)}`, { method: 'DELETE' });
        conversations = conversations.filter((x) => x.id !== c.id);
        if (activeConvId === c.id) activeConvId = null;
        renderHistory();
        renderActiveMessages();
      });

      item.appendChild(title);
      item.appendChild(del);
      historyList.appendChild(item);
    });
  }

  function renderActiveMessages() {
    messagesWrap.innerHTML = '';
    const conv = conversations.find((c) => c.id === activeConvId);
    if (!conv || conv.messages.length === 0) {
      welcomeCenter.style.display = 'block';
      return;
    }
    welcomeCenter.style.display = 'none';
    conv.messages.forEach((m) => appendBubble(m.role, m.text, m.time));
  }

  function appendBubble(role, text, timeIso = new Date().toISOString()) {
    welcomeCenter.style.display = 'none';
    const row = document.createElement('div');
    row.className = `msg-row ${role}`;
    const meta = document.createElement('div');
    meta.className = 'msg-meta';
    meta.textContent = `${role === 'user' ? 'You' : 'KavachAI'} · ${new Date(timeIso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
    const bubble = document.createElement('div');
    bubble.className = 'msg-bubble';
    bubble.textContent = text;
    row.appendChild(meta);
    row.appendChild(bubble);
    messagesWrap.appendChild(row);
    chatScroll.scrollTop = chatScroll.scrollHeight;
    return bubble;
  }

  historySearch.addEventListener('input', renderHistory);

  newChatBtn.addEventListener('click', () => {
    stopListening();
    clearAudioQueue();
    disconnectLive();
    activeConvId = null;
    renderHistory();
    renderActiveMessages();
    showVoiceError('');
    voiceStatus.textContent = 'Tap mic to speak';
  });

  // ---------------- Sidebar & Modals ----------------
  toggleSidebarBtn.addEventListener('click', () => {
    if (window.innerWidth <= 780) {
      sidebar.classList.toggle('open');
      backdrop.classList.toggle('open');
    } else {
      sidebar.classList.toggle('collapsed');
    }
  });

  backdrop.addEventListener('click', () => {
    sidebar.classList.remove('open');
    backdrop.classList.remove('open');
  });

  document.getElementById('open-faq-btn').addEventListener('click', () => {
    renderFaqModal();
    faqModal.style.display = 'grid';
  });
  document.getElementById('close-faq-btn').addEventListener('click', () => { faqModal.style.display = 'none'; });

  document.getElementById('open-settings-btn').addEventListener('click', () => { settingsModal.style.display = 'grid'; });
  document.getElementById('close-settings-btn').addEventListener('click', () => { settingsModal.style.display = 'none'; });

  function renderFaqModal() {
    const q = (faqSearch.value || '').trim().toLowerCase();
    faqBody.innerHTML = '';
    faqSections.forEach((sec) => {
      sec.items
        .filter((i) => !q || i.q.toLowerCase().includes(q) || i.a.toLowerCase().includes(q))
        .forEach((item) => {
          const div = document.createElement('div');
          div.className = 'faq-item';
          div.innerHTML = `<div class="faq-q"></div><div class="faq-a"></div>`;
          div.querySelector('.faq-q').textContent = item.q;
          div.querySelector('.faq-a').textContent = item.a;
          const btn = document.createElement('button');
          btn.className = 'btn btn-ghost btn-sm';
          btn.type = 'button';
          btn.textContent = 'Ask in Voice';
          btn.addEventListener('click', () => {
            faqModal.style.display = 'none';
            handleUserText(item.q);
          });
          div.appendChild(btn);
          faqBody.appendChild(div);
        });
    });
  }

  faqSearch.addEventListener('input', renderFaqModal);

  // ---------------- Waveform & Voice Audio ----------------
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
      if (!isListening) return stopWaveformAnimation();
      if (analyserNode && data) {
        analyserNode.getByteFrequencyData(data);
        for (let i = 0; i < waveBars.length; i++) {
          waveBars[i].style.height = `${Math.max(6, Math.min(22, Math.round(((data[i * 2] || 0) / 255) * 22)))}px`;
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
    waveBars.forEach((b) => { b.style.height = '6px'; });
  }

  function showVoiceError(msg) {
    voiceError.textContent = msg || '';
    voiceError.classList.toggle('visible', Boolean(msg));
  }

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
    activeSources.forEach((s) => { try { s.stop(); } catch {} });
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
      const ws = new WebSocket(`${wsProto}//${window.location.host}/ws/live?lang=${encodeURIComponent(settings.lang)}&voice=${encodeURIComponent(settings.voice)}`);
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
          syncSettingsUI();
          disconnectLive();
          reject(new Error(msg.reason || 'Switched to Standard Voice'));
        } else if (msg.type === 'audio' && msg.data) {
          voiceStatus.textContent = 'बोल रहा हूँ... • Speaking...';
          playPCM24kBase64(msg.data);
        } else if (msg.type === 'input_transcript' && msg.text) {
          liveUserText += msg.text;
          if (!currentUserBubble) currentUserBubble = appendBubble('user', msg.text);
          else currentUserBubble.textContent += msg.text;
          chatScroll.scrollTop = chatScroll.scrollHeight;
        } else if (msg.type === 'output_transcript' && msg.text) {
          liveAssistantText += msg.text;
          if (!currentAssistantBubble) currentAssistantBubble = appendBubble('assistant', msg.text);
          else currentAssistantBubble.textContent += msg.text;
          chatScroll.scrollTop = chatScroll.scrollHeight;
        } else if (msg.type === 'interrupted') {
          clearAudioQueue();
          currentAssistantBubble = null;
        } else if (msg.type === 'turn_complete') {
          if (liveUserText) persistMessage('user', liveUserText);
          if (liveAssistantText) persistMessage('assistant', liveAssistantText);
          liveUserText = '';
          liveAssistantText = '';
          currentUserBubble = null;
          currentAssistantBubble = null;
          if (!isListening) voiceStatus.textContent = 'Tap mic to speak';
        }
      };

      ws.onerror = () => { clearTimeout(timeout); reject(new Error('Connection error')); };
      ws.onclose = () => {
        if (liveWs === ws) liveWs = null;
        if (isListening) {
          stopLiveMic();
          showVoiceError('Connection lost. Tap mic to reconnect.');
        }
      };
    });
  }

  async function startLiveMic() {
    showVoiceError('');
    try {
      voiceStatus.textContent = 'Connecting HD Voice...';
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
        liveWs.send(JSON.stringify({ type: 'audio', data: floatTo16BitPCMBase64(e.inputBuffer.getChannelData(0), captureCtx.sampleRate) }));
      };

      source.connect(analyserNode);
      analyserNode.connect(processorNode);
      processorNode.connect(captureCtx.destination);
      isListening = true;
      micOrb.classList.add('listening');
      startWaveformAnimation();
      voiceStatus.textContent = 'सुन रहा हूँ... बोलिए (रोकने के लिए फिर दबाएं)';
    } catch (err) {
      if (err?.name === 'NotAllowedError' || err?.name === 'PermissionDeniedError') {
        showVoiceError('Microphone permission denied. Please allow mic access in your browser.');
        voiceStatus.textContent = 'Microphone access required';
        return;
      }
      if (err?.name === 'NotFoundError' || err?.name === 'DevicesNotFoundError') {
        showVoiceError('No microphone detected.');
        return;
      }
      settings.mode = 'standard';
      saveSettings();
      startWebSpeechMic();
    }
  }

  function stopLiveMic() {
    isListening = false;
    micOrb.classList.remove('listening');
    stopWaveformAnimation();
    if (liveWs && liveWs.readyState === WebSocket.OPEN) liveWs.send(JSON.stringify({ type: 'audio_end' }));
    if (processorNode) { processorNode.disconnect(); processorNode = null; }
    if (analyserNode) { analyserNode.disconnect(); analyserNode = null; }
    if (captureStream) { captureStream.getTracks().forEach((t) => t.stop()); captureStream = null; }
    if (captureCtx) { captureCtx.close().catch(() => {}); captureCtx = null; }
    voiceStatus.textContent = 'सोच रहा हूँ... • Thinking...';
  }

  function speakWithBrowserTTS(text) {
    if (isMuted || !settings.autoSpeak || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    const hasDev = /[\u0900-\u097F]/.test(text);
    const targetLang = hasDev || settings.lang === 'hi' ? 'hi-IN' : 'en-IN';
    utter.lang = targetLang;
    const voices = window.speechSynthesis.getVoices();
    const matched = voices.find((v) => v.lang.toLowerCase().startsWith(targetLang.toLowerCase())) || voices.find((v) => v.lang.toLowerCase().startsWith(targetLang.slice(0, 2)));
    if (matched) utter.voice = matched;
    utter.onstart = () => { micOrb.classList.add('speaking'); voiceStatus.textContent = 'बोल रहा हूँ... • Speaking...'; };
    utter.onend = () => { micOrb.classList.remove('speaking'); voiceStatus.textContent = 'Tap mic to speak'; };
    window.speechSynthesis.speak(utter);
  }

  async function askChatFallback(userText) {
    voiceStatus.textContent = 'सोच रहा हूँ... • Thinking...';
    const conv = conversations.find((c) => c.id === activeConvId);
    const history = conv ? conv.messages.slice(-8).map((m) => ({ role: m.role === 'user' ? 'user' : 'model', text: m.text })) : [];
    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: userText, history, lang: settings.lang }),
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        showVoiceError(errData.error || 'Please wait a moment and try again.');
        voiceStatus.textContent = 'Tap mic to speak';
        return;
      }
      const data = await res.json();
      const reply = data.reply || 'माफ़ कीजिए, कृपया दोबारा पूछें।';
      appendBubble('assistant', reply);
      await persistMessage('assistant', reply);
      speakWithBrowserTTS(reply);
    } catch {
      showVoiceError('Unable to reach server. Please check your connection.');
      voiceStatus.textContent = 'Connection error';
    }
  }

  function startWebSpeechMic() {
    showVoiceError('');
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRec) return showVoiceError('Voice input is not supported in this browser. Please type below.');
    if ('speechSynthesis' in window) window.speechSynthesis.cancel();
    recognition = new SpeechRec();
    recognition.lang = settings.lang === 'en' ? 'en-IN' : 'hi-IN';
    recognition.onstart = () => { isListening = true; micOrb.classList.add('listening'); voiceStatus.textContent = 'सुन रहा हूँ... बोलिए'; };
    recognition.onresult = (e) => {
      const transcript = e.results?.[0]?.[0]?.transcript?.trim();
      if (transcript) {
        appendBubble('user', transcript);
        persistMessage('user', transcript);
        askChatFallback(transcript);
      }
    };
    recognition.onerror = (e) => {
      isListening = false;
      micOrb.classList.remove('listening');
      showVoiceError(e.error === 'not-allowed' ? 'Microphone permission denied.' : 'Could not hear clearly. Please try again.');
    };
    recognition.onend = () => { isListening = false; micOrb.classList.remove('listening'); };
    recognition.start();
  }

  function stopListening() {
    if (!isListening) return;
    if (useHdMode()) stopLiveMic();
    else { isListening = false; micOrb.classList.remove('listening'); try { recognition?.stop(); } catch {} }
  }

  async function handleUserText(text) {
    const clean = text.trim();
    if (!clean) return;
    showVoiceError('');
    appendBubble('user', clean);

    if (useHdMode()) {
      try {
        voiceStatus.textContent = 'Connecting HD Voice...';
        const ws = await ensureLiveConnection();
        liveUserText = clean;
        liveAssistantText = '';
        currentUserBubble = null;
        currentAssistantBubble = null;
        ws.send(JSON.stringify({ type: 'text', text: clean }));
        voiceStatus.textContent = 'सोच रहा हूँ... • Thinking...';
        return;
      } catch {
        // Fallback to /api/chat
      }
    }

    await persistMessage('user', clean);
    await askChatFallback(clean);
  }

  micOrb.addEventListener('click', () => {
    clearAudioQueue();
    if (isListening) return stopListening();
    if (useHdMode()) startLiveMic();
    else startWebSpeechMic();
  });

  muteBtn.addEventListener('click', () => {
    isMuted = !isMuted;
    if (isMuted) { clearAudioQueue(); if ('speechSynthesis' in window) window.speechSynthesis.cancel(); }
    muteBtn.textContent = isMuted ? '🔇' : '🔊';
  });

  langButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      settings.lang = btn.dataset.lang;
      saveSettings();
      if (liveWs) disconnectLive();
    });
  });

  textForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const val = textInput.value;
    if (!val.trim()) return;
    textInput.value = '';
    handleUserText(val);
  });

  settingVoice.addEventListener('change', () => { settings.voice = settingVoice.value; saveSettings(); if (liveWs) disconnectLive(); });
  settingMode.addEventListener('change', () => { settings.mode = settingMode.value; saveSettings(); if (liveWs) disconnectLive(); });
  settingAutospeak.addEventListener('change', () => { settings.autoSpeak = settingAutospeak.checked; saveSettings(); });

  copyEmbedBtn.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(embedCode.textContent);
      copyEmbedStatus.textContent = 'Copied!';
      setTimeout(() => { copyEmbedStatus.textContent = ''; }, 2000);
    } catch {
      copyEmbedStatus.textContent = 'Copy manually';
    }
  });

  window.addEventListener('beforeunload', () => {
    stopListening();
    clearAudioQueue();
    disconnectLive();
  });

  // ---------------- Init ----------------
  STARTER_CHIPS.forEach((q) => {
    const btn = document.createElement('button');
    btn.className = 'chip-btn';
    btn.type = 'button';
    btn.textContent = q;
    btn.addEventListener('click', () => handleUserText(q));
    starterChips.appendChild(btn);
  });

  syncSettingsUI();

  fetch('/api/health').then((r) => r.json()).then((d) => {
    liveApiReady = Boolean(d?.liveApiReady);
    syncSettingsUI();
  }).catch(() => {});

  fetch('/api/knowledge').then((r) => r.json()).then((d) => {
    faqSections = Array.isArray(d?.sections) ? d.sections : [];
  }).catch(() => {});

  fetch('/api/auth/me')
    .then((r) => (r.ok ? r.json() : null))
    .then((d) => {
      if (d?.authenticated && d.user) showWorkspace(d.user);
      else showLoginScreen();
    })
    .catch(() => showLoginScreen());
})();
