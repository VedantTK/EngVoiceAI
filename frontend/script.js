/**
 * EngVoiceAI — script.js
 * Full chat logic: API calls, Speech-to-Text, Text-to-Speech,
 * dark/light mode, session stats, and UI state management.
 */

'use strict';

// ── Configuration ────────────────────────────────────────────────────────────
const API_BASE = 'http://localhost:8000';

// ── DOM References ───────────────────────────────────────────────────────────
const messagesContainer = document.getElementById('messages-container');
const welcomeScreen     = document.getElementById('welcome-screen');
const userInput         = document.getElementById('user-input');
const sendBtn           = document.getElementById('send-btn');
const micBtn            = document.getElementById('mic-btn');
const themeBtn          = document.getElementById('theme-btn');
const clearHistoryBtn   = document.getElementById('clear-history-btn');
const hamburgerBtn      = document.getElementById('hamburger-btn');
const sidebar           = document.getElementById('sidebar');
const sidebarOverlay    = document.getElementById('sidebar-overlay');
const toast             = document.getElementById('toast');
const voiceSelect       = document.getElementById('voice-select');
const aiStatusText      = document.getElementById('ai-status-text');
const statusDot         = document.getElementById('status-dot');

// Stat counters
const statMessages    = document.getElementById('stat-messages');
const statCorrections = document.getElementById('stat-corrections');
const statTime        = document.getElementById('stat-time');

// ── App State ────────────────────────────────────────────────────────────────
let messageCount    = 0;
let correctionCount = 0;
let sessionStart    = Date.now();
let isLoading       = false;
let isRecording     = false;
let currentUtterance = null;
let toastTimer      = null;

// Speech APIs
const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
let recognition = null;
let availableVoices = [];

// ── Init ─────────────────────────────────────────────────────────────────────
window.addEventListener('DOMContentLoaded', () => {
  initTheme();
  initVoices();
  initSpeechRecognition();
  startSessionTimer();
  attachEventListeners();
  checkBackendHealth();
});

// ── Theme ─────────────────────────────────────────────────────────────────────
function initTheme() {
  const saved = localStorage.getItem('engvoiceai-theme') || 'dark';
  applyTheme(saved);
}

function applyTheme(theme) {
  document.documentElement.setAttribute('data-theme', theme);
  themeBtn.textContent = theme === 'dark' ? '🌙' : '☀️';
  themeBtn.setAttribute('title', `Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`);
  localStorage.setItem('engvoiceai-theme', theme);
}

function toggleTheme() {
  const current = document.documentElement.getAttribute('data-theme');
  applyTheme(current === 'dark' ? 'light' : 'dark');
}

// ── TTS Voices ───────────────────────────────────────────────────────────────
function initVoices() {
  if (!window.speechSynthesis) return;

  const populate = () => {
    availableVoices = window.speechSynthesis.getVoices().filter(v => v.lang.startsWith('en'));
    voiceSelect.innerHTML = '<option value="">🔊 Default Voice</option>';
    availableVoices.forEach((v, i) => {
      const opt = document.createElement('option');
      opt.value = i;
      opt.textContent = `${v.name} (${v.lang})`;
      voiceSelect.appendChild(opt);
    });
  };

  populate();
  window.speechSynthesis.onvoiceschanged = populate;
}

function getSelectedVoice() {
  const idx = voiceSelect.value;
  if (idx === '' || !availableVoices[idx]) return null;
  return availableVoices[idx];
}

// ── Text-to-Speech ───────────────────────────────────────────────────────────
function speak(text, btn = null) {
  if (!window.speechSynthesis) return;

  // Cancel previous utterance
  window.speechSynthesis.cancel();
  if (btn && btn.classList.contains('playing')) {
    btn.classList.remove('playing');
    btn.textContent = '🔊 Listen';
    return;
  }

  // Reset any other playing buttons
  document.querySelectorAll('.tts-btn.playing').forEach(b => {
    b.classList.remove('playing');
    b.textContent = '🔊 Listen';
  });

  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = 'en-US';
  utterance.rate = 0.9;
  utterance.pitch = 1.05;

  const voice = getSelectedVoice();
  if (voice) utterance.voice = voice;

  if (btn) {
    btn.classList.add('playing');
    btn.textContent = '⏹ Stop';
  }

  utterance.onend = () => {
    if (btn) {
      btn.classList.remove('playing');
      btn.textContent = '🔊 Listen';
    }
  };

  utterance.onerror = () => {
    if (btn) {
      btn.classList.remove('playing');
      btn.textContent = '🔊 Listen';
    }
  };

  currentUtterance = utterance;
  window.speechSynthesis.speak(utterance);
}

// ── Speech Recognition (STT) ──────────────────────────────────────────────────
function initSpeechRecognition() {
  if (!SpeechRecognition) {
    micBtn.title = 'Speech recognition not supported in this browser';
    micBtn.style.opacity = '0.4';
    micBtn.style.cursor = 'not-allowed';
    return;
  }

  recognition = new SpeechRecognition();
  recognition.lang = 'en-US';
  recognition.interimResults = true;
  recognition.maxAlternatives = 1;
  recognition.continuous = false;

  recognition.onstart = () => {
    isRecording = true;
    micBtn.classList.add('recording');
    micBtn.textContent = '⏹';
    micBtn.setAttribute('aria-label', 'Stop recording');
    userInput.placeholder = '🎙️ Listening… speak now';
    setAIStatus('🎙️ Listening…');
  };

  recognition.onerror = (e) => {
    console.error('Recognition error:', e.error);
    const messages = {
      'not-allowed': 'Microphone access denied. Please allow mic permissions.',
      'no-speech': 'No speech detected. Please try again.',
      'network': 'Network error. Please check your connection.',
    };
    showToast(messages[e.error] || `Voice error: ${e.error}`, 'error');
    stopRecording();
  };

  recognition.onend = () => {
    if (isRecording) stopRecording();
  };

  recognition.onresult = (e) => {
    let interim = '';
    let final = '';
    for (let i = e.resultIndex; i < e.results.length; i++) {
      const t = e.results[i][0].transcript;
      if (e.results[i].isFinal) final += t;
      else interim += t;
    }
    userInput.value = final || interim;
    autoResize();
    updateSendBtn();

    if (final) {
      stopRecording();
      // Auto-send after a brief moment
      setTimeout(() => sendMessage(), 400);
    }
  };
}

function toggleRecording() {
  if (!recognition) return;
  if (isRecording) {
    recognition.stop();
    stopRecording();
  } else {
    try {
      recognition.start();
    } catch (e) {
      showToast('Could not start microphone. Try again.', 'error');
    }
  }
}

function stopRecording() {
  isRecording = false;
  micBtn.classList.remove('recording');
  micBtn.textContent = '🎤';
  micBtn.setAttribute('aria-label', 'Start voice recording');
  userInput.placeholder = 'Type in English or click 🎤 to speak…';
  setAIStatus('English Tutor • Online');
}

// ── Send Message ──────────────────────────────────────────────────────────────
async function sendMessage() {
  const text = userInput.value.trim();
  if (!text || isLoading) return;

  // Hide welcome screen
  if (welcomeScreen.style.display !== 'none') {
    welcomeScreen.style.display = 'none';
  }

  appendUserMessage(text);
  userInput.value = '';
  autoResize();
  updateSendBtn();

  messageCount++;
  updateStats();

  const typingEl = showTypingIndicator();
  setLoading(true);
  setAIStatus('Aria is typing…');

  try {
    const res = await fetch(`${API_BASE}/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: text }),
    });

    if (!res.ok) {
      const err = await res.json().catch(() => ({ detail: 'Unknown error' }));
      throw new Error(err.detail || `HTTP ${res.status}`);
    }

    const data = await res.json();
    removeTypingIndicator(typingEl);
    appendAIMessage(data);

    // Count corrections (skip if no correction found or message is correct)
    const noCorrection = data.correction === '—'
      || data.correction.toLowerCase().includes('correct')
      || data.correction === '';
    if (!noCorrection) {
      correctionCount++;
      updateStats();
    }

  } catch (err) {
    removeTypingIndicator(typingEl);
    appendErrorMessage(err.message);
    showToast(`Error: ${err.message}`, 'error');
  } finally {
    setLoading(false);
    setAIStatus('English Tutor • Online');
    scrollToBottom();
  }
}

// ── Clear History ─────────────────────────────────────────────────────────────
async function clearHistory() {
  try {
    await fetch(`${API_BASE}/chat/history`, { method: 'DELETE' });
  } catch (e) {
    // Silent fail — even if the backend call fails, clear the UI
  }

  // Clear DOM messages (keep welcome screen hidden if user already chatted)
  const msgs = messagesContainer.querySelectorAll('.message-group, .correction-card');
  msgs.forEach(m => m.remove());

  // Reset welcome screen
  welcomeScreen.style.display = '';
  messagesContainer.prepend(welcomeScreen);

  messageCount = 0;
  correctionCount = 0;
  sessionStart = Date.now();
  updateStats();
  showToast('Conversation cleared! Ready for a fresh start 🎉', 'success');

  // Close sidebar on mobile
  closeSidebar();
}

// ── Backend Health Check ──────────────────────────────────────────────────────
async function checkBackendHealth() {
  try {
    const res = await fetch(`${API_BASE}/`, { signal: AbortSignal.timeout(5000) });
    if (!res.ok) throw new Error('Unhealthy');
    statusDot.style.background = 'var(--success)';
    statusDot.style.boxShadow = '0 0 8px var(--success)';
  } catch {
    statusDot.style.background = 'var(--danger)';
    statusDot.style.boxShadow = '0 0 8px var(--danger)';
    setAIStatus('Offline — backend unreachable');
    showToast('⚠️ Backend is offline. Make sure the server is running on port 8000.', 'error');
  }
}

// ── DOM Helpers ───────────────────────────────────────────────────────────────

/** Append a user message bubble. */
function appendUserMessage(text) {
  const group = createMessageGroup('user');

  const meta = createMeta('You', 'user-avatar', '👤');
  const bubble = document.createElement('div');
  bubble.className = 'bubble user-bubble';
  bubble.textContent = text;

  group.appendChild(meta);
  group.appendChild(bubble);
  messagesContainer.appendChild(group);
  scrollToBottom();
}

/** Append AI reply + correction card. */
function appendAIMessage(data) {
  const group = createMessageGroup('ai');

  const meta = createMeta('Aria', 'ai-avatar', '🎓');
  // Reply bubble
  const bubble = document.createElement('div');
  bubble.className = 'bubble ai-bubble';
  bubble.textContent = data.reply;

  // TTS button for the reply
  const ttsBtn = document.createElement('button');
  ttsBtn.className = 'tts-btn';
  ttsBtn.textContent = '🔊 Listen';
  ttsBtn.setAttribute('aria-label', 'Listen to Aria\'s reply');
  ttsBtn.addEventListener('click', () => speak(data.reply, ttsBtn));

  group.appendChild(meta);
  group.appendChild(bubble);
  group.appendChild(ttsBtn);
  messagesContainer.appendChild(group);

  // Correction card (only show if there's meaningful data)
  const hasCorrection = data.correction && data.correction !== '—';
  const hasBetter     = data.better_sentence && data.better_sentence !== '—';
  const hasReason     = data.reason && data.reason !== '—';

  if (hasCorrection || hasBetter || hasReason) {
    const card = buildCorrectionCard(data);
    messagesContainer.appendChild(card);
  }

  scrollToBottom();

  // Auto-speak Aria's reply
  // (slight delay so DOM settles)
  if (window.speechSynthesis) {
    setTimeout(() => speak(data.reply, ttsBtn), 300);
  }
}

/** Create the correction feedback card. */
function buildCorrectionCard(data) {
  const card = document.createElement('div');
  card.className = 'correction-card';

  card.innerHTML = `
    <div class="correction-card-header">✏️ &nbsp;Grammar Feedback</div>

    ${data.correction && data.correction !== '—' ? `
    <div class="correction-row">
      <div class="correction-label">Correction</div>
      <div class="correction-value">${escapeHtml(data.correction)}</div>
    </div>` : ''}

    ${data.better_sentence && data.better_sentence !== '—' ? `
    <div class="correction-row">
      <div class="correction-label">Better way to say it</div>
      <div class="correction-value better">"${escapeHtml(data.better_sentence)}"</div>
    </div>` : ''}

    ${data.reason && data.reason !== '—' ? `
    <div class="correction-row">
      <div class="correction-label">Why</div>
      <div class="correction-value">${escapeHtml(data.reason)}</div>
    </div>` : ''}
  `;

  // TTS for the "better sentence"
  if (data.better_sentence && data.better_sentence !== '—') {
    const ttsBtn = document.createElement('button');
    ttsBtn.className = 'tts-btn';
    ttsBtn.textContent = '🔊 Hear it said better';
    ttsBtn.setAttribute('aria-label', 'Listen to the corrected sentence');
    ttsBtn.addEventListener('click', () => speak(data.better_sentence, ttsBtn));
    card.appendChild(ttsBtn);
  }

  return card;
}

/** Append a styled error message. */
function appendErrorMessage(msg) {
  const group = createMessageGroup('ai');
  const meta = createMeta('Aria', 'ai-avatar', '🎓');
  const bubble = document.createElement('div');
  bubble.className = 'bubble ai-bubble';
  bubble.style.borderColor = 'rgba(248,113,113,0.3)';
  bubble.innerHTML = `<span style="color:var(--danger)">⚠️ Oops!</span> ${escapeHtml(msg)}<br><small style="color:var(--text-muted);margin-top:4px;display:block;">Please check if the backend is running on port 8000.</small>`;
  group.appendChild(meta);
  group.appendChild(bubble);
  messagesContainer.appendChild(group);
}

/** Create a .message-group element. */
function createMessageGroup(role) {
  const g = document.createElement('div');
  g.className = `message-group ${role}`;
  return g;
}

/** Create the avatar + sender name + timestamp row. */
function createMeta(name, avatarClass, emoji) {
  const meta = document.createElement('div');
  meta.className = 'message-meta';

  const avatar = document.createElement('div');
  avatar.className = `avatar ${avatarClass}`;
  avatar.textContent = emoji;
  avatar.setAttribute('aria-hidden', 'true');

  const senderName = document.createElement('span');
  senderName.className = 'sender-name';
  senderName.textContent = name;

  const ts = document.createElement('span');
  ts.className = 'timestamp';
  ts.textContent = formatTime(new Date());

  meta.appendChild(avatar);
  meta.appendChild(senderName);
  meta.appendChild(ts);
  return meta;
}

/** Show and return the typing indicator element. */
function showTypingIndicator() {
  const wrapper = document.createElement('div');
  wrapper.className = 'typing-indicator';
  wrapper.id = 'typing-indicator';

  const avatar = document.createElement('div');
  avatar.className = 'avatar ai-avatar';
  avatar.textContent = '🎓';
  avatar.setAttribute('aria-hidden', 'true');

  const bubble = document.createElement('div');
  bubble.className = 'typing-bubble';
  bubble.setAttribute('aria-label', 'Aria is typing');
  bubble.innerHTML = `
    <div class="typing-dot"></div>
    <div class="typing-dot"></div>
    <div class="typing-dot"></div>
  `;

  wrapper.appendChild(avatar);
  wrapper.appendChild(bubble);
  messagesContainer.appendChild(wrapper);
  scrollToBottom();
  return wrapper;
}

function removeTypingIndicator(el) {
  if (el && el.parentNode) el.parentNode.removeChild(el);
}

// ── UI State Helpers ──────────────────────────────────────────────────────────

function setLoading(state) {
  isLoading = state;
  sendBtn.disabled = state || !userInput.value.trim();
  userInput.disabled = state;
  if (state) {
    micBtn.disabled = true;
    micBtn.style.opacity = '0.4';
  } else {
    micBtn.disabled = false;
    micBtn.style.opacity = '1';
  }
}

function setAIStatus(text) {
  aiStatusText.textContent = text;
}

function updateSendBtn() {
  sendBtn.disabled = !userInput.value.trim() || isLoading;
}

function autoResize() {
  userInput.style.height = 'auto';
  userInput.style.height = Math.min(userInput.scrollHeight, 140) + 'px';
}

function scrollToBottom() {
  requestAnimationFrame(() => {
    messagesContainer.scrollTop = messagesContainer.scrollHeight;
  });
}

// ── Session Timer ─────────────────────────────────────────────────────────────
function startSessionTimer() {
  setInterval(() => {
    const elapsed = Math.floor((Date.now() - sessionStart) / 1000);
    const m = String(Math.floor(elapsed / 60)).padStart(2, '0');
    const s = String(elapsed % 60).padStart(2, '0');
    statTime.textContent = `${m}:${s}`;
  }, 1000);
}

function updateStats() {
  statMessages.textContent = messageCount;
  statCorrections.textContent = correctionCount;
}

// ── Sidebar (Mobile) ──────────────────────────────────────────────────────────
function openSidebar() {
  sidebar.classList.add('open');
  sidebarOverlay.classList.add('visible');
  hamburgerBtn.setAttribute('aria-expanded', 'true');
  hamburgerBtn.textContent = '✕';
}

function closeSidebar() {
  sidebar.classList.remove('open');
  sidebarOverlay.classList.remove('visible');
  hamburgerBtn.setAttribute('aria-expanded', 'false');
  hamburgerBtn.textContent = '☰';
}

function toggleSidebar() {
  sidebar.classList.contains('open') ? closeSidebar() : openSidebar();
}

// ── Toast ─────────────────────────────────────────────────────────────────────
function showToast(message, type = 'info') {
  clearTimeout(toastTimer);
  toast.textContent = message;
  toast.className = `toast ${type} visible`;
  toastTimer = setTimeout(() => {
    toast.classList.remove('visible');
  }, 4000);
}

// ── Utilities ─────────────────────────────────────────────────────────────────
function formatTime(date) {
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function escapeHtml(text) {
  const d = document.createElement('div');
  d.textContent = text;
  return d.innerHTML;
}

// ── Event Listeners ───────────────────────────────────────────────────────────
function attachEventListeners() {
  // Send on button click
  sendBtn.addEventListener('click', sendMessage);

  // Keyboard: Enter to send, Shift+Enter for new line
  userInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  });

  // Auto-resize textarea
  userInput.addEventListener('input', () => {
    autoResize();
    updateSendBtn();
  });

  // Mic button
  micBtn.addEventListener('click', toggleRecording);

  // Theme toggle
  themeBtn.addEventListener('click', toggleTheme);

  // Clear history
  clearHistoryBtn.addEventListener('click', clearHistory);

  // Mobile sidebar
  hamburgerBtn.addEventListener('click', toggleSidebar);
  sidebarOverlay.addEventListener('click', closeSidebar);

  // Suggestion chips
  document.querySelectorAll('.chip').forEach(chip => {
    chip.addEventListener('click', () => {
      const text = chip.getAttribute('data-text');
      if (text) {
        userInput.value = text;
        autoResize();
        updateSendBtn();
        userInput.focus();
        sendMessage();
      }
    });
  });

  // Close sidebar with Escape key
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeSidebar();
  });
}
