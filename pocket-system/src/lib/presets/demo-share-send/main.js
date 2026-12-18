/**
 * 发出分享 — commercial: sepzok.share.send
 */
var PREFIX = 'sepzap-demo-share-send-';
var KEYS = { draft: PREFIX + 'draft', log: PREFIX + 'log', seeded: PREFIX + 'seeded' };
var SEED_TEXT = '来自随造的分享：今天把模板打磨到可商用。';
var SEED_LOG = [{ id: 'seed-s1', title: '示例发出', detail: 'text/plain · 未真正调用', at: Date.now() - 5400000, ok: true }];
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
  if (msg) toastTimer = setTimeout(function () { el.hidden = true; }, 2800);
}
function showBanner(msg) {
  var el = byId('api-banner');
  if (!el) return;
  el.hidden = !msg;
  el.textContent = msg || '';
}
function formatWhen(ts) {
  try {
    return new Date(ts).toLocaleString('zh-CN', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' });
  } catch (e) { return ''; }
}
function uid() {
  return (crypto.randomUUID ? crypto.randomUUID() : ('id-' + Date.now() + '-' + Math.random().toString(16).slice(2)));
}

function hasShare() {
  return typeof sepzok !== 'undefined' && sepzok.share && typeof sepzok.share.send === 'function';
}
function ensureSeed() {
  if (!loadJSON(KEYS.seeded, false)) {
    if (!loadJSON(KEYS.draft, null)) saveJSON(KEYS.draft, SEED_TEXT);
    if (!loadJSON(KEYS.log, null)) saveJSON(KEYS.log, SEED_LOG);
    saveJSON(KEYS.seeded, true);
  }
}
function renderLog(list) {
  var ul = byId('log'); var empty = byId('log-empty');
  ul.textContent = '';
  if (!list || !list.length) { ul.hidden = true; empty.hidden = false; return; }
  ul.hidden = false; empty.hidden = true;
  list.slice().reverse().forEach(function (item) {
    var li = document.createElement('li'); li.className = 'log-item';
    var s = document.createElement('strong'); s.textContent = item.title;
    var sp = document.createElement('span'); sp.textContent = (item.detail || '') + ' · ' + formatWhen(item.at) + (item.ok === false ? ' · 失败' : '');
    li.appendChild(s); li.appendChild(sp); ul.appendChild(li);
  });
}
installKeyboardAssist();
ensureSeed();
byId('text').value = loadJSON(KEYS.draft, SEED_TEXT) || SEED_TEXT;
var log = loadJSON(KEYS.log, []);
if (!Array.isArray(log)) log = [];
renderLog(log);
var pill = byId('cap-pill');
if (!hasShare()) {
  showBanner('当前环境无 sepzok.share.send。预览可编辑，真机 RunView / APK 才会真正分享。');
  pill.textContent = '无 share'; pill.classList.add('is-err');
  toast('分享桥不可用', 'error');
} else {
  pill.textContent = 'send 就绪'; pill.classList.add('is-ok');
  toast('可以发出分享', 'ok');
}
byId('btn-sample').onclick = function () {
  byId('text').value = SEED_TEXT + '\n时间：' + new Date().toLocaleString('zh-CN');
  saveJSON(KEYS.draft, byId('text').value);
  toast('已填入示例', 'ok');
};
byId('btn-send').onclick = async function () {
  var text = byId('text').value;
  saveJSON(KEYS.draft, text);
  if (!hasShare()) {
    toast('无 sepzok.share.send', 'error');
    log.push({ id: uid(), title: '未发出', detail: '无桥 · ' + text.length + ' 字', at: Date.now(), ok: false });
    saveJSON(KEYS.log, log.slice(-20)); renderLog(log);
    return;
  }
  try {
    toast('打开分享出口…', 'busy');
    await sepzok.share.send({ mimeType: 'text/plain', text: text });
    byId('out').textContent = '已调用 share.send\n长度 ' + text.length + ' 字';
    log.push({ id: uid(), title: '已分享', detail: 'text/plain · ' + text.length + ' 字', at: Date.now(), ok: true });
    saveJSON(KEYS.log, log.slice(-20)); renderLog(log);
    toast('已调用分享', 'ok');
  } catch (e) {
    byId('out').textContent = String(e);
    toast(e instanceof Error ? e.message : String(e), 'error');
  }
};
