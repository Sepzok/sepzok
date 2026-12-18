/** 场景端口 — commercial: sepzok.ports */
var PREFIX = 'sepzap-demo-ports-';
var KEYS = { draft: PREFIX + 'draft', log: PREFIX + 'log', seeded: PREFIX + 'seeded' };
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

function hasPorts() { return typeof sepzok !== 'undefined' && sepzok.ports; }
installKeyboardAssist();
if (!loadJSON(KEYS.seeded, false)) {
  saveJSON(KEYS.draft, { title: '示例资料', text: '端口发出演示：把剪报交给下一个场景。' });
  saveJSON(KEYS.log, [{ id: 'seed-p1', title: '示例 emit', detail: 'material.ready', at: Date.now() - 4200000, ok: true }]);
  saveJSON(KEYS.seeded, true);
}
var draft = loadJSON(KEYS.draft, null);
if (draft && typeof draft === 'object') {
  if (draft.title) byId('title').value = draft.title;
  if (draft.text) byId('text').value = draft.text;
}
renderLog(loadJSON(KEYS.log, []));
var pill = byId('cap-pill');
if (!hasPorts()) {
  showBanner('当前环境无 sepzok.ports（须宿主注入且包声明 ports）。');
  pill.textContent = '无 ports'; pill.classList.add('is-err');
  toast('端口桥不可用', 'error');
} else {
  pill.textContent = 'ports 就绪'; pill.classList.add('is-ok');
  toast('可以 emit', 'ok');
}
byId('btn-emit').onclick = async function () {
  if (!hasPorts()) { toast('无 sepzok.ports', 'error'); return; }
  try {
    toast('emit…', 'busy');
    var payload = {
      type: 'data',
      mimeType: 'application/vnd.pocket.material+json',
      json: {
        title: byId('title').value.trim() || '未命名',
        text: byId('text').value,
        capturedAt: new Date().toISOString(),
      },
    };
    var r = await sepzok.ports.emit('material.ready', payload);
    byId('out').textContent = JSON.stringify(r, null, 2);
    saveJSON(KEYS.draft, payload.json);
    pushLog({ id: uid(), title: '已 emit', detail: payload.json.title, at: Date.now(), ok: true });
    toast('已 emit', 'ok');
  } catch (e) {
    pushLog({ id: uid(), title: 'emit 失败', detail: String(e).slice(0, 60), at: Date.now(), ok: false });
    toast(e instanceof Error ? e.message : String(e), 'error');
  }
};
byId('btn-pending').onclick = async function () {
  if (!hasPorts() || typeof sepzok.ports.getPending !== 'function') {
    toast('无 getPending', 'error'); return;
  }
  try {
    var p = await sepzok.ports.getPending();
    byId('out').textContent = JSON.stringify(p, null, 2);
    pushLog({ id: uid(), title: p ? '有 pending' : '无 pending', detail: 'getPending', at: Date.now(), ok: !!p });
    toast(p ? '有 pending' : '无 pending', p ? 'ok' : 'error');
  } catch (e) { toast(e instanceof Error ? e.message : String(e), 'error'); }
};
