// GymFlow AI Widget — Ronnie Coleman Floating Chat
import { askRonnie, getRonnieOpener, fetchOwnerContext, buildMemberContext } from './ai.js';
import { db } from './firebase-config.js';
import { collection, getDocs, query, where, limit } from 'https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore.js';

let _widgetOpen = false;
let _chatHistory = [];
let _recognition = null;
let _speaking = false;
let _userData = null;
let _gymContext = null;

// ─── Initialize widget ────────────────────────────────────────────────────────
export function initAIWidget(userData) {
  _userData = userData;
  _chatHistory = [];

  // Remove existing widget if re-init
  document.getElementById('ai-widget-root')?.remove();

  const root = document.createElement('div');
  root.id = 'ai-widget-root';
  root.innerHTML = `
    <!-- Floating trigger button -->
    <button id="ai-fab" onclick="window._aiToggle()" title="Ask Ronnie Coleman">
      <div class="ai-fab-inner">
        <span class="ai-fab-icon">💪</span>
        <span class="ai-fab-pulse"></span>
      </div>
    </button>

    <!-- Chat panel -->
    <div id="ai-panel" class="ai-panel hidden">
      <!-- Header -->
      <div class="ai-header">
        <div class="ai-header-left">
          <div class="ai-avatar">🏆</div>
          <div>
            <div class="ai-name">Ronnie Coleman</div>
            <div class="ai-subtitle" id="ai-status">8x Mr. Olympia · YEAH BUDDY!</div>
          </div>
        </div>
        <div class="ai-header-actions">
          <button class="ai-icon-btn" onclick="window._aiClear()" title="Clear chat"><i class="fas fa-trash-alt"></i></button>
          <button class="ai-icon-btn" onclick="window._aiToggle()" title="Close"><i class="fas fa-times"></i></button>
        </div>
      </div>

      <!-- Messages -->
      <div class="ai-messages" id="ai-messages">
        <div class="ai-msg ai-msg-bot">
          <div class="ai-msg-bubble">
            <strong>YEAH BUDDY! 💪</strong><br>
            I'm Ronnie Coleman — 8x Mr. Olympia and your GymFlow AI coach!<br><br>
            ${userData.role === 'owner' ? `As a gym owner, I can help you with member analytics, revenue insights, staff management, business strategies and much more!` :
              userData.role === 'user' ? `I'm here to help you with workout plans, nutrition, exercises, your membership and anything fitness-related!` :
              `I'm your AI assistant for managing and growing GymFlow!`}
            <br><br>What you need, bodybuilder? <strong>AIN'T NOTHIN' BUT A PEANUT!</strong>
          </div>
        </div>
      </div>

      <!-- Quick suggestions -->
      <div class="ai-suggestions" id="ai-suggestions">
        ${getQuickSuggestions(userData.role).map(s=>`
          <button class="ai-suggestion-btn" onclick="window._aiSendSuggestion('${s.replace(/'/g,"\\'")}')">${s}</button>
        `).join('')}
      </div>

      <!-- Input -->
      <div class="ai-input-row">
        <button class="ai-icon-btn ai-mic-btn" id="ai-mic-btn" onclick="window._aiToggleVoice()" title="Voice input">
          <i class="fas fa-microphone"></i>
        </button>
        <textarea id="ai-input" class="ai-input" rows="1" placeholder="Ask Ronnie anything..." 
          onkeydown="if(event.key==='Enter'&&!event.shiftKey){event.preventDefault();window._aiSend()}"
          oninput="this.style.height='auto';this.style.height=Math.min(this.scrollHeight,120)+'px'"></textarea>
        <button class="ai-send-btn" onclick="window._aiSend()" id="ai-send-btn">
          <i class="fas fa-paper-plane"></i>
        </button>
      </div>
      <div class="ai-footer-note">💪 Ronnie Coleman AI — 8x Mr. Olympia</div>
    </div>`;

  document.body.appendChild(root);

  // Set up globals
  window._aiToggle = toggleWidget;
  window._aiSend = sendMessage;
  window._aiClear = clearChat;
  window._aiToggleVoice = toggleVoice;
  window._aiSendSuggestion = (text) => {
    const input = document.getElementById('ai-input');
    if (input) { input.value = text; sendMessage(); }
  };

  // Pre-load context
  loadContext();
}

function getQuickSuggestions(role) {
  if (role === 'owner') return [
    '📊 How many active members?',
    '💰 Revenue this month?',
    '⏰ Who\'s expiring soon?',
    '📣 Write a promo message',
    '📈 How to get more members?'
  ];
  if (role === 'user') return [
    '💪 Create my workout plan',
    '🥗 Give me a meal plan',
    '⏳ When does my membership expire?',
    '🎯 How to build muscle fast?',
    '🏃 Best cardio for fat loss?'
  ];
  return [
    '📊 Show platform stats',
    '💡 Growth suggestions',
    '🔧 System health check'
  ];
}

async function loadContext() {
  if (!_userData) return;
  try {
    if (_userData.role === 'owner') {
      _gymContext = await fetchOwnerContext(db, _userData.uid);
      if (_gymContext) _gymContext.gymName = _userData.gymName || _userData.name;
    } else if (_userData.role === 'user') {
      const memSnap = await getDocs(query(collection(db,'memberships'), where('userId','==',_userData.uid), limit(1)));
      const mem = memSnap.empty ? null : memSnap.docs[0].data();
      _gymContext = buildMemberContext(_userData, mem);
    }
  } catch(e) { console.warn('AI context load failed:', e); }
}

// ─── Toggle widget ────────────────────────────────────────────────────────────
function toggleWidget() {
  _widgetOpen = !_widgetOpen;
  const panel = document.getElementById('ai-panel');
  const fab = document.getElementById('ai-fab');
  if (!panel) return;

  if (_widgetOpen) {
    panel.classList.remove('hidden');
    panel.classList.add('ai-panel-open');
    fab.classList.add('ai-fab-active');
    setTimeout(() => document.getElementById('ai-input')?.focus(), 200);
  } else {
    panel.classList.remove('ai-panel-open');
    fab.classList.remove('ai-fab-active');
    setTimeout(() => panel.classList.add('hidden'), 300);
    stopSpeech();
  }
}

// ─── Send message ─────────────────────────────────────────────────────────────
async function sendMessage() {
  const input = document.getElementById('ai-input');
  const text = input?.value.trim();
  if (!text) return;

  input.value = '';
  input.style.height = 'auto';

  // Hide suggestions after first message
  const sugg = document.getElementById('ai-suggestions');
  if (sugg) sugg.style.display = 'none';

  // Add user message
  addMessage('user', text);

  // Show typing indicator
  const typingId = addTypingIndicator();

  // Disable send
  const sendBtn = document.getElementById('ai-send-btn');
  if (sendBtn) sendBtn.disabled = true;

  const lang = localStorage.getItem('gymflow_lang') || 'en';

  try {
    const response = await askRonnie(
      text,
      _userData?.role || 'user',
      lang,
      _gymContext,
      _chatHistory
    );

    // Remove typing indicator
    document.getElementById(typingId)?.remove();

    // Add to history
    _chatHistory.push({ role: 'user', parts: [{ text }] });
    _chatHistory.push({ role: 'model', parts: [{ text: response }] });

    // Keep history manageable (last 20 turns)
    if (_chatHistory.length > 40) _chatHistory = _chatHistory.slice(-40);

    // Add response
    addMessage('bot', response);

    // Speak the response
    speakText(response, lang);

  } catch(e) {
    document.getElementById(typingId)?.remove();
    addMessage('bot', `YEAH BUDDY! Hit a snag — ${e.message}. But we don't quit! Try again!`);
  } finally {
    if (sendBtn) sendBtn.disabled = false;
    document.getElementById('ai-input')?.focus();
  }
}

// ─── Messages ─────────────────────────────────────────────────────────────────
function addMessage(type, text) {
  const msgs = document.getElementById('ai-messages');
  if (!msgs) return;

  const div = document.createElement('div');
  div.className = `ai-msg ai-msg-${type}`;

  // Format text — convert markdown-style bold/newlines
  const formatted = text
    .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
    .replace(/\*(.*?)\*/g, '<em>$1</em>')
    .replace(/\n/g, '<br>');

  div.innerHTML = `
    <div class="ai-msg-bubble">
      ${formatted}
      ${type==='bot'?`<button class="ai-speak-btn" onclick="window._aiSpeak(this)" data-text="${text.replace(/"/g,'&quot;')}" title="Listen">
        <i class="fas fa-volume-up"></i>
      </button>`:''}
    </div>`;

  msgs.appendChild(div);
  msgs.scrollTop = msgs.scrollHeight;

  window._aiSpeak = (btn) => {
    const text = btn.getAttribute('data-text');
    const lang = localStorage.getItem('gymflow_lang') || 'en';
    speakText(text, lang);
  };
}

function addTypingIndicator() {
  const msgs = document.getElementById('ai-messages');
  if (!msgs) return 'typing-none';
  const id = 'typing-' + Date.now();
  const div = document.createElement('div');
  div.id = id;
  div.className = 'ai-msg ai-msg-bot';
  div.innerHTML = `<div class="ai-msg-bubble ai-typing"><span></span><span></span><span></span></div>`;
  msgs.appendChild(div);
  msgs.scrollTop = msgs.scrollHeight;
  return id;
}

function clearChat() {
  _chatHistory = [];
  const msgs = document.getElementById('ai-messages');
  if (!msgs) return;
  msgs.innerHTML = `<div class="ai-msg ai-msg-bot"><div class="ai-msg-bubble"><strong>LIGHTWEIGHT BABY!</strong> 💪 Chat cleared. What you need now, bodybuilder?</div></div>`;
  const sugg = document.getElementById('ai-suggestions');
  if (sugg) sugg.style.display = 'flex';
}

// ─── Voice Input (Speech Recognition) ────────────────────────────────────────
function toggleVoice() {
  const btn = document.getElementById('ai-mic-btn');
  const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;

  if (!SpeechRec) {
    const input = document.getElementById('ai-input');
    if (input) input.placeholder = 'Voice not supported in this browser';
    return;
  }

  if (_recognition) {
    _recognition.stop();
    _recognition = null;
    if (btn) btn.classList.remove('ai-mic-active');
    return;
  }

  const lang = localStorage.getItem('gymflow_lang') || 'en';
  const langMap = { en: 'en-US', am: 'am-ET', ti: 'ti-ER' };

  _recognition = new SpeechRec();
  _recognition.lang = langMap[lang] || 'en-US';
  _recognition.continuous = false;
  _recognition.interimResults = true;

  if (btn) btn.classList.add('ai-mic-active');
  updateStatus('Listening... speak now 🎤');

  _recognition.onresult = (e) => {
    const transcript = Array.from(e.results).map(r => r[0].transcript).join('');
    const input = document.getElementById('ai-input');
    if (input) input.value = transcript;
  };

  _recognition.onend = () => {
    if (btn) btn.classList.remove('ai-mic-active');
    updateStatus('8x Mr. Olympia · YEAH BUDDY!');
    _recognition = null;
    // Auto-send if there's text
    const input = document.getElementById('ai-input');
    if (input?.value.trim()) setTimeout(sendMessage, 300);
  };

  _recognition.onerror = () => {
    if (btn) btn.classList.remove('ai-mic-active');
    updateStatus('8x Mr. Olympia · YEAH BUDDY!');
    _recognition = null;
  };

  _recognition.start();
}

// ─── Voice Output (Text to Speech) ───────────────────────────────────────────
function speakText(text, lang = 'en') {
  if (!window.speechSynthesis) return;
  stopSpeech();

  // Clean text for speech — remove markdown
  const clean = text
    .replace(/\*\*/g,'').replace(/\*/g,'').replace(/<[^>]+>/g,'')
    .replace(/#{1,6}\s/g,'').substring(0, 500); // limit length

  const utterance = new SpeechSynthesisUtterance(clean);
  const langMap = { en: 'en-US', am: 'am-ET', ti: 'ti-ER' };
  utterance.lang = langMap[lang] || 'en-US';
  utterance.rate = 0.95;
  utterance.pitch = 1.1;
  utterance.volume = 0.9;

  // Try to use a deep male voice for Ronnie effect
  const voices = window.speechSynthesis.getVoices();
  const maleVoice = voices.find(v => v.lang.startsWith(langMap[lang]||'en') && v.name.toLowerCase().includes('male')) ||
                    voices.find(v => v.lang.startsWith('en') && (v.name.includes('David') || v.name.includes('James') || v.name.includes('Guy'))) ||
                    voices.find(v => v.lang.startsWith('en'));
  if (maleVoice) utterance.voice = maleVoice;

  _speaking = true;
  utterance.onend = () => { _speaking = false; };
  window.speechSynthesis.speak(utterance);
}

function stopSpeech() {
  if (window.speechSynthesis) window.speechSynthesis.cancel();
  _speaking = false;
}

function updateStatus(text) {
  const el = document.getElementById('ai-status');
  if (el) el.textContent = text;
}
