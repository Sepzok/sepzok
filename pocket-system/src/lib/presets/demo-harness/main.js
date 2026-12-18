/** Harness 归档 — commercial */
var PREFIX = 'sepzap-demo-harness-';
var KEYS = { draft: PREFIX + 'draft', log: PREFIX + 'log', seeded: PREFIX + 'seeded' };
var SEED = '今天完成了模板演示，希望下次打开仍记得我的偏好。';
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

function hasHarness() {
  return typeof sepzok !== 'undefined' && sepzok.harness && typeof sepzok.harness.archiveSession === 'function';
}
installKeyboardAssist();
if (!loadJSON(KEYS.seeded, false)) {
  saveJSON(KEYS.draft, SEED);
  saveJSON(KEYS.log, [{ id: 'seed-h1', title: '示例归档', detail: '等待真实调用', at: Date.now() - 4800000, ok: true }]);
  saveJSON(KEYS.seeded, true);
}
byId('msg').value = loadJSON(KEYS.draft, SEED) || SEED;
renderLog(loadJSON(KEYS.log, []));
var pill = byId('cap-pill');
if (!hasHarness()) {
  showBanner('当前环境无 sepzok.harness.archiveSession。');
  pill.textContent = '无 harness'; pill.classList.add('is-err');
  toast('归档桥不可用', 'error');
} else {
  pill.textContent = 'harness 就绪'; pill.classList.add('is-ok');
  toast('可以归档会话', 'ok');
}
byId('btn-clear').onclick = function () {
  byId('msg').value = '';
  toast('已清空输入', 'ok');
};
byId('btn-archive').onclick = async function () {
  var text = byId('msg').value.trim();
  saveJSON(KEYS.draft, text);
  if (!hasHarness()) {
    toast('无 harness API，未归档', 'error');
    pushLog({ id: uid(), title: '未归档', detail: '无桥', at: Date.now(), ok: false });
    return;
  }
  try {
    toast('归档中…', 'busy');
    var messages = [{ role: 'user', content: text || '（空）' }];
    var r = await sepzok.harness.archiveSession({ messages: messages, title: 'demo-harness' });
    byId('out').textContent = JSON.stringify(r, null, 2);
    pushLog({ id: uid(), title: '已请求归档', detail: (text || '空').slice(0, 40), at: Date.now(), ok: true });
    toast('已请求归档', 'ok');
  } catch (e) {
    pushLog({ id: uid(), title: '归档失败', detail: String(e).slice(0, 60), at: Date.now(), ok: false });
    toast(e instanceof Error ? e.message : String(e), 'error');
  }
};
