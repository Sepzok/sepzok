/**
 * 语音输入（原 WebView 对照已改宿主采集）— sepzok.speech.record + recognize（宿主采集）
 * storage: sepzap-demo-speech-asr-webaudio-
 */
var PREFIX = 'sepzap-demo-speech-asr-webaudio-';
var KEYS = { log: PREFIX + 'log' };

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
  if (window.visualViewport) window.visualViewport.addEventListener('resize', apply);
  window.addEventListener('resize', apply);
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
function hasRecord() {
  return typeof sepzok !== 'undefined' && sepzok.speech && typeof sepzok.speech.record === 'function';
}
function hasRecognize() {
  return typeof sepzok !== 'undefined' && sepzok.speech && typeof sepzok.speech.recognize === 'function';
}
function hasRecordedAudio(wav) {
  return !!(wav && typeof wav.audioBase64 === 'string' && wav.audioBase64.trim());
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
var pill = byId('cap-pill');
var holdBtn = byId('btn-hold');
var settingsBtn = byId('btn-settings');
var rec = null;
var preparing = false;
var busy = false;
var sessionGen = 0;
var pendingAfterStart = 'none';
var liveText = '';
var liveTimer = 0;
var liveBusy = false;
var liveLastPcm = 0;
var LIVE_MIN_PCM = 12800;
var LIVE_GROW_PCM = 5760;
var stageTitle = byId('stage-title');

if (!hasRecognize() || !hasRecord()) {
  showBanner('当前无语音采集/识别桥。请登录线上服务、配对网关并授权 sepzok-speech；勿硬编码 Key。');
  pill.textContent = '未连接';
  pill.classList.add('is-err');
} else {
  showBanner('');
  pill.textContent = '已连接';
  pill.classList.add('is-ok');
}
renderLog(loadJSON(KEYS.log, []));
if (typeof installSpeechProviderSwitcher === 'function') {
  installSpeechProviderSwitcher('asr', toast);
}

function stopLivePump() {
  if (liveTimer) clearInterval(liveTimer);
  liveTimer = 0;
  liveBusy = false;
  liveLastPcm = 0;
}

function startLivePump(session) {
  stopLivePump();
  liveText = '';
  if (!session || typeof session.snapshot !== 'function' || !hasRecognize()) return;
  function tick() {
    if (liveBusy || !rec) return;
    liveBusy = true;
    Promise.resolve(session.snapshot()).then(function (wav) {
      if (!rec || !wav || !wav.audioBase64) return;
      var pcm = typeof wav.pcmBytes === 'number' ? wav.pcmBytes : 0;
      if (pcm && pcm < LIVE_MIN_PCM) return;
      if (pcm && liveLastPcm && pcm - liveLastPcm < LIVE_GROW_PCM) return;
      return sepzok.speech.recognize({
        audioBase64: wav.audioBase64,
        format: wav.format || 'wav',
        sampleRate: wav.sampleRate || 16000,
      }).then(function (result) {
        if (!rec) return;
        if (pcm) liveLastPcm = pcm;
        var text = (result && result.text ? String(result.text) : '').trim();
        if (text) {
          liveText = text;
          byId('transcript').textContent = text;
          setHoldLabel();
        }
      });
    }).catch(function () {
      /* live preview must not surface mid-utterance errors */
    }).then(function () {
      liveBusy = false;
    });
  }
  liveTimer = setInterval(tick, 650);
  tick();
}

function setHoldLabel() {
  var live = String(liveText || '').trim();
  if (busy) holdBtn.textContent = live || '识别中…';
  else if (rec) holdBtn.textContent = live || '松开结束';
  else holdBtn.textContent = '按住说话';
  holdBtn.classList.toggle('is-on', !!rec);
  holdBtn.classList.toggle('has-live', !!live && (!!rec || busy));
  holdBtn.classList.remove('is-preparing');
  if (stageTitle) stageTitle.textContent = '按住说话';
}

async function beginRec(gen) {
  if (busy) return;
  settingsBtn.hidden = true;
  try {
    if (!hasRecord()) throw new Error('无 sepzok.speech.record');
    var session = await sepzok.speech.record();
    var pending = pendingAfterStart;
    if (sessionGen !== gen || pending === 'cancel') {
      if (session && session.cancel) void session.cancel();
      preparing = false;
      setHoldLabel();
      return;
    }
    rec = session;
    preparing = false;
    startLivePump(session);
    setHoldLabel();
    if (pending === 'stop') void finishRec();
  } catch (err) {
    if (sessionGen !== gen) return;
    rec = null;
    preparing = false;
    var msg = err && err.message ? err.message : '无法打开麦克风';
    if (/麦克风|允许|占用/.test(msg) && typeof window.openHostAppSettings === 'function') {
      settingsBtn.hidden = false;
    }
    toast(msg, 'error');
    setHoldLabel();
  }
}

async function finishRec() {
  if (!rec || busy) return;
  var session = rec;
  rec = null;
  stopLivePump();
  busy = true;
  setHoldLabel();
  holdBtn.disabled = true;
  try {
    var wav = await session.stop();
    if (!hasRecordedAudio(wav)) {
      toast('录音太短，请按住多说一会儿', 'error');
      return;
    }
    if (!hasRecognize()) throw new Error('无 sepzok.speech.recognize');
    var result = await sepzok.speech.recognize({
      audioBase64: wav.audioBase64,
      format: wav.format || 'wav',
      sampleRate: wav.sampleRate || 16000,
    });
    var text = (result && result.text ? String(result.text) : '').trim();
    if (!text) {
      toast('听写未识别，请再说一次', 'error');
      return;
    }
    byId('transcript').textContent = text;
    pushLog(text);
    toast('已识别', 'ok');
  } catch (err) {
    toast(err && err.message ? err.message : '识别失败', 'error');
  } finally {
    busy = false;
    liveText = '';
    holdBtn.disabled = false;
    setHoldLabel();
  }
}

holdBtn.addEventListener('pointerdown', function (e) {
  e.preventDefault();
  holdBtn.setPointerCapture(e.pointerId);
  sessionGen += 1;
  pendingAfterStart = 'none';
  preparing = true;
  setHoldLabel();
  void beginRec(sessionGen);
});
holdBtn.addEventListener('pointerup', function () {
  if (!rec) {
    pendingAfterStart = 'stop';
    return;
  }
  void finishRec();
});
holdBtn.addEventListener('pointercancel', function () {
  pendingAfterStart = 'cancel';
  sessionGen += 1;
  if (rec && rec.cancel) void rec.cancel();
  rec = null;
  preparing = false;
  stopLivePump();
  liveText = '';
  setHoldLabel();
});
settingsBtn.addEventListener('click', function () {
  if (typeof window.openHostAppSettings === 'function') window.openHostAppSettings();
});
