/**
 * 随造听写 — sepzok.ime 系统键盘 + sepzok.speech 按住说话
 */

function byId(id) {
  return document.getElementById(id);
}

function toast(msg, kind) {
  var el = byId('toast');
  if (!el) return;
  el.hidden = !msg;
  el.textContent = msg || '';
  el.classList.toggle('is-err', kind === 'error');
  el.classList.toggle('is-ok', kind === 'ok');
}

function hasIme() {
  return typeof sepzok !== 'undefined' && sepzok.ime && typeof sepzok.ime.status === 'function';
}

function hasSpeech() {
  return typeof sepzok !== 'undefined' && sepzok.speech &&
    typeof sepzok.speech.record === 'function' &&
    typeof sepzok.speech.recognize === 'function';
}

function setBanner(msg) {
  var el = byId('banner');
  if (!el) return;
  el.hidden = !msg;
  el.textContent = msg || '';
}

function setStatus(text) {
  var el = byId('status');
  if (el) el.textContent = text;
}

function setHint(text) {
  var el = byId('kb-hint');
  if (el) el.textContent = text;
}

function applySurface(surface) {
  var root = byId('app');
  var isKb = surface === 'keyboard';
  if (root) root.setAttribute('data-surface', isKb ? 'keyboard' : 'setup');
  var setup = byId('setup-card');
  var kb = byId('kb-card');
  var mast = byId('setup-mast');
  if (setup) setup.hidden = isKb;
  if (kb) kb.hidden = !isKb;
  if (mast) mast.hidden = isKb;
}

function onKeyboardSurface(snap) {
  return (typeof window !== 'undefined' && window.__sepzokImeSurface === 'keyboard') ||
    (snap && snap.surface === 'keyboard');
}

async function refresh() {
  if (onKeyboardSurface()) {
    applySurface('keyboard');
    setBanner('');
    var field = { secret: false };
    try {
      if (hasIme()) field = await sepzok.ime.field();
    } catch (e) {}
    if (field.secret) {
      setHint('密码框不开放给轻应用');
      setStatus('密码框');
      return;
    }
    setHint(hasSpeech() ? '按住说话，字会进当前输入框' : '请先下载本机语音识别');
    setStatus('按住说话');
    return;
  }
  if (!hasIme()) {
    applySurface('setup');
    setBanner('请到安装版应用里打开「随造听写」。');
    setStatus('打开失败');
    return;
  }
  var snap = await sepzok.ime.status();
  if (onKeyboardSurface(snap)) {
    applySurface('keyboard');
    setBanner('');
    if (snap.secret) {
      setHint('密码框不开放给轻应用');
      setStatus('密码框');
      return;
    }
    setHint(hasSpeech() ? '按住说话，字会进当前输入框' : '请先下载本机语音识别');
    setStatus(snap.current ? '按住说话' : '先选为当前输入法');
    return;
  }
  if (!snap.available) {
    applySurface('setup');
    setBanner('请到安装版应用里打开「随造听写」。');
    setStatus('打开失败');
    return;
  }
  applySurface('setup');
  setBanner('');
  if (!snap.enabled) setStatus('还没在系统里打开');
  else if (!snap.current) setStatus('已打开，还没选为当前输入法');
  else if (snap.hasKeyboard) setStatus('当前正在使用');
  else if ((snap.keyboardApps || []).length) setStatus('已加入，到设置 → 键盘可切换');
  else setStatus('点下方用作系统键盘');
}

var rec = null;
var busy = false;

function setHoldLabel(text, on) {
  var btn = byId('btn-hold');
  if (!btn) return;
  btn.textContent = text;
  btn.classList.toggle('is-on', !!on);
}

async function finishRec() {
  if (!rec || busy) return;
  var session = rec;
  rec = null;
  busy = true;
  setHoldLabel('识别中…', true);
  try {
    var field = await sepzok.ime.field();
    if (field.secret) {
      setHint('密码框不开放给轻应用');
      return;
    }
    var wav = await session.stop();
    if (!wav || !wav.audioBase64) {
      toast('录音太短，请按住多说一会儿', 'error');
      return;
    }
    var result = await sepzok.speech.recognize({
      audioBase64: wav.audioBase64,
      format: wav.format || 'wav',
      sampleRate: wav.sampleRate || 16000,
    });
    var text = result && result.text ? String(result.text).trim() : '';
    if (!text) {
      toast('听写未识别，请再试一次', 'error');
      return;
    }
    await sepzok.ime.commit({ text: text });
    setHint(text);
    toast('已写入', 'ok');
  } catch (err) {
    toast(err && err.message ? err.message : '识别失败', 'error');
  } finally {
    busy = false;
    setHoldLabel('按住说话', false);
  }
}

byId('btn-enable').addEventListener('click', async function () {
  if (!hasIme()) {
    toast('无 sepzok.ime', 'error');
    return;
  }
  try {
    await sepzok.ime.claim();
    await sepzok.ime.setHeight({ px: 280 });
    toast('已加入键盘列表', 'ok');
    await refresh();
  } catch (err) {
    toast(err && err.message ? err.message : '无法选用', 'error');
  }
});

byId('btn-picker').addEventListener('click', async function () {
  if (!hasIme()) return;
  try {
    await sepzok.ime.showPicker();
  } catch (err) {
    toast(err && err.message ? err.message : '切换打开失败', 'error');
  }
});

byId('btn-switch').addEventListener('click', async function () {
  if (!hasIme()) return;
  try {
    await sepzok.ime.showPicker();
  } catch (err) {
    toast(err && err.message ? err.message : '切换打开失败', 'error');
  }
});

var hold = byId('btn-hold');
var pendingAfterStart = 'none';
var sessionGen = 0;

hold.addEventListener('pointerdown', function (e) {
  e.preventDefault();
  hold.setPointerCapture(e.pointerId);
  if (!hasSpeech()) {
    toast('当前无语音识别', 'error');
    return;
  }
  sessionGen += 1;
  var gen = sessionGen;
  pendingAfterStart = 'none';
  setHoldLabel('正在听…', true);
  void sepzok.speech.record().then(function (session) {
    if (sessionGen !== gen || pendingAfterStart === 'cancel') {
      if (session && session.cancel) void session.cancel();
      setHoldLabel('按住说话', false);
      return;
    }
    rec = session;
    setHoldLabel('松开结束', true);
    if (pendingAfterStart === 'stop') void finishRec();
  }).catch(function (err) {
    rec = null;
    setHoldLabel('按住说话', false);
    toast(err && err.message ? err.message : '无法打开麦克风', 'error');
  });
});
hold.addEventListener('pointerup', function () {
  if (!rec) {
    pendingAfterStart = 'stop';
    return;
  }
  void finishRec();
});
hold.addEventListener('pointercancel', function () {
  pendingAfterStart = 'cancel';
  sessionGen += 1;
  if (rec && rec.cancel) void rec.cancel();
  rec = null;
  setHoldLabel('按住说话', false);
});

void refresh();
