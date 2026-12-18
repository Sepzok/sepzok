/**
 * 首页信息栏提示 — sepzok.home.info.say
 * storage: sepzok-demo-home-info-
 */
const PREFIX = 'sepzok-demo-home-info-';
const KEYS = { log: PREFIX + 'log', seeded: PREFIX + 'seeded' };
const TAG = 'demo';
const REPLACE_LINES = [
  '收到啦，继续加油～',
  '这一步做得很顺！',
  '记得回首页，这里还能再看一遍。',
];

const SEED_LOG = [
  { id: 'seed-1', text: '示例：习惯已打卡', at: Date.now() - 3600000, status: '示例' },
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
function uid() {
  return (crypto.randomUUID ? crypto.randomUUID() : ('id-' + Date.now() + '-' + Math.random().toString(16).slice(2)));
}
function hasHomeInfo() {
  return (
    typeof sepzok !== 'undefined' &&
    sepzok.home &&
    sepzok.home.info &&
    typeof sepzok.home.info.say === 'function'
  );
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
    strong.textContent = item.text;
    var span = document.createElement('span');
    span.textContent = (item.status || '已记录') + ' · ' + new Date(item.at).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' });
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
function refreshPill() {
  var pill = byId('api-pill');
  if (!hasHomeInfo()) {
    pill.textContent = '无 API';
    pill.classList.add('is-err');
    return;
  }
  pill.textContent = '已就绪';
  pill.classList.add('is-ok');
}
async function sayLine(text) {
  if (!hasHomeInfo()) {
    toast('无 sepzok.home.info', 'error');
    pushLog({ id: uid(), text: text, at: Date.now(), status: '未发出' });
    return;
  }
  try {
    toast('发送中…', 'busy');
    var result = await sepzok.home.info.say({ text: text, autoDismissMs: 8000, tag: TAG });
    pushLog({ id: String(result && result.id || uid()), text: text, at: Date.now(), status: '已发送' });
    toast('已发到首页信息栏', 'ok');
  } catch (e) {
    toast(e instanceof Error ? e.message : String(e), 'error');
  }
}

var log = ensureSeed();
if (!Array.isArray(log)) log = SEED_LOG.slice();
renderLog(log);
var poseChips = byId('pose-chips');
if (poseChips) poseChips.hidden = true;
if (!hasHomeInfo()) {
  showBanner('当前看不到首页信息栏桥。用安装版打开再试。');
  toast('信息栏还没准备好', 'error');
} else {
  showBanner('');
  toast('首页信息栏提示已就绪', 'ok');
}
refreshPill();

byId('btn-say').onclick = function () {
  var text = byId('text').value.trim() || '首页信息栏在这里～';
  void sayLine(text);
};
byId('btn-replace').onclick = function () {
  var line = REPLACE_LINES[Math.floor(Math.random() * REPLACE_LINES.length)];
  byId('text').value = line;
  void sayLine(line);
};
byId('btn-clear').onclick = async function () {
  if (!hasHomeInfo()) { toast('无 sepzok.home.info', 'error'); return; }
  try {
    await sepzok.home.info.clear({ tag: TAG });
    toast('已清除', 'ok');
    pushLog({ id: uid(), text: '清除 tag=' + TAG, at: Date.now(), status: '已清除' });
  } catch (e) {
    toast(e instanceof Error ? e.message : String(e), 'error');
  }
};
