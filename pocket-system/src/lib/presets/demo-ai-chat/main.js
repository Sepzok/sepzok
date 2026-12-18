/**
 * 随造短答 — commercial demo: sepzok.ai.chat
 * storage: sepzap-demo-ai-chat-
 */
const PREFIX = 'sepzap-demo-ai-chat-';
const KEYS = { messages: PREFIX + 'messages', draft: PREFIX + 'draft', seeded: PREFIX + 'seeded' };

const SEED = [
  { role: 'user', content: '用一句话介绍随造轻应用' },
  { role: 'assistant', content: '随造轻应用是跑在宿主里的小网页：本地数据、系统能力桥接，打开就能用。' },
  { role: 'user', content: '那我现在可以问什么？' },
  { role: 'assistant', content: '短问题最合适——一次问清。下方芯片可快速填入；宿主未注入 AI 时会提示，不会假成功。' }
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

function hasChat() {
  return typeof sepzok !== 'undefined' && sepzok.ai && typeof sepzok.ai.chat === 'function';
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
async function refreshChatReadiness() {
  var pill = byId('conn-pill');
  if (!pill) return;
  pill.classList.remove('is-ok', 'is-err');
  if (!hasChat()) {
    showBanner('当前环境无 sepzok.ai.chat。请配对网关并授权 chat_completions；勿在前端硬编码 API Key。');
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
installKeyboardAssist();
var voiceInput = window.PocketVoiceInput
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
if (!hasChat()) {
  showBanner('当前环境无 sepzok.ai.chat。请配对网关并授权 chat_completions；勿在前端硬编码 API Key。');
  pill.textContent = '未连接';
  pill.classList.add('is-err');
} else {
  void refreshChatReadiness();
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
  if (!confirm('清空全部对话？示例种子也会清除。')) return;
  messages = [];
  saveJSON(KEYS.messages, messages);
  saveJSON(KEYS.seeded, true);
  renderMessages(messages);
  toast('已清空', 'ok');
};
byId('btn-send').onclick = async function () {
  var prompt = byId('prompt').value.trim();
  if (!prompt) { toast('请先输入问题', 'error'); return; }
  saveJSON(KEYS.draft, prompt);
  if (!hasChat()) { toast('无 sepzok.ai.chat，未发送', 'error'); return; }
  messages.push({ role: 'user', content: prompt });
  saveJSON(KEYS.messages, messages);
  byId('prompt').value = '';
  saveJSON(KEYS.draft, '');
  renderMessages(messages);
  var pending = document.createElement('div');
  pending.className = 'bubble assistant is-pending';
  pending.textContent = '正在回答…';
  byId('messages').appendChild(pending);
  byId('empty').hidden = true;
  byId('messages').scrollTop = byId('messages').scrollHeight;
  byId('btn-send').disabled = true;
  if (voiceInput) voiceInput.setDisabled(true);
  toast('请求中…', 'busy');
  try {
    var result = await sepzok.ai.chat({ messages: [{ role: 'user', content: prompt }] });
    var data = (result && result.result && result.result.data) || (result && result.data) || result;
    var text = data && data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content;
    pending.remove();
    if (typeof text === 'string' && text.trim()) {
      messages.push({ role: 'assistant', content: text.trim() });
      saveJSON(KEYS.messages, messages);
      renderMessages(messages);
      toast('已收到答复', 'ok');
    } else {
      messages.push({ role: 'assistant', content: '模型返回为空或无法解析。' });
      saveJSON(KEYS.messages, messages);
      renderMessages(messages);
      toast('返回为空', 'error');
    }
  } catch (e) {
    pending.remove();
    var err = e instanceof Error ? e.message : String(e);
    messages.push({ role: 'assistant', content: '出错：' + err });
    saveJSON(KEYS.messages, messages);
    renderMessages(messages);
    toast(err, 'error');
  } finally {
    byId('btn-send').disabled = false;
    if (voiceInput) voiceInput.setDisabled(false);
  }
};
