/**
 * 到点提醒 — commercial product: sepzok.remind
 * storage: sepzap-demo-remind-
 */
const PREFIX = 'sepzap-demo-remind-';
const KEYS = { draft: PREFIX + 'draft', log: PREFIX + 'log', seeded: PREFIX + 'seeded' };

const SEED_LOG = [
  { id: 'seed-1', title: '喝水提醒', body: '起来接一杯水', at: Date.now() - 3600000, delayMs: 30000, status: '示例' },
  { id: 'seed-2', title: '站起来走走', body: '坐太久了', at: Date.now() - 1800000, delayMs: 60000, status: '示例' }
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

var delayMs = 30000;
var remindMode = 'brief';
function hasRemind() { return typeof sepzok !== 'undefined' && sepzok.remind; }
function modeLabel(mode) {
  return mode === 'persist' ? '常驻' : '短暂';
}
function formatWhen(ts) {
  try {
    return new Date(ts).toLocaleString('zh-CN', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' });
  } catch (e) { return ''; }
}
function syncModeChips() {
  document.querySelectorAll('#mode-chips .chip').forEach(function (btn) {
    btn.classList.toggle('is-active', btn.getAttribute('data-mode') === remindMode);
  });
}
function syncChips() {
  document.querySelectorAll('#delay-chips .chip').forEach(function (btn) {
    btn.classList.toggle('is-active', Number(btn.getAttribute('data-ms')) === delayMs);
  });
  var face = byId('delay-face');
  if (!face) return;
  face.classList.remove('is-pulse');
  void face.offsetWidth;
  face.classList.add('is-pulse');
  if (delayMs < 60000) face.textContent = Math.round(delayMs / 1000) + 's';
  else face.textContent = Math.round(delayMs / 60000) + 'm';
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
    span.textContent = (item.status || '已记录') + ' · ' + modeLabel(item.mode) + ' · ' + Math.round((item.delayMs || 0) / 1000) + ' 秒 · ' + formatWhen(item.at);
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
async function refreshPermPill() {
  var pill = byId('perm-pill');
  if (!hasRemind()) { pill.textContent = '无 API'; pill.classList.add('is-err'); return; }
  try {
    var perm = await sepzok.remind.getPermission();
    pill.textContent = '权限 ' + perm;
    pill.classList.toggle('is-ok', perm === 'granted');
    pill.classList.toggle('is-err', perm === 'denied');
  } catch (e) { pill.textContent = '权限未知'; }
}
installKeyboardAssist();
var log = ensureSeed();
if (!Array.isArray(log)) log = SEED_LOG.slice();
renderLog(log);
var draft = loadJSON(KEYS.draft, { title: '该起来动一动', body: '到点看看待办，别再刷了', delayMs: 30000, mode: 'brief' });
byId('title').value = draft.title || '';
byId('body').value = draft.body || '';
delayMs = Number(draft.delayMs) || 30000;
remindMode = draft.mode === 'persist' ? 'persist' : 'brief';
syncChips();
syncModeChips();
if (!hasRemind()) {
  showBanner('当前环境无 sepzok.remind（须 随造宿主注入）。界面可预览，调度不会真正发出。');
  toast('提醒 API 不可用', 'error');
} else {
  showBanner('');
  toast('提醒能力已就绪', 'ok');
}
refreshPermPill();
byId('delay-chips').addEventListener('click', function (e) {
  var btn = e.target.closest('.chip');
  if (!btn) return;
  delayMs = Number(btn.getAttribute('data-ms')) || 30000;
  syncChips();
  saveDraft();
});
byId('mode-chips').addEventListener('click', function (e) {
  var btn = e.target.closest('.chip');
  if (!btn) return;
  remindMode = btn.getAttribute('data-mode') === 'persist' ? 'persist' : 'brief';
  syncModeChips();
  saveDraft();
});
function saveDraft() {
  saveJSON(KEYS.draft, { title: byId('title').value.trim(), body: byId('body').value.trim(), delayMs: delayMs, mode: remindMode });
}
byId('title').addEventListener('change', saveDraft);
byId('body').addEventListener('change', saveDraft);
byId('btn-perm').onclick = async function () {
  if (!hasRemind()) { toast('无 sepzok.remind', 'error'); return; }
  try {
    var perm = await sepzok.remind.getPermission();
    if (perm === 'default') perm = await sepzok.remind.requestPermission();
    toast('权限：' + perm, perm === 'granted' ? 'ok' : 'error');
    refreshPermPill();
  } catch (e) { toast(e instanceof Error ? e.message : String(e), 'error'); }
};
byId('btn-schedule').onclick = async function () {
  var title = byId('title').value.trim() || '到点提醒';
  var body = byId('body').value.trim();
  saveDraft();
  if (!hasRemind()) {
    toast('无 sepzok.remind，未调度', 'error');
    pushLog({ id: uid(), title: title, body: body, at: Date.now(), delayMs: delayMs, mode: remindMode, status: '未发出' });
    return;
  }
  try {
    toast('调度中…', 'busy');
    var perm = await sepzok.remind.getPermission();
    if (perm === 'default') perm = await sepzok.remind.requestPermission();
    if (perm !== 'granted') { toast('通知权限未授予', 'error'); refreshPermPill(); return; }
    var id = await sepzok.remind.schedule({ in: delayMs, title: title, body: body, tag: PREFIX + 'demo', mode: remindMode });
    pushLog({ id: String(id || uid()), title: title, body: body, at: Date.now(), delayMs: delayMs, mode: remindMode, status: '已调度' });
    toast('已调度（' + modeLabel(remindMode) + '），约 ' + Math.round(delayMs / 1000) + ' 秒后', 'ok');
    refreshPermPill();
  } catch (e) { toast(e instanceof Error ? e.message : String(e), 'error'); }
};
byId('btn-cancel').onclick = async function () {
  if (!hasRemind()) { toast('无 sepzok.remind', 'error'); return; }
  try {
    await sepzok.remind.cancelAll();
    toast('已取消全部提醒', 'ok');
    pushLog({ id: uid(), title: '取消全部', body: '', at: Date.now(), delayMs: 0, status: '已取消' });
  } catch (e) { toast(e instanceof Error ? e.message : String(e), 'error'); }
};
