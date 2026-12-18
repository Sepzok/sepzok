/** 能力调用 — commercial: sepzok.capability */
var PREFIX = 'sepzap-demo-capability-';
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

function hasCap() { return typeof sepzok !== 'undefined' && sepzok.capability; }
function setConn(ok, text) {
  byId('conn-dot').classList.toggle('on', !!ok);
  byId('conn-dot').classList.toggle('off', !ok);
  byId('conn-text').textContent = text;
}
installKeyboardAssist();
if (!loadJSON(KEYS.seeded, false)) {
  saveJSON(KEYS.log, [{ id: 'seed-c1', title: '示例 · 列出能力', detail: '等待真实调用', at: Date.now() - 7200000, ok: true }]);
  saveJSON(KEYS.seeded, true);
}
renderLog(loadJSON(KEYS.log, []));
var pill = byId('cap-pill');
if (!hasCap()) {
  showBanner('当前环境无 sepzok.capability。配对网关并授权后再试。');
  pill.textContent = '无 capability'; pill.classList.add('is-err');
  setConn(false, '未注入');
  toast('能力桥不可用', 'error');
} else {
  pill.textContent = 'capability 就绪'; pill.classList.add('is-ok');
  setConn(true, '已注入（仍须授权具体连接）');
  toast('可以列出能力', 'ok');
}
byId('btn-list').onclick = async function () {
  if (!hasCap()) { toast('无 capability API', 'error'); return; }
  try {
    toast('列出中…', 'busy');
    var caps = await sepzok.capability.listCapabilities();
    byId('out').textContent = JSON.stringify(caps, null, 2);
    var n = Array.isArray(caps) ? caps.length : 0;
    setConn(n > 0, n ? ('可用连接 ' + n + ' 项') : '无已授权连接');
    pushLog({ id: uid(), title: '列出能力', detail: n + ' 项', at: Date.now(), ok: n > 0 });
    toast(n ? ('已列出 ' + n + ' 项') : '无已授权连接', n ? 'ok' : 'error');
  } catch (e) { toast(e instanceof Error ? e.message : String(e), 'error'); }
};
byId('btn-ping').onclick = async function () {
  if (!hasCap()) { toast('无 capability API', 'error'); return; }
  try {
    toast('invoke…', 'busy');
    var r = await sepzok.capability.invoke('sepzok-llm', 'chat_completions', {
      body: { messages: [{ role: 'user', content: 'ping' }] },
    });
    byId('out').textContent = JSON.stringify(r, null, 2);
    pushLog({ id: uid(), title: 'invoke chat_completions', detail: 'sepzok-llm', at: Date.now(), ok: true });
    toast('invoke 返回', 'ok');
  } catch (e) {
    byId('out').textContent = String(e);
    pushLog({ id: uid(), title: 'invoke 失败', detail: String(e).slice(0, 80), at: Date.now(), ok: false });
    toast(e instanceof Error ? e.message : String(e), 'error');
  }
};
