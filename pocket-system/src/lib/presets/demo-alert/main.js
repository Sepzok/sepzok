/**
 * 全屏唤起 — commercial product: sepzok.alert
 * storage: sepzap-demo-alert-
 */
const PREFIX = 'sepzap-demo-alert-';
const KEYS = { draft: PREFIX + 'draft', log: PREFIX + 'log', seeded: PREFIX + 'seeded' };

const SEED_LOG = [
  { id: 'seed-a1', title: '回来开工', action: '示例 · 立即', at: Date.now() - 7200000, ok: true },
  { id: 'seed-a2', title: '休息结束', action: '示例 · 延后 20 秒', at: Date.now() - 5400000, ok: true }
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

var delayMs = 20000;
function hasAlert() { return typeof sepzok !== 'undefined' && sepzok.alert; }
function formatWhen(ts) {
  try {
    return new Date(ts).toLocaleString('zh-CN', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' });
  } catch (e) { return ''; }
}
function syncChips() {
  document.querySelectorAll('#delay-chips .chip').forEach(function (btn) {
    btn.classList.toggle('is-active', Number(btn.getAttribute('data-ms')) === delayMs);
  });
}
function ensureSeed() {
  if (loadJSON(KEYS.seeded, false)) return loadJSON(KEYS.log, []);
  saveJSON(KEYS.log, SEED_LOG);
  saveJSON(KEYS.seeded, true);
  return SEED_LOG.slice();
}
function renderLog(list) {
  var ul = byId('log');
  var empty = byId('log-empty');
  ul.textContent = '';
  if (!list.length) { ul.hidden = true; empty.hidden = false; return; }
  ul.hidden = false; empty.hidden = true;
  list.slice().reverse().forEach(function (item) {
    var li = document.createElement('li');
    li.className = 'log-item';
    var strong = document.createElement('strong');
    strong.textContent = item.title;
    var span = document.createElement('span');
    span.textContent = (item.action || '') + ' · ' + formatWhen(item.at) + (item.ok === false ? ' · 失败' : '');
    li.appendChild(strong); li.appendChild(span); ul.appendChild(li);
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
async function refreshCaps() {
  var pill = byId('cap-pill');
  if (!hasAlert()) { pill.textContent = '无 alert'; pill.classList.add('is-err'); return; }
  try {
    if (typeof sepzok.alert.capabilities === 'function') {
      var caps = await sepzok.alert.capabilities();
      var ok = !!(caps && (caps.present || caps.schedule || caps.fullscreen));
      pill.textContent = ok ? '能力可用' : '能力受限';
      pill.classList.toggle('is-ok', ok);
      pill.classList.toggle('is-err', !ok);
    } else {
      pill.textContent = 'alert 已注入';
      pill.classList.add('is-ok');
    }
  } catch (e) { pill.textContent = '能力未知'; }
}
installKeyboardAssist();
var log = ensureSeed();
if (!Array.isArray(log)) log = SEED_LOG.slice();
renderLog(log);
var draft = loadJSON(KEYS.draft, { title: '回来开工', body: '全屏唤起：该回到当前任务了', delayMs: 20000 });
byId('title').value = draft.title || '';
byId('body').value = draft.body || '';
delayMs = Number(draft.delayMs) || 20000;
syncChips();
if (!hasAlert()) {
  showBanner('当前环境无 sepzok.alert。勿探测原生桥；预览可点，但不会真正全屏。');
  toast('唤起 API 不可用', 'error');
} else {
  showBanner('');
  toast('全屏能力已就绪', 'ok');
}
refreshCaps();
byId('delay-chips').addEventListener('click', function (e) {
  var btn = e.target.closest('.chip');
  if (!btn) return;
  delayMs = Number(btn.getAttribute('data-ms')) || 20000;
  syncChips();
  saveJSON(KEYS.draft, { title: byId('title').value.trim(), body: byId('body').value.trim(), delayMs: delayMs });
});
function saveDraft() {
  saveJSON(KEYS.draft, { title: byId('title').value.trim(), body: byId('body').value.trim(), delayMs: delayMs });
}
byId('title').addEventListener('change', saveDraft);
byId('body').addEventListener('change', saveDraft);
byId('btn-present').onclick = async function () {
  var title = byId('title').value.trim() || '全屏唤起';
  var body = byId('body').value.trim();
  saveDraft();
  if (!hasAlert()) {
    toast('无 sepzok.alert', 'error');
    pushLog({ id: uid(), title: title, action: '立即 · 未发出', at: Date.now(), ok: false });
    return;
  }
  try {
    toast('正在全屏…', 'busy');
    await sepzok.alert.present({ title: title, body: body });
    pushLog({ id: uid(), title: title, action: '立即全屏', at: Date.now(), ok: true });
    toast('已唤起', 'ok');
  } catch (e) {
    pushLog({ id: uid(), title: title, action: '立即失败', at: Date.now(), ok: false });
    toast(e instanceof Error ? e.message : String(e), 'error');
  }
};
byId('btn-schedule').onclick = async function () {
  var title = byId('title').value.trim() || '全屏唤起';
  var body = byId('body').value.trim();
  saveDraft();
  if (!hasAlert()) {
    toast('无 sepzok.alert', 'error');
    pushLog({ id: uid(), title: title, action: '延后 · 未发出', at: Date.now(), ok: false });
    return;
  }
  try {
    toast('调度中…', 'busy');
    var id = await sepzok.alert.schedule({ in: delayMs, title: title, body: body, tag: PREFIX + 'demo' });
    pushLog({ id: String(id || uid()), title: title, action: '延后 ' + Math.round(delayMs / 1000) + ' 秒', at: Date.now(), ok: true });
    toast('已调度全屏', 'ok');
  } catch (e) {
    pushLog({ id: uid(), title: title, action: '延后失败', at: Date.now(), ok: false });
    toast(e instanceof Error ? e.message : String(e), 'error');
  }
};
byId('btn-cancel').onclick = async function () {
  if (!hasAlert()) { toast('无 sepzok.alert', 'error'); return; }
  try {
    if (typeof sepzok.alert.cancelAll === 'function') await sepzok.alert.cancelAll();
    else if (typeof sepzok.alert.cancel === 'function') await sepzok.alert.cancel();
    pushLog({ id: uid(), title: '取消全部', action: 'cancelAll', at: Date.now(), ok: true });
    toast('已取消', 'ok');
  } catch (e) { toast(e instanceof Error ? e.message : String(e), 'error'); }
};
