/** 局域网房间 — commercial: sepzok.lan */
var PREFIX = 'sepzap-demo-lan-room-';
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

function hasLan() { return typeof sepzok !== 'undefined' && sepzok.lan; }
function appendLog(line) {
  var prev = byId('out').textContent;
  byId('out').textContent = (prev && prev !== '等待操作…' ? prev + '\n' : '') + line;
}
async function ensure() {
  if (!hasLan()) throw new Error('当前环境无 sepzok.lan');
  var ok = await sepzok.lan.isAvailable();
  if (!ok) throw new Error('现在不能开局域网房间');
}
installKeyboardAssist();
if (!loadJSON(KEYS.seeded, false)) {
  saveJSON(KEYS.log, [{ id: 'seed-lan1', title: '示例大厅', detail: '等待创建房间', at: Date.now() - 6000000, ok: true }]);
  saveJSON(KEYS.seeded, true);
}
renderLog(loadJSON(KEYS.log, []));
var pill = byId('cap-pill');
(async function () {
  try {
    await ensure();
    showBanner('');
    pill.textContent = 'LAN 可用'; pill.classList.add('is-ok');
    toast('局域网可用', 'ok');
  } catch (e) {
    showBanner(e instanceof Error ? e.message : String(e));
    pill.textContent = 'LAN 不可用'; pill.classList.add('is-err');
    toast('局域网不可用', 'error');
  }
})();
if (hasLan() && typeof sepzok.lan.onMessage === 'function') {
  sepzok.lan.onMessage(function (msg) { appendLog('<< ' + JSON.stringify(msg)); });
} else if (hasLan() && typeof sepzok.lan.on === 'function') {
  try { sepzok.lan.on('message', function (msg) { appendLog('<< ' + JSON.stringify(msg)); }); } catch (e) {}
}
byId('btn-create').onclick = async function () {
  try {
    toast('创建房间…', 'busy');
    await ensure();
    var room = await sepzok.lan.createRoom();
    byId('out').textContent = JSON.stringify(room, null, 2);
    if (room && room.joinText) byId('join').value = room.joinText;
    saveJSON(KEYS.draft, room);
    pushLog({ id: uid(), title: '房间已创建', detail: 'joinText 已填入', at: Date.now(), ok: true });
    toast('房间已创建', 'ok');
  } catch (e) { toast(e instanceof Error ? e.message : String(e), 'error'); }
};
byId('btn-join').onclick = async function () {
  try {
    await ensure();
    var joinText = byId('join').value.trim();
    if (!joinText) { toast('需要 joinText', 'error'); return; }
    toast('加入中…', 'busy');
    var r = await sepzok.lan.joinRoom({ joinText: joinText });
    appendLog('joined ' + JSON.stringify(r));
    pushLog({ id: uid(), title: '已加入', detail: 'joinRoom', at: Date.now(), ok: true });
    toast('已加入', 'ok');
  } catch (e) { toast(e instanceof Error ? e.message : String(e), 'error'); }
};
byId('btn-send').onclick = async function () {
  try {
    await ensure();
    var payload = { type: 'chat', text: 'ping ' + Date.now() };
    await sepzok.lan.send(payload);
    appendLog('>> ' + JSON.stringify(payload));
    pushLog({ id: uid(), title: '已发送 ping', detail: payload.text, at: Date.now(), ok: true });
    toast('已发送', 'ok');
  } catch (e) { toast(e instanceof Error ? e.message : String(e), 'error'); }
};
