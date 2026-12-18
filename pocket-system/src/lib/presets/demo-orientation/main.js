/** 首选方向 — commercial */
var PREFIX = 'sepzap-demo-orientation-';
var KEYS = { log: PREFIX + 'log', seeded: PREFIX + 'seeded' };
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
function renderLog(list) {
  var ul = byId('log'); var empty = byId('log-empty');
  if (!ul) return;
  ul.textContent = '';
  if (!list || !list.length) {
    ul.hidden = true;
    if (empty) empty.hidden = false;
    return;
  }
  ul.hidden = false;
  if (empty) empty.hidden = true;
  list.slice().reverse().forEach(function (item) {
    var li = document.createElement('li');
    li.className = 'log-item';
    var s = document.createElement('strong');
    s.textContent = item.title || '记录';
    var sp = document.createElement('span');
    sp.textContent = (item.detail || '') + ' · ' + formatWhen(item.at) + (item.ok === false ? ' · 失败' : '');
    li.appendChild(s); li.appendChild(sp); ul.appendChild(li);
  });
}
function pushLog(entry) {
  var list = loadJSON(KEYS.log, []);
  if (!Array.isArray(list)) list = [];
  list.push(entry);
  if (list.length > 20) list = list.slice(-20);
  saveJSON(KEYS.log, list);
  renderLog(list);
}

function measure(silent) {
  var w = Math.max(window.innerWidth, window.innerHeight);
  var h = Math.min(window.innerWidth, window.innerHeight);
  var text = '逻辑舞台 ' + w + ' × ' + h + '\ninner ' + window.innerWidth + '×' + window.innerHeight;
  byId('out').textContent = text;
  var landscape = window.innerWidth >= window.innerHeight;
  byId('cap-pill').textContent = landscape ? '视口偏横' : '视口偏竖';
  byId('cap-pill').classList.toggle('is-ok', landscape);
  byId('cap-pill').classList.toggle('is-err', !landscape);
  if (!silent) {
    pushLog({ id: uid(), title: landscape ? '横屏视口' : '竖屏视口', detail: w + '×' + h, at: Date.now(), ok: landscape });
    toast(landscape ? '当前视口偏横' : '当前视口偏竖（宿主将强制横屏）', landscape ? 'ok' : 'busy');
  }
}
installKeyboardAssist();
if (!loadJSON(KEYS.seeded, false)) {
  saveJSON(KEYS.log, [{ id: 'seed-or1', title: '示例测量', detail: 'landscape preferred', at: Date.now() - 2400000, ok: true }]);
  saveJSON(KEYS.seeded, true);
}
renderLog(loadJSON(KEYS.log, []));
showBanner('真机上宿主会按包声明强制横屏；此处仅测量当前视口。');
measure(true);
toast('舞台已就绪', 'ok');
byId('btn-measure').onclick = function () { measure(false); };
window.addEventListener('resize', function () { measure(true); });
