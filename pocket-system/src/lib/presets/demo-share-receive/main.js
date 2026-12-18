/**
 * 接收分享 — commercial: sepzok.share consume
 */
var PREFIX = 'sepzap-demo-share-receive-';
var KEYS = { log: PREFIX + 'log', seeded: PREFIX + 'seeded' };
var SEED = [{ id: 'seed-r1', title: '示例分享文本', detail: 'text/plain · 来自示例', at: Date.now() - 3600000, ok: true }];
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

function hasShare() { return typeof sepzok !== 'undefined' && sepzok.share; }
function ensureSeed() {
  if (loadJSON(KEYS.seeded, false)) return loadJSON(KEYS.log, []);
  saveJSON(KEYS.log, SEED);
  saveJSON(KEYS.seeded, true);
  return SEED.slice();
}
function renderLog(list) {
  var ul = byId('log'); var empty = byId('log-empty');
  ul.textContent = '';
  if (!list || !list.length) { ul.hidden = true; empty.hidden = false; return; }
  ul.hidden = false; empty.hidden = true;
  list.slice().reverse().forEach(function (item) {
    var li = document.createElement('li');
    li.className = 'log-item';
    var s = document.createElement('strong'); s.textContent = item.title || '分享';
    var sp = document.createElement('span'); sp.textContent = (item.detail || '') + ' · ' + formatWhen(item.at);
    li.appendChild(s); li.appendChild(sp); ul.appendChild(li);
  });
}
function renderOut(text, hasItem) {
  byId('out').textContent = text;
  byId('slot').classList.toggle('has-item', !!hasItem);
}
installKeyboardAssist();
var log = ensureSeed();
if (!Array.isArray(log)) log = [];
renderLog(log);
var last = log.length ? log[log.length - 1] : null;
if (last && last.payload) renderOut(JSON.stringify(last.payload, null, 2), true);
else if (last) renderOut(last.title + '\n' + (last.detail || ''), true);
var pill = byId('cap-pill');
if (!hasShare()) {
  showBanner('当前环境无 sepzok.share。复制到真机 RunView 后再测接收。');
  pill.textContent = '无 share'; pill.classList.add('is-err');
  toast('分享桥不可用', 'error');
} else {
  pill.textContent = 'share 就绪'; pill.classList.add('is-ok');
  toast('可以读取待处理分享', 'ok');
}
byId('btn-consume').onclick = async function () {
  if (!hasShare()) { toast('无 sepzok.share', 'error'); return; }
  try {
    toast('读取中…', 'busy');
    var pending = typeof sepzok.share.consume === 'function'
      ? await sepzok.share.consume()
      : await sepzok.share.getPending();
    if (!pending) {
      toast('没有待处理分享', 'error');
      renderOut('空', false);
      return;
    }
    var entry = { id: uid(), title: '已接收', detail: (pending.mimeType || pending.type || 'share'), at: Date.now(), ok: true, payload: pending };
    log = loadJSON(KEYS.log, []); if (!Array.isArray(log)) log = [];
    log.push(entry); if (log.length > 20) log = log.slice(-20);
    saveJSON(KEYS.log, log);
    renderLog(log);
    renderOut(JSON.stringify(pending, null, 2), true);
    toast('已接收并保存', 'ok');
  } catch (e) { toast(e instanceof Error ? e.message : String(e), 'error'); }
};
byId('btn-clear').onclick = function () {
  localStorage.removeItem(KEYS.log);
  log = [];
  renderLog(log);
  renderOut('已清空', false);
  toast('已清空本地记录', 'ok');
};
