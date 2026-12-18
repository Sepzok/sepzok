/**
 * 剪报匣 — commercial clipper
 * storage: pocket-news-clip-
 */
const PREFIX = 'pocket-news-clip-';
const KEYS = { items: PREFIX + 'items', seeded: PREFIX + 'seeded' };
const ALL_TAGS = ['全部', '阅读', '工具', '设计', '资讯'];

const SEED = [
  {
    id: 'seed-c1',
    title: '随造轻应用怎么写才像产品',
    url: 'https://example.com/pocket-product-notes',
    note: '开场就要有种子数据与空态',
    tags: ['阅读', '工具'],
    at: Date.now() - 86400000,
    demo: true
  },
  {
    id: 'seed-c2',
    title: '报式排版：标题压住栏线',
    url: 'https://example.com/broadsheet-layout',
    note: 'Cobalt Clipper 主题参考',
    tags: ['设计'],
    at: Date.now() - 43200000,
    demo: true
  },
  {
    id: 'seed-c3',
    title: '本周值得回头读的三条资讯',
    url: 'https://example.com/weekly-clips',
    note: '标签筛选演示',
    tags: ['资讯', '阅读'],
    at: Date.now() - 7200000,
    demo: true
  }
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

function normalizeUrl(raw) {
  var s = (raw || '').trim();
  if (!s) return '';
  if (/^https?:\/\//i.test(s)) return s;
  return 'https://' + s;
}
function isLikelyUrl(s) {
  try {
    var u = new URL(s);
    return u.protocol === 'http:' || u.protocol === 'https:';
  } catch (e) { return false; }
}
function formatWhen(at) {
  try {
    return new Date(at).toLocaleString('zh-CN', {
      month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit'
    });
  } catch (e) { return ''; }
}
function hostOf(url) {
  try { return new URL(url).hostname.replace(/^www\./, ''); }
  catch (e) { return ''; }
}
async function copyText(text) {
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch (e) { /* fall through */ }
  try {
    var ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    var ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch (e2) { return false; }
}
function ensureSeed() {
  if (loadJSON(KEYS.seeded, false)) {
    var existing = loadJSON(KEYS.items, []);
    return Array.isArray(existing) ? existing : [];
  }
  saveJSON(KEYS.items, SEED);
  saveJSON(KEYS.seeded, true);
  toast('已载入 3 条演示剪报', 'ok');
  return SEED.slice();
}

installKeyboardAssist();

var items = ensureSeed();
var query = '';
var activeTag = '全部';
var formTags = [];

function persist() {
  var ok = saveJSON(KEYS.items, items);
  if (ok) publishListPreview();
  return ok;
}

function hasListPreview() {
  return typeof sepzok !== 'undefined' && sepzok.listPreview && typeof sepzok.listPreview.set === 'function';
}
function latestClip() {
  if (!items.length) return null;
  var pinned = items.filter(function (it) { return it.pinned; });
  var pool = pinned.length ? pinned : items;
  return pool.reduce(function (best, r) {
    return (r.at || 0) > (best.at || 0) ? r : best;
  }, pool[0]);
}
function publishListPreview() {
  if (!hasListPreview()) return;
  var it = latestClip();
  var text = it ? String(it.title || '').trim() : '';
  if (!text) {
    sepzok.listPreview.clear().catch(function () {});
    return;
  }
  sepzok.listPreview.set({ text: text, at: it.at }).catch(function () {});
}

function openSheet() {
  byId('scrim').hidden = false;
  var sheet = byId('sheet');
  sheet.setAttribute('aria-hidden', 'false');
  requestAnimationFrame(function () { sheet.classList.add('is-open'); });
  document.body.classList.add('sheet-open');
  byId('form-error').hidden = true;
  formTags = [];
  syncFormTags();
  window.setTimeout(function () { byId('title').focus(); }, 220);
}
function closeSheet() {
  var sheet = byId('sheet');
  sheet.classList.remove('is-open');
  sheet.setAttribute('aria-hidden', 'true');
  document.body.classList.remove('sheet-open');
  window.setTimeout(function () { byId('scrim').hidden = true; }, 260);
}
function syncFormTags() {
  document.querySelectorAll('#form-tags .chip').forEach(function (btn) {
    var t = btn.getAttribute('data-tag');
    btn.classList.toggle('is-active', formTags.indexOf(t) >= 0);
  });
}
function renderFilters() {
  var box = byId('tag-filters');
  box.textContent = '';
  ALL_TAGS.forEach(function (tag) {
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'chip' + (tag === activeTag ? ' is-active' : '');
    btn.textContent = tag;
    btn.setAttribute('data-filter', tag);
    box.appendChild(btn);
  });
}
function filtered() {
  var q = query.trim().toLowerCase();
  var list = items.slice().sort(function (a, b) {
    var ap = a.pinned ? 1 : 0;
    var bp = b.pinned ? 1 : 0;
    if (ap !== bp) return bp - ap;
    return b.at - a.at;
  });
  if (activeTag !== '全部') {
    list = list.filter(function (it) {
      return (it.tags || []).indexOf(activeTag) >= 0;
    });
  }
  if (!q) return list;
  return list.filter(function (it) {
    var hay = (it.title + ' ' + it.url + ' ' + (it.note || '') + ' ' + (it.tags || []).join(' ') + ' ' + hostOf(it.url)).toLowerCase();
    return hay.indexOf(q) >= 0;
  });
}
function setEmptyCopy(hasItems) {
  var empty = byId('empty');
  var title = empty.querySelector('.empty-title');
  var lead = empty.querySelector('.empty-lead');
  if (!title || !lead) return;
  if (hasItems) {
    title.textContent = '没有匹配的剪报';
    lead.textContent = '试试别的关键词或标签，或清掉筛选再看全部。';
  } else {
    title.textContent = '剪报匣是空的';
    lead.textContent = '点右上角「添加」，粘贴标题与链接。支持标签筛选与搜索。';
  }
}
function render() {
  var list = filtered();
  var ul = byId('list');
  var empty = byId('empty');
  ul.textContent = '';
  var pinned = items.filter(function (it) { return it.pinned; }).length;
  var parts = [];
  if (query.trim() || activeTag !== '全部') parts.push('筛选 ' + list.length + ' /');
  parts.push(items.length + ' 条剪报');
  if (pinned) parts.push('· 置顶 ' + pinned);
  byId('count').textContent = parts.join(' ');

  if (!list.length) {
    ul.hidden = true;
    empty.hidden = false;
    setEmptyCopy(items.length > 0);
    return;
  }
  ul.hidden = false;
  empty.hidden = true;

  list.forEach(function (it) {
    var li = document.createElement('li');
    li.className = 'clip' + (it.pinned ? ' is-pinned' : '');

    var head = document.createElement('div');
    head.className = 'clip-head';
    var h = document.createElement('h2');
    h.className = 'clip-title';
    h.textContent = it.title;
    head.appendChild(h);
    if (it.pinned) {
      var pinBadge = document.createElement('span');
      pinBadge.className = 'pin-badge';
      pinBadge.textContent = '置顶';
      head.appendChild(pinBadge);
    }
    li.appendChild(head);

    var host = hostOf(it.url);
    if (host) {
      var hostEl = document.createElement('p');
      hostEl.className = 'clip-host';
      hostEl.textContent = host;
      li.appendChild(hostEl);
    }

    var url = document.createElement('p');
    url.className = 'clip-url';
    url.textContent = it.url;
    li.appendChild(url);

    if (it.tags && it.tags.length) {
      var tags = document.createElement('div');
      tags.className = 'clip-tags';
      it.tags.forEach(function (t) {
        var span = document.createElement('span');
        span.className = 'tag';
        span.textContent = t;
        tags.appendChild(span);
      });
      li.appendChild(tags);
    }

    var note = document.createElement('p');
    note.className = 'clip-note';
    note.textContent = (it.note ? it.note + ' · ' : '') + formatWhen(it.at);
    li.appendChild(note);

    var actions = document.createElement('div');
    actions.className = 'clip-actions';

    var open = document.createElement('a');
    open.className = 'btn-secondary';
    open.href = it.url;
    open.target = '_blank';
    open.rel = 'noopener noreferrer';
    open.textContent = '打开';

    var copy = document.createElement('button');
    copy.type = 'button';
    copy.className = 'btn btn-ghost';
    copy.textContent = '复制';
    copy.addEventListener('click', function () {
      copyText(it.url).then(function (ok) {
        toast(ok ? '已复制链接' : '复制失败', ok ? 'ok' : 'error');
      });
    });

    var pin = document.createElement('button');
    pin.type = 'button';
    pin.className = 'btn btn-ghost';
    pin.textContent = it.pinned ? '取消置顶' : '置顶';
    pin.addEventListener('click', function () {
      it.pinned = !it.pinned;
      if (persist()) {
        toast(it.pinned ? '已置顶' : '已取消置顶', 'ok');
        render();
      }
    });

    var del = document.createElement('button');
    del.type = 'button';
    del.className = 'btn btn-danger';
    del.textContent = '删除';
    del.addEventListener('click', function () {
      if (!confirm('确认删除「' + it.title + '」？')) return;
      items = items.filter(function (x) { return x.id !== it.id; });
      if (persist()) {
        toast('已删除', 'ok');
        render();
      }
    });

    actions.appendChild(open);
    actions.appendChild(copy);
    actions.appendChild(pin);
    actions.appendChild(del);
    li.appendChild(actions);
    ul.appendChild(li);
  });
}

byId('btn-open-add').addEventListener('click', openSheet);
byId('btn-close-add').addEventListener('click', closeSheet);
byId('scrim').addEventListener('click', closeSheet);

byId('search').addEventListener('input', function () {
  query = byId('search').value || '';
  render();
});

byId('tag-filters').addEventListener('click', function (e) {
  var btn = e.target.closest('.chip');
  if (!btn) return;
  activeTag = btn.getAttribute('data-filter') || '全部';
  renderFilters();
  render();
});

byId('form-tags').addEventListener('click', function (e) {
  var btn = e.target.closest('.chip');
  if (!btn) return;
  e.preventDefault();
  var t = btn.getAttribute('data-tag');
  var i = formTags.indexOf(t);
  if (i >= 0) formTags.splice(i, 1);
  else formTags.push(t);
  syncFormTags();
});

byId('btn-clear-demo').addEventListener('click', function () {
  if (!confirm('清除演示剪报？你自己添加的条目会保留。')) return;
  var before = items.length;
  items = items.filter(function (it) { return !it.demo; });
  persist();
  toast(before === items.length ? '没有演示数据' : '已清除演示数据', 'ok');
  render();
});

byId('add-form').addEventListener('submit', function (e) {
  e.preventDefault();
  var title = (byId('title').value || '').trim();
  var url = normalizeUrl(byId('url').value);
  var note = (byId('note').value || '').trim();
  var err = byId('form-error');
  if (!title) { err.hidden = false; err.textContent = '请填写标题'; return; }
  if (!url || !isLikelyUrl(url)) { err.hidden = false; err.textContent = '请填写有效的 http(s) 链接'; return; }
  items.push({ id: uid(), title: title, url: url, note: note, tags: formTags.slice(), at: Date.now(), demo: false });
  if (!persist()) return;
  byId('title').value = '';
  byId('url').value = '';
  byId('note').value = '';
  formTags = [];
  syncFormTags();
  err.hidden = true;
  closeSheet();
  toast('已收藏「' + title + '」', 'ok');
  render();
});

renderFilters();
render();
publishListPreview();
