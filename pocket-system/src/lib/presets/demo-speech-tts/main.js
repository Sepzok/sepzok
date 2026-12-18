/**
 * 语音输出 — sepzok.speech.speak
 * storage: sepzap-demo-speech-tts-
 */
var PREFIX = 'sepzap-demo-speech-tts-';
var KEYS = { draft: PREFIX + 'draft', log: PREFIX + 'log' };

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
    toast('本地保存失败', 'error');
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
      return;
    }
    root.style.setProperty('--vvh', vv.height + 'px');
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
    if (!t.matches('textarea')) return;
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
  if (msg) toastTimer = setTimeout(function () { el.hidden = true; }, 2800);
}
function showBanner(msg) {
  var el = byId('api-banner');
  if (!el) return;
  el.hidden = !msg;
  el.textContent = msg || '';
}
function hasSpeak() {
  return typeof sepzok !== 'undefined' && sepzok.speech && typeof sepzok.speech.speak === 'function';
}
function hasProviderBridge() {
  return typeof sepzok !== 'undefined' && sepzok.speech &&
    typeof sepzok.speech.getProviders === 'function';
}
function formatSpeakError(err) {
  if (typeof formatSpeechSurfaceError === 'function') {
    return formatSpeechSurfaceError(err, 'tts');
  }
  return err && err.message ? err.message : '合成失败';
}
function selectedTtsProvider(view) {
  if (!view || !Array.isArray(view.options)) return null;
  for (var i = 0; i < view.options.length; i += 1) {
    if (view.options[i].id === view.selectedId) return view.options[i];
  }
  return null;
}
async function refreshSpeakReadiness() {
  var pill = byId('cap-pill');
  if (!pill) return;
  pill.classList.remove('is-ok', 'is-err');
  if (!hasSpeak()) {
    showBanner('当前无语音合成桥。请登录线上服务、配对网关并授权 sepzok-speech；勿硬编码 Key。');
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
    var view = await sepzok.speech.getProviders('tts');
    var selected = selectedTtsProvider(view);
    if (selected && !selected.ready) {
      pill.textContent = '未就绪';
      pill.classList.add('is-err');
      showBanner(
        selected.hint ||
          '当前合成供应商未就绪。请到设置 → 语音下载朗读模型，或切换为豆包云合成。',
      );
      return;
    }
    showBanner('');
    pill.textContent = '已连接';
    pill.classList.add('is-ok');
  } catch (err) {
    showBanner('');
    pill.textContent = '已连接';
    pill.classList.add('is-ok');
  }
}
function renderLog(list) {
  var ul = byId('log');
  var empty = byId('log-empty');
  ul.textContent = '';
  if (!list.length) { empty.hidden = false; return; }
  empty.hidden = true;
  list.slice(0, 8).forEach(function (row) {
    var li = document.createElement('li');
    li.className = 'log-item';
    var strong = document.createElement('strong');
    strong.textContent = row.text;
    var span = document.createElement('span');
    span.textContent = row.at;
    li.appendChild(strong);
    li.appendChild(span);
    ul.appendChild(li);
  });
}
function pushLog(text) {
  var list = loadJSON(KEYS.log, []);
  if (!Array.isArray(list)) list = [];
  list.unshift({ text: text, at: new Date().toLocaleString('zh-CN') });
  saveJSON(KEYS.log, list.slice(0, 20));
  renderLog(list.slice(0, 8));
}

installKeyboardAssist();
var player = new Audio();
var speaking = false;
var textEl = byId('text');
var speakBtn = byId('btn-speak');
var stopBtn = byId('btn-stop');
var statusEl = byId('status');

textEl.value = loadJSON(KEYS.draft, textEl.value) || textEl.value;
void refreshSpeakReadiness();
renderLog(loadJSON(KEYS.log, []));
if (typeof installSpeechProviderSwitcher === 'function') {
  installSpeechProviderSwitcher('tts', toast);
  if (typeof sepzok !== 'undefined' && sepzok.speech &&
    typeof sepzok.speech.onProvidersChange === 'function') {
    sepzok.speech.onProvidersChange(function () {
      void refreshSpeakReadiness();
    });
  }
}
if (typeof installSpeechSpeakerSwitcher === 'function') {
  installSpeechSpeakerSwitcher(toast);
}

textEl.addEventListener('input', function () {
  saveJSON(KEYS.draft, textEl.value);
});

function stopPlayback() {
  try { player.pause(); } catch (e) { /* ignore */ }
  player.removeAttribute('src');
  speaking = false;
  speakBtn.disabled = false;
}

stopBtn.addEventListener('click', function () {
  stopPlayback();
  statusEl.textContent = '已停止。';
  toast('已停止', 'ok');
});

speakBtn.addEventListener('click', async function () {
  var text = textEl.value.trim();
  if (!text) { toast('请先输入要朗读的文字', 'error'); return; }
  saveJSON(KEYS.draft, text);
  if (!hasSpeak()) { toast('无 sepzok.speech.speak', 'error'); return; }
  if (hasProviderBridge()) {
    try {
      var view = await sepzok.speech.getProviders('tts');
      var selected = selectedTtsProvider(view);
      if (selected && !selected.ready) {
        var blocked = selected.hint ||
          '当前合成供应商未就绪。请到设置 → 语音下载朗读模型，或切换为豆包云合成。';
        statusEl.textContent = '合成失败。';
        toast(blocked, 'error');
        return;
      }
    } catch (err) {
      /* proceed — invoke will surface a mapped error */
    }
  }
  stopPlayback();
  speaking = true;
  speakBtn.disabled = true;
  statusEl.textContent = '正在合成…';
  toast('正在合成', 'busy');
  try {
    var result = await sepzok.speech.speak({ text: text });
    var url = result && result.dataUrl;
    if (!url) throw new Error('语音合成未返回音频');
    player.src = url;
    await player.play();
    statusEl.textContent = '正在播放。';
    pushLog(text.length > 40 ? text.slice(0, 40) + '…' : text);
    toast('开始播放', 'ok');
    player.onended = function () {
      speaking = false;
      speakBtn.disabled = false;
      statusEl.textContent = '播放结束。';
    };
  } catch (err) {
    speaking = false;
    speakBtn.disabled = false;
    statusEl.textContent = '合成失败。';
    toast(formatSpeakError(err), 'error');
    void refreshSpeakReadiness();
  }
});
