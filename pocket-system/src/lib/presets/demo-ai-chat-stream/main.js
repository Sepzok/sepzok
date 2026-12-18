/**
 * 随造流式聊 — commercial demo: sepzok.ai.chatStream
 * storage: sepzap-demo-ai-chat-stream-
 */
const PREFIX = 'sepzap-demo-ai-chat-stream-';
const KEYS = { messages: PREFIX + 'messages', draft: PREFIX + 'draft', seeded: PREFIX + 'seeded' };

const SEED = [
  { role: 'user', content: '写三句轻松开场白' },
  { role: 'assistant', content: '你好，我在听。\n先说一件小事也行。\n文字会一点点冒出来——不用等整段。' }
];

function byId(id) { return document.getElementById(id); }
function loadJSON(key, fallback) {
  try {
    var raw = localStorage.getItem(key);
    if (raw == null) return fallback;
    return JSON.parse(raw);
  } catch (e) { return fallback; }
}
function saveJSON(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch (e) {
    toast('本地保存失败（空间不足或隐私模式）', 'error');
    return false;
  }
}
function installKeyboardAssist() {
  if (window.__sepzokLayoutAssistInjected) return;
  window.__sepzokLayoutAssistInjected = true;
  var root = document.documentElement;
  function apply() {
    var vv = window.visualViewport;
    if (!vv) {
      root.style.setProperty('--vvh', window.innerHeight + 'px');
      root.style.setProperty('--vv-offset-top', '0px');
      return;
    }
    root.style.setProperty('--vvh', vv.height + 'px');
    root.style.setProperty('--vv-offset-top', vv.offsetTop + 'px');
  }
  apply();
  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', apply);
    window.visualViewport.addEventListener('scroll', apply);
  }
  window.addEventListener('resize', apply);
  document.addEventListener('focusin', function (e) {
    var t = e.target;
    if (!(t instanceof HTMLElement)) return;
    if (!t.matches('input, textarea, select, [contenteditable="true"]')) return;
    apply();
    window.setTimeout(function () {
      t.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'smooth' });
    }, 120);
  });
}
var toastTimer = null;
function toast(msg, kind) {
  var el = byId('toast');
  if (!el) return;
  el.hidden = !msg;
  el.textContent = msg || '';
  el.classList.remove('is-ok', 'is-err', 'is-busy');
  if (kind === 'ok') el.classList.add('is-ok');
  else if (kind === 'error') el.classList.add('is-err');
  else if (kind === 'busy') el.classList.add('is-busy');
  if (toastTimer) clearTimeout(toastTimer);
  if (msg) {
    toastTimer = setTimeout(function () { el.hidden = true; }, 2800);
  }
}
function showBanner(msg) {
  var el = byId('api-banner');
  if (!el) return;
  el.hidden = !msg;
  el.textContent = msg || '';
}
function uid() {
  return (crypto.randomUUID ? crypto.randomUUID() : ('id-' + Date.now() + '-' + Math.random().toString(16).slice(2)));
}

var handle = null;
function hasStream() {
  return typeof sepzok !== 'undefined' && sepzok.ai && typeof sepzok.ai.chatStream === 'function';
}
function hasProviderBridge() {
  return typeof sepzok !== 'undefined' && sepzok.ai &&
    typeof sepzok.ai.getProviders === 'function';
}
function selectedLlmProvider(view) {
  if (!view || !Array.isArray(view.options)) return null;
  for (var i = 0; i < view.options.length; i += 1) {
    if (view.options[i].id === view.selectedId) return view.options[i];
  }
  return null;
}
async function refreshStreamReadiness() {
  var pill = byId('conn-pill');
  if (!pill) return;
  pill.classList.remove('is-ok', 'is-err');
  if (!hasStream()) {
    showBanner('当前环境无 sepzok.ai.chatStream（Studio 预览常见）。真机/配对网关后可用；勿硬编码 Key。');
    pill.textContent = '未连接';
    pill.classList.add('is-err');
    return;
  }
  if (!hasProviderBridge()) {
    showBanner('');
    pill.textContent = '已连接';
    pill.classList.add('is-ok');
    return;
  }
  try {
    var view = await sepzok.ai.getProviders();
    var selected = selectedLlmProvider(view);
    if (selected && !selected.ready) {
      pill.textContent = '未就绪';
      pill.classList.add('is-err');
      showBanner(selected.hint || '当前模型未就绪。请到设置 → AI 配置官方模型。');
      return;
    }
    showBanner('');
    pill.textContent = '已连接';
    pill.classList.add('is-ok');
  } catch (err) {
    pill.textContent = '未连接';
    pill.classList.add('is-err');
    showBanner(err && err.message ? err.message : '无法读取模型状态');
  }
}
function ensureSeed() {
  if (loadJSON(KEYS.seeded, false)) return loadJSON(KEYS.messages, []);
  var msgs = SEED.slice();
  saveJSON(KEYS.messages, msgs);
  saveJSON(KEYS.seeded, true);
  return msgs;
}
function renderMessages(list) {
  var box = byId('messages');
  var empty = byId('empty');
  box.textContent = '';
  if (!list.length) { empty.hidden = false; return; }
  empty.hidden = true;
  list.forEach(function (m) {
    var el = document.createElement('div');
    el.className = 'bubble ' + (m.role === 'user' ? 'user' : 'assistant');
    el.textContent = m.content;
    box.appendChild(el);
  });
  box.scrollTop = box.scrollHeight;
}
var voiceInput = null;
function setStreamingUI(on) {
  byId('btn-send').disabled = on;
  byId('btn-stop').hidden = !on;
  byId('btn-clear').disabled = on;
  if (voiceInput) voiceInput.setDisabled(on);
}
installKeyboardAssist();
voiceInput = window.PocketVoiceInput
  ? window.PocketVoiceInput.mount({
      textarea: byId('prompt'),
      onStatus: function (msg, kind) { toast(msg, kind || 'error'); },
      onDraft: function () { saveJSON(KEYS.draft, byId('prompt').value); },
    })
  : null;
var messages = ensureSeed();
if (!Array.isArray(messages)) messages = SEED.slice();
renderMessages(messages);
byId('prompt').value = loadJSON(KEYS.draft, '') || '';
var pill = byId('conn-pill');
if (typeof installLlmProviderSwitcher === 'function') {
  installLlmProviderSwitcher(toast);
}
if (!hasStream()) {
  showBanner('当前环境无 sepzok.ai.chatStream（Studio 预览常见）。真机/配对网关后可用；勿硬编码 Key。');
  pill.textContent = '未连接';
  pill.classList.add('is-err');
} else {
  void refreshStreamReadiness();
}
byId('quick-chips').addEventListener('click', function (e) {
  var btn = e.target.closest('.chip');
  if (!btn) return;
  document.querySelectorAll('#quick-chips .chip').forEach(function (c) { c.classList.remove('is-active'); });
  btn.classList.add('is-active');
  byId('prompt').value = btn.getAttribute('data-q') || '';
  saveJSON(KEYS.draft, byId('prompt').value);
});
byId('prompt').addEventListener('input', function () { saveJSON(KEYS.draft, byId('prompt').value); });
byId('btn-clear').onclick = function () {
  if (handle) return;
  if (!confirm('清空全部对话？')) return;
  messages = [];
  saveJSON(KEYS.messages, messages);
  saveJSON(KEYS.seeded, true);
  renderMessages(messages);
  toast('已清空', 'ok');
};
byId('btn-stop').onclick = function () {
  if (handle && typeof handle.cancel === 'function') {
    handle.cancel();
    handle = null;
    var last = byId('messages').querySelector('.bubble.assistant.streaming');
    if (last) {
      last.classList.remove('streaming');
      var text = last.textContent || '';
      if (text) {
        messages.push({ role: 'assistant', content: text + '\n（已停止）' });
        saveJSON(KEYS.messages, messages);
      }
    }
    setStreamingUI(false);
    toast('已停止生成', 'error');
  }
};
byId('btn-send').onclick = function () {
  var prompt = byId('prompt').value.trim();
  if (!prompt) { toast('请先输入内容', 'error'); return; }
  saveJSON(KEYS.draft, prompt);
  if (!hasStream()) { toast('无 chatStream，未发送', 'error'); return; }
  if (handle && typeof handle.cancel === 'function') handle.cancel();
  messages.push({ role: 'user', content: prompt });
  saveJSON(KEYS.messages, messages);
  byId('prompt').value = '';
  saveJSON(KEYS.draft, '');
  renderMessages(messages);
  var assistant = document.createElement('div');
  assistant.className = 'bubble assistant streaming';
  assistant.textContent = '';
  byId('messages').appendChild(assistant);
  byId('empty').hidden = true;
  setStreamingUI(true);
  toast('流式生成中…', 'busy');
  handle = sepzok.ai.chatStream({
    messages: [{ role: 'user', content: prompt }],
    onDelta: function (t) {
      assistant.textContent += t;
      byId('messages').scrollTop = byId('messages').scrollHeight;
    },
    onDone: function (p) {
      assistant.classList.remove('streaming');
      var text = ((p && p.text) || assistant.textContent || '').trim();
      if (text) {
        messages.push({ role: 'assistant', content: text });
        saveJSON(KEYS.messages, messages);
      }
      handle = null;
      setStreamingUI(false);
      toast('完成 ' + text.length + ' 字', 'ok');
    },
    onError: function (e) {
      assistant.classList.remove('streaming');
      var err = e || '流式错误';
      if (!assistant.textContent) assistant.textContent = '出错：' + err;
      else {
        messages.push({ role: 'assistant', content: assistant.textContent });
        saveJSON(KEYS.messages, messages);
      }
      handle = null;
      setStreamingUI(false);
      toast(String(err), 'error');
    }
  });
};
