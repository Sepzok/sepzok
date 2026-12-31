import{n as e}from"./rolldown-runtime-BWaJ3C7D.js";var t;function n(){return(n=e((()=>{t={id:`promo-s4-list`,entry:`remix`,brief:{prompt:`做一个购物清单，自己就能用。勾掉带价格的一行后，推到记花销里记一笔；清单顶上显示记花销里本周已记的合计，回到清单时刷新。没装记花销时清单照常用，合计不显示，也不报错。先放一行「牛奶 12」。`,form:`app`,look:`warm`,surface:`phone`},noTools:{intent:{form:`app`},ideas:[{title:`购物清单`,goal:`做一个购物清单，自己就能用。勾掉带价格的一行后，推到记花销里记一笔；清单顶上显示记花销里本周已记的合计，回到清单时刷新。没装记花销时清单照常用，合计不显示，也不报错。先放一行「牛奶 12」。`}],brief:{recap:`做一个购物清单，自己就能用。勾掉带价格的一行后，推到记花销里记一笔；清单顶上显示记花销里本周已记的合计，回到清单时刷新。没装记花销时清单照常用，合计不显示，也不报错。先放一行「牛奶 12」。`,followUps:[],minutes:1}},plan:{completions:[{tools:[{name:`list_files`,arguments:{}},{name:`list_capabilities`,arguments:{}}]},{tools:[{name:`read_platform_example`,arguments:{id:`light-app-action-invoke`}},{name:`read_file`,arguments:{path:`index.html`}}]},{tools:[{name:`search_icons`,arguments:{query:`shopping cart basket list`}}]},{tools:[{name:`search_icons`,arguments:{query:`cart`}},{name:`list_icons`,arguments:{}}]},{tools:[{name:`update_create_plan`,arguments:{name:`购物清单`,description:`勾掉带价格的一项，就自动记进记花销；顶上显示本周已记合计。`,icon:{id:`shopping-cart`,color:`#f0f5f2`,background:`#0f766e`},plan:[`列表显示「名称 · 价格」，可勾选`,`勾掉带价格的一行就记一笔到记花销`,`顶部显示本周已记合计，回到页面时刷新`,`没装记花销时照常用，合计隐藏不报错`,`先放一行「牛奶 12」`],invokeActions:[{connectionId:`pkg:ledger.spend`,name:`add-spend`,label:`记花销 · 记一笔`},{connectionId:`pkg:ledger.spend`,name:`week-total`,label:`记花销 · 本周已记`}],groups:[{id:`list`,title:`清单页`,kind:`region`,items:[{id:`items`,label:`清单行显示名称和价格`,status:`todo`},{id:`check`,label:`勾掉一行`,status:`todo`},{id:`week-total`,label:`顶部显示本周已记合计`,status:`todo`},{id:`refresh`,label:`回到清单时刷新合计`,status:`todo`},{id:`offline`,label:`没装记花销时不显示合计、不报错`,status:`todo`},{id:`seed`,label:`先放一行「牛奶 12」`,status:`todo`}]},{id:`ledger`,title:`和记花销联动`,kind:`region`,items:[{id:`push`,label:`勾掉带价格的行就记一笔`,status:`todo`},{id:`ask`,label:`向记花销问本周合计`,status:`todo`}]}]}}]}]},layout:{completions:[{tools:[{name:`list_capabilities`,arguments:{}},{name:`list_files`,arguments:{}}]},{tools:[{name:`write_file`,path:`index.html`,contents:`<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover, interactive-widget=resizes-content" />
<title>购物清单</title>
<link rel="stylesheet" href="./styles.css" />
</head>
<body>
  <header class="topbar">
    <h1>购物清单</h1>
    <p id="week-total-box" class="week" hidden>这周在记花销里已记 <strong id="week-total">¥0</strong></p>
  </header>

  <main class="wrap">
    <ul id="list" class="list"></ul>
    <p id="hint" class="hint"></p>
  </main>

  <form id="add-form" class="composer">
    <input id="add-name" type="text" placeholder="买什么" autocomplete="off" />
    <input id="add-price" type="text" inputmode="decimal" placeholder="价格" autocomplete="off" />
    <button type="submit" class="btn">加一行</button>
  </form>

  <script src="./main.js"><\/script>
</body>
</html>
`,arguments:{path:`index.html`,contents:`<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover, interactive-widget=resizes-content" />
<title>购物清单</title>
<link rel="stylesheet" href="./styles.css" />
</head>
<body>
  <header class="topbar">
    <h1>购物清单</h1>
    <p id="week-total-box" class="week" hidden>这周在记花销里已记 <strong id="week-total">¥0</strong></p>
  </header>

  <main class="wrap">
    <ul id="list" class="list"></ul>
    <p id="hint" class="hint"></p>
  </main>

  <form id="add-form" class="composer">
    <input id="add-name" type="text" placeholder="买什么" autocomplete="off" />
    <input id="add-price" type="text" inputmode="decimal" placeholder="价格" autocomplete="off" />
    <button type="submit" class="btn">加一行</button>
  </form>

  <script src="./main.js"><\/script>
</body>
</html>
`}}]},{tools:[{name:`read_file`,arguments:{path:`main.js`}},{name:`read_file`,arguments:{path:`styles.css`}}]},{tools:[{name:`write_file`,path:`main.js`,contents:``,arguments:{},raw:`{"path": "main.js", "contents": "const PREFIX = 'shopping-list-';\\nconst KEYS = { items: PREFIX + 'items' };\\nconst LEDGER = 'pkg:ledger.spend';\\nconst SEED = [{ name: '牛奶', price: 12 }];\\n\\nfunction byId(id) {\\n  return document.getElementById(id);\\n}\\nfunction load(key, fallback) {\\n  try {\\n    const raw = localStorage.getItem(key);\\n    return raw == null ? fallback : JSON.parse(raw);\\n  } catch (e) {\\n    return fallback;\\n  }\\n}\\nfunction save(key, value) {\\n  try {\\n`}],finishReason:`length`},{tools:[{name:`edit_file`,path:`main.js`,contents:``,arguments:{path:`main.js`,old_string:`const el = document.getElementById('app');
console.log('Sepzok app ready', el);`,new_string:`ShopUI.init();`}}]},{tools:[{name:`write_file`,path:`main.js`,contents:`ShopUI.init();
`,arguments:{contents:`ShopUI.init();
`,path:`main.js`}}]},{tools:[{name:`write_file`,path:`store.js`,contents:`var ShopStore = (function () {
  var KEY = 'shopping-list-items';
  var SEED = [{ name: '牛奶', price: 12 }];

  function load() {
    try {
      var raw = localStorage.getItem(KEY);
      if (raw) {
        var list = JSON.parse(raw);
        if (Array.isArray(list)) return list;
      }
    } catch (e) {}
    var seeded = SEED.map(function (s, i) {
      return { id: 's' + i, name: s.name, price: s.price, done: false, pushed: false };
    });
    save(seeded);
    return seeded;
  }

  function save(list) {
    try {
      localStorage.setItem(KEY, JSON.stringify(list));
    } catch (e) {}
  }

  return { load: load, save: save };
})();
`,arguments:{contents:`var ShopStore = (function () {
  var KEY = 'shopping-list-items';
  var SEED = [{ name: '牛奶', price: 12 }];

  function load() {
    try {
      var raw = localStorage.getItem(KEY);
      if (raw) {
        var list = JSON.parse(raw);
        if (Array.isArray(list)) return list;
      }
    } catch (e) {}
    var seeded = SEED.map(function (s, i) {
      return { id: 's' + i, name: s.name, price: s.price, done: false, pushed: false };
    });
    save(seeded);
    return seeded;
  }

  function save(list) {
    try {
      localStorage.setItem(KEY, JSON.stringify(list));
    } catch (e) {}
  }

  return { load: load, save: save };
})();
`,path:`store.js`}}],content:`现在开始分模块写。`},{tools:[{name:`write_file`,path:`ledger.js`,contents:`var ShopLedger = (function () {
  var CONN = 'pkg:ledger.spend';

  function hasBridge() {
    return typeof sepzok !== 'undefined' && sepzok.capability;
  }

  function invoke(name, args) {
    if (!hasBridge()) {
      var err = new Error('没有可用联动');
      err.code = 'not_installed';
      return Promise.reject(err);
    }
    return Promise.resolve(sepzok.capability.invoke(CONN, name, { arguments: args || {} })).catch(function (e) {
      var fail = new Error('联动失败：' + (e && e.message ? e.message : e));
      fail.code = e && e.code;
      throw fail;
    });
  }

  // 记一笔：勾掉带价格的行时推送。没装记花销时安静跳过。
  function pushSpend(item) {
    var text = item.name + ' ' + item.price;
    return invoke('add-spend', { text: text }).then(function () {
      return { ok: true };
    }).catch(function (e) {
      if (e.code === 'not_installed') return { ok: false, missing: true };
      return { ok: false, error: e };
    });
  }

  // 问本周合计：result.json 里取总额。
  function weekTotal() {
    return invoke('week-total', { json: {} }).then(function (res) {
      if (!res || res.kind !== 'result' || !res.result) throw new Error('没有拿到合计');
      var data = res.result.json || {};
      var n = Number(data.total != null ? data.total : data.sum);
      return isFinite(n) ? n : 0;
    });
  }

  return { pushSpend: pushSpend, weekTotal: weekTotal };
})();
`,arguments:{contents:`var ShopLedger = (function () {
  var CONN = 'pkg:ledger.spend';

  function hasBridge() {
    return typeof sepzok !== 'undefined' && sepzok.capability;
  }

  function invoke(name, args) {
    if (!hasBridge()) {
      var err = new Error('没有可用联动');
      err.code = 'not_installed';
      return Promise.reject(err);
    }
    return Promise.resolve(sepzok.capability.invoke(CONN, name, { arguments: args || {} })).catch(function (e) {
      var fail = new Error('联动失败：' + (e && e.message ? e.message : e));
      fail.code = e && e.code;
      throw fail;
    });
  }

  // 记一笔：勾掉带价格的行时推送。没装记花销时安静跳过。
  function pushSpend(item) {
    var text = item.name + ' ' + item.price;
    return invoke('add-spend', { text: text }).then(function () {
      return { ok: true };
    }).catch(function (e) {
      if (e.code === 'not_installed') return { ok: false, missing: true };
      return { ok: false, error: e };
    });
  }

  // 问本周合计：result.json 里取总额。
  function weekTotal() {
    return invoke('week-total', { json: {} }).then(function (res) {
      if (!res || res.kind !== 'result' || !res.result) throw new Error('没有拿到合计');
      var data = res.result.json || {};
      var n = Number(data.total != null ? data.total : data.sum);
      return isFinite(n) ? n : 0;
    });
  }

  return { pushSpend: pushSpend, weekTotal: weekTotal };
})();
`,path:`ledger.js`}}]},{tools:[{name:`write_file`,path:`index.html`,contents:`<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover, interactive-widget=resizes-content" />
<title>购物清单</title>
<link rel="stylesheet" href="./styles.css" />
</head>
<body>
  <header class="topbar">
    <h1>购物清单</h1>
    <p id="week-total-box" class="week" hidden>这周在记花销里已记 <strong id="week-total">¥0</strong></p>
  </header>

  <main class="wrap">
    <ul id="list" class="list"></ul>
    <p id="empty" class="empty" hidden>清单空了，下面加一行吧。</p>
    <p id="hint" class="hint" hidden></p>
  </main>

  <form id="add-form" class="composer">
    <input id="add-name" type="text" placeholder="买什么" autocomplete="off" />
    <input id="add-price" type="text" inputmode="decimal" placeholder="价格" autocomplete="off" />
    <button type="submit" class="btn">加一行</button>
  </form>

  <script src="./store.js"><\/script>
  <script src="./ledger.js"><\/script>
  <script src="./ui.js"><\/script>
  <script src="./main.js"><\/script>
</body>
</html>
`,arguments:{contents:`<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover, interactive-widget=resizes-content" />
<title>购物清单</title>
<link rel="stylesheet" href="./styles.css" />
</head>
<body>
  <header class="topbar">
    <h1>购物清单</h1>
    <p id="week-total-box" class="week" hidden>这周在记花销里已记 <strong id="week-total">¥0</strong></p>
  </header>

  <main class="wrap">
    <ul id="list" class="list"></ul>
    <p id="empty" class="empty" hidden>清单空了，下面加一行吧。</p>
    <p id="hint" class="hint" hidden></p>
  </main>

  <form id="add-form" class="composer">
    <input id="add-name" type="text" placeholder="买什么" autocomplete="off" />
    <input id="add-price" type="text" inputmode="decimal" placeholder="价格" autocomplete="off" />
    <button type="submit" class="btn">加一行</button>
  </form>

  <script src="./store.js"><\/script>
  <script src="./ledger.js"><\/script>
  <script src="./ui.js"><\/script>
  <script src="./main.js"><\/script>
</body>
</html>
`,path:`index.html`}}]},{tools:[],finishReason:`length`},{tools:[{name:`write_file`,path:``,contents:``,arguments:{},raw:`{"contents": "var ShopUI = (function () {\\n  var items = [];\\n  var hintTimer = null;\\n\\n  function byId(id) {\\n    return document.getElementById(id);\\n  }\\n\\n  function money(n) {\\n    var v = Math.round(Number(n) * 100) / 100;\\n    return '¥' + v;\\n  }\\n\\n  function showHint(text) {\\n    var el = byId('hint');\\n    el.textContent = text;\\n    el.hidden = false;\\n    if (hintTimer) clearTimeout(hintTimer);\\n    hintTimer = setTimeout(function () {\\n      el.hidden = true;\\n    }, 3000);\\n  }\\n\\n  function rowOf(item) {\\n    var li = document.createElement('li');\\n    li.className = 'row' + (item.done ? ' done' : '');\\n    li.setAttribute('data-id', item.id);\\n\\n    var label = document.createElement('label');\\n    label.className = 'tick';\\n    var box = document.createElement('input');\\n    box.type = 'checkbox';\\n    box.checked = !!item.done;\\n    box.addEventListener('change', function () {\\n      onTick(item, box.checked);\\n    });\\n    label.appendChild(box);\\n    li.appendChild(label);\\n\\n    var name = document.createElement('span');\\n    name.className = 'name';\\n    name.textContent = item.name;\\n    li.appendChild(name);\\n\\n    var price = document.createElement('span');\\n    price.className = 'price';\\n    price.textContent = item.price ? money(item.price) : '—';\\n    li.appendChild(price);\\n\\n    return li;\\n  }\\n\\n  function render() {\\n    var list = byId('list');\\n    list.innerHTML = '';\\n    items.forEach(function (it) {\\n      list.appendChild(rowOf(it));\\n    });\\n    byId('empty').hidden = items.length > 0;\\n  }\\n\\n  function persist() {\\n    ShopStore.save(items);\\n  }\\n\\n  function onTick(item, checked) {\\n    item.done = checked;\\n    persist();\\n    render();\\n    if (!checked) return;\\n    if (!item.price) {\\n      showHint('这行没填价格，只在本清单里打勾');\\n      return;\\n    }\\n    ShopLedger.pushSpend(item).then(function (res) {\\n      if (res && res.ok) {\\n        item.pushed = true;\\n        persist();\\n        showHint('已记进记花销：' + item.name + ' ' + money(item.price));\\n        return refreshTotal();\\n      }\\n      if (res && res.missing) return;\\n      showHint('没记上这一笔，稍后再勾一次');\\n    });\\n  }\\n\\n  function refreshTotal() {\\n    var box = byId('week-total-box');\\n    return ShopLedger.weekTotal().then(function (total) {\\n      byId('week-total').textContent = money(total);\\n      box.hidden = false;\\n    }).catch(function () {\\n      box.hidden = true;\\n    });\\n  }\\n\\n  function addRow(ev) {\\n    ev.preventDefault();\\n    var nameEl = byId('add-name');\\n    var priceEl = byId('add-price');\\n    var name = nameEl.value.trim();\\n    var raw = priceEl.value.replace(/[^0-9.]/g, '');\\n    var price = raw ? Number(raw) : 0;\\n    if (!name) {\\n      show`}],finishReason:`length`},{tools:[{name:`write_file`,path:`ui.js`,contents:`var ShopUI = (function () {
  var items = [];
  var hintTimer = null;

  function byId(id) {
    return document.getElementById(id);
  }

  function money(n) {
    var v = Math.round(Number(n) * 100) / 100;
    return '¥' + v;
  }

  function showHint(text) {
    var el = byId('hint');
    el.textContent = text;
    el.hidden = false;
    if (hintTimer) clearTimeout(hintTimer);
    hintTimer = setTimeout(function () { el.hidden = true; }, 3000);
  }

  function render() {
    var list = byId('list');
    list.innerHTML = '';
    items.forEach(function (it) { list.appendChild(rowOf(it)); });
    byId('empty').hidden = items.length > 0;
  }

  function persist() {
    ShopStore.save(items);
  }
`,arguments:{contents:`var ShopUI = (function () {
  var items = [];
  var hintTimer = null;

  function byId(id) {
    return document.getElementById(id);
  }

  function money(n) {
    var v = Math.round(Number(n) * 100) / 100;
    return '¥' + v;
  }

  function showHint(text) {
    var el = byId('hint');
    el.textContent = text;
    el.hidden = false;
    if (hintTimer) clearTimeout(hintTimer);
    hintTimer = setTimeout(function () { el.hidden = true; }, 3000);
  }

  function render() {
    var list = byId('list');
    list.innerHTML = '';
    items.forEach(function (it) { list.appendChild(rowOf(it)); });
    byId('empty').hidden = items.length > 0;
  }

  function persist() {
    ShopStore.save(items);
  }
`,path:`ui.js`}}]},{tools:[{name:`write_file`,path:`ui.js`,contents:`var shopItems = [];
var hintTimer = null;

function byId(id) {
  return document.getElementById(id);
}

function money(n) {
  var v = Math.round(Number(n) * 100) / 100;
  return '¥' + v;
}

function persist() {
  ShopStore.save(shopItems);
}

function showHint(text) {
  var el = byId('hint');
  el.textContent = text;
  el.hidden = false;
  if (hintTimer) clearTimeout(hintTimer);
  hintTimer = setTimeout(function () { el.hidden = true; }, 3000);
}
`,arguments:{contents:`var shopItems = [];
var hintTimer = null;

function byId(id) {
  return document.getElementById(id);
}

function money(n) {
  var v = Math.round(Number(n) * 100) / 100;
  return '¥' + v;
}

function persist() {
  ShopStore.save(shopItems);
}

function showHint(text) {
  var el = byId('hint');
  el.textContent = text;
  el.hidden = false;
  if (hintTimer) clearTimeout(hintTimer);
  hintTimer = setTimeout(function () { el.hidden = true; }, 3000);
}
`,path:`ui.js`}}]},{tools:[{name:`write_file`,path:`ui.js`,contents:`
function render() {
  var list = byId('list');
  list.innerHTML = '';
  shopItems.forEach(function (it) {
    list.appendChild(rowOf(it));
  });
  byId('empty').hidden = shopItems.length > 0;
}

function rowOf(item) {
  var li = document.createElement('li');
  li.className = 'row' + (item.done ? ' done' : '');
  li.setAttribute('data-id', item.id);

  var label = document.createElement('label');
  label.className = 'tick';
  var box = document.createElement('input');
  box.type = 'checkbox';
  box.checked = !!item.done;
  box.addEventListener('change', function () {
    onTick(item, box.checked);
  });
  label.appendChild(box);
  li.appendChild(label);

  var name = document.createElement('span');
  name.className = 'name';
  name.textContent = item.name;
  li.appendChild(name);

  var price = document.createElement('span');
  price.className = 'price';
  price.textContent = item.price ? money(item.price) : '—';
  li.appendChild(price);

  return li;
}
`,arguments:{append:!0,contents:`
function render() {
  var list = byId('list');
  list.innerHTML = '';
  shopItems.forEach(function (it) {
    list.appendChild(rowOf(it));
  });
  byId('empty').hidden = shopItems.length > 0;
}

function rowOf(item) {
  var li = document.createElement('li');
  li.className = 'row' + (item.done ? ' done' : '');
  li.setAttribute('data-id', item.id);

  var label = document.createElement('label');
  label.className = 'tick';
  var box = document.createElement('input');
  box.type = 'checkbox';
  box.checked = !!item.done;
  box.addEventListener('change', function () {
    onTick(item, box.checked);
  });
  label.appendChild(box);
  li.appendChild(label);

  var name = document.createElement('span');
  name.className = 'name';
  name.textContent = item.name;
  li.appendChild(name);

  var price = document.createElement('span');
  price.className = 'price';
  price.textContent = item.price ? money(item.price) : '—';
  li.appendChild(price);

  return li;
}
`,path:`ui.js`}}]},{tools:[{name:`write_file`,path:`ui.js`,contents:`
function refreshTotal() {
  var box = byId('week-total-box');
  return ShopLedger.weekTotal().then(function (total) {
    byId('week-total').textContent = money(total);
    box.hidden = false;
  }).catch(function () {
    box.hidden = true;
  });
}

function onTick(item, checked) {
  item.done = checked;
  persist();
  render();
  if (!checked) return;
  if (!item.price) {
    showHint('这行没填价格，只在本清单打勾');
    return;
  }
  ShopLedger.pushSpend(item).then(function (res) {
    if (res && res.ok) {
      item.pushed = true;
      persist();
      showHint('已记进记花销：' + item.name + ' ' + money(item.price));
      return refreshTotal();
    }
    if (res && res.missing) return null;
    showHint('这一笔没记上，稍后再点一次');
    return null;
  });
}
`,arguments:{append:!0,contents:`
function refreshTotal() {
  var box = byId('week-total-box');
  return ShopLedger.weekTotal().then(function (total) {
    byId('week-total').textContent = money(total);
    box.hidden = false;
  }).catch(function () {
    box.hidden = true;
  });
}

function onTick(item, checked) {
  item.done = checked;
  persist();
  render();
  if (!checked) return;
  if (!item.price) {
    showHint('这行没填价格，只在本清单打勾');
    return;
  }
  ShopLedger.pushSpend(item).then(function (res) {
    if (res && res.ok) {
      item.pushed = true;
      persist();
      showHint('已记进记花销：' + item.name + ' ' + money(item.price));
      return refreshTotal();
    }
    if (res && res.missing) return null;
    showHint('这一笔没记上，稍后再点一次');
    return null;
  });
}
`,path:`ui.js`}}]},{tools:[{name:`write_file`,path:`ui.js`,contents:`
function addRow(ev) {
  ev.preventDefault();
  var nameEl = byId('add-name');
  var priceEl = byId('add-price');
  var name = (nameEl.value || '').trim();
  var raw = (priceEl.value || '').replace(/[^0-9.]/g, '');
  var price = raw ? Number(raw) : 0;
  if (!name) {
    showHint('先写上买什么');
    nameEl.focus();
    return;
  }
  shopItems.push({
    id: 'n' + Date.now(),
    name: name,
    price: isFinite(price) ? price : 0,
    done: false,
    pushed: false
  });
  persist();
  render();
  nameEl.value = '';
  priceEl.value = '';
  nameEl.focus();
}

var ShopUI = {
  init: function () {
    shopItems = ShopStore.load();
    render();
    byId('add-form').addEventListener('submit', addRow);
    document.addEventListener('visibilitychange', function () {
      if (!document.hidden) refreshTotal();
    });
    window.addEventListener('pageshow', function () { refreshTotal(); });
    window.addEventListener('focus', function () { refreshTotal(); });
    refreshTotal();
  }
};
`,arguments:{append:!0,contents:`
function addRow(ev) {
  ev.preventDefault();
  var nameEl = byId('add-name');
  var priceEl = byId('add-price');
  var name = (nameEl.value || '').trim();
  var raw = (priceEl.value || '').replace(/[^0-9.]/g, '');
  var price = raw ? Number(raw) : 0;
  if (!name) {
    showHint('先写上买什么');
    nameEl.focus();
    return;
  }
  shopItems.push({
    id: 'n' + Date.now(),
    name: name,
    price: isFinite(price) ? price : 0,
    done: false,
    pushed: false
  });
  persist();
  render();
  nameEl.value = '';
  priceEl.value = '';
  nameEl.focus();
}

var ShopUI = {
  init: function () {
    shopItems = ShopStore.load();
    render();
    byId('add-form').addEventListener('submit', addRow);
    document.addEventListener('visibilitychange', function () {
      if (!document.hidden) refreshTotal();
    });
    window.addEventListener('pageshow', function () { refreshTotal(); });
    window.addEventListener('focus', function () { refreshTotal(); });
    refreshTotal();
  }
};
`,path:`ui.js`}}]},{tools:[{name:`write_file`,path:`styles.css`,contents:`:root {
  --vvh: 100dvh;
  --vv-offset-top: 0px;
  --keyboard-inset: 0px;
  --ink: #1d2a24;
  --muted: #6a7a72;
  --line: #e2e9e4;
  --paper: #fbfcfb;
  --brand: #1d3a2d;
}
* { box-sizing: border-box; }
body {
  margin: 0;
  font-family: system-ui, -apple-system, "PingFang SC", sans-serif;
  background: #f4f7f5;
  color: var(--ink);
  min-height: var(--vvh, 100dvh);
  padding-bottom: calc(96px + max(var(--safe-b, env(safe-area-inset-bottom, 0px)), var(--keyboard-inset, 0px)));
}
.topbar {
  position: sticky;
  top: 0;
  z-index: 5;
  padding: calc(14px + var(--safe-t, env(safe-area-inset-top, 0px))) 18px 12px;
  background: rgba(244, 247, 245, .94);
  backdrop-filter: blur(8px);
  border-bottom: 1px solid var(--line);
}
h1 { font-size: 1.25rem; margin: 0; }
.week { margin: 6px 0 0; font-size: .85rem; color: var(--muted); }
.week strong { color: var(--brand); font-size: 1rem; }
`,arguments:{contents:`:root {
  --vvh: 100dvh;
  --vv-offset-top: 0px;
  --keyboard-inset: 0px;
  --ink: #1d2a24;
  --muted: #6a7a72;
  --line: #e2e9e4;
  --paper: #fbfcfb;
  --brand: #1d3a2d;
}
* { box-sizing: border-box; }
body {
  margin: 0;
  font-family: system-ui, -apple-system, "PingFang SC", sans-serif;
  background: #f4f7f5;
  color: var(--ink);
  min-height: var(--vvh, 100dvh);
  padding-bottom: calc(96px + max(var(--safe-b, env(safe-area-inset-bottom, 0px)), var(--keyboard-inset, 0px)));
}
.topbar {
  position: sticky;
  top: 0;
  z-index: 5;
  padding: calc(14px + var(--safe-t, env(safe-area-inset-top, 0px))) 18px 12px;
  background: rgba(244, 247, 245, .94);
  backdrop-filter: blur(8px);
  border-bottom: 1px solid var(--line);
}
h1 { font-size: 1.25rem; margin: 0; }
.week { margin: 6px 0 0; font-size: .85rem; color: var(--muted); }
.week strong { color: var(--brand); font-size: 1rem; }
`,path:`styles.css`}}]},{tools:[{name:`write_file`,path:`styles.css`,contents:`.wrap { padding: 14px 14px 0; }
.list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 8px; }
.row {
  display: flex;
  align-items: center;
  gap: 12px;
  background: var(--paper);
  border: 1px solid var(--line);
  border-radius: 14px;
  padding: 14px 16px;
  min-height: 56px;
}
.row.done { opacity: .55; }
.row.done .name { text-decoration: line-through; }
.tick { display: flex; align-items: center; }
.tick input { width: 22px; height: 22px; accent-color: var(--brand); margin: 0; }
.name { flex: 1; font-size: 1rem; word-break: normal; overflow-wrap: break-word; }
.price { font-variant-numeric: tabular-nums; color: var(--brand); font-weight: 600; }
.empty, .hint { font-size: .85rem; color: var(--muted); margin: 14px 4px 0; }
.composer {
  position: fixed;
  left: 0; right: 0; bottom: 0;
  display: flex;
  gap: 8px;
  padding: 10px 14px max(12px, var(--safe-b, env(safe-area-inset-bottom, 0px)));
  padding-bottom: calc(12px + max(var(--safe-b, env(safe-area-inset-bottom, 0px)), var(--keyboard-inset, 0px)));
  background: rgba(251, 252, 251, .97);
  border-top: 1px solid var(--line);
}
.composer input {
  flex: 1;
  min-width: 0;
  border: 1px solid var(--line);
  border-radius: 12px;
  padding: 12px;
  font-size: 1rem;
  background: #fff;
  color: var(--ink);
}
#add-price { flex: 0 0 84px; }
.btn {
  border: 0;
  border-radius: 12px;
  background: var(--brand);
  color: #fff;
  font-size: .95rem;
  padding: 0 16px;
}
`,arguments:{append:!0,contents:`.wrap { padding: 14px 14px 0; }
.list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 8px; }
.row {
  display: flex;
  align-items: center;
  gap: 12px;
  background: var(--paper);
  border: 1px solid var(--line);
  border-radius: 14px;
  padding: 14px 16px;
  min-height: 56px;
}
.row.done { opacity: .55; }
.row.done .name { text-decoration: line-through; }
.tick { display: flex; align-items: center; }
.tick input { width: 22px; height: 22px; accent-color: var(--brand); margin: 0; }
.name { flex: 1; font-size: 1rem; word-break: normal; overflow-wrap: break-word; }
.price { font-variant-numeric: tabular-nums; color: var(--brand); font-weight: 600; }
.empty, .hint { font-size: .85rem; color: var(--muted); margin: 14px 4px 0; }
.composer {
  position: fixed;
  left: 0; right: 0; bottom: 0;
  display: flex;
  gap: 8px;
  padding: 10px 14px max(12px, var(--safe-b, env(safe-area-inset-bottom, 0px)));
  padding-bottom: calc(12px + max(var(--safe-b, env(safe-area-inset-bottom, 0px)), var(--keyboard-inset, 0px)));
  background: rgba(251, 252, 251, .97);
  border-top: 1px solid var(--line);
}
.composer input {
  flex: 1;
  min-width: 0;
  border: 1px solid var(--line);
  border-radius: 12px;
  padding: 12px;
  font-size: 1rem;
  background: #fff;
  color: var(--ink);
}
#add-price { flex: 0 0 84px; }
.btn {
  border: 0;
  border-radius: 12px;
  background: var(--brand);
  color: #fff;
  font-size: .95rem;
  padding: 0 16px;
}
`,path:`styles.css`}}]},{tools:[{name:`set_meta`,arguments:{requestedCapabilities:[{connectionId:`pkg:ledger.spend`,capabilities:[`add-spend`,`week-total`],optional:!0,description:`记花销 · 记一笔与本周合计`}],themeColor:`#f4f7f5`,colorScheme:`light`}},{name:`update_create_plan`,arguments:{invokeActions:[{connectionId:`pkg:ledger.spend`,name:`add-spend`,label:`记一笔`},{connectionId:`pkg:ledger.spend`,name:`week-total`,label:`本周已记`}]}}]},{tools:[{name:`read_platform_example`,arguments:{id:`light-app-tests`}}]},{tools:[{name:`write_file`,path:`tests/ui.js`,contents:`pocketTest.run(async function () {
  pocketTest.expectText('#list', '牛奶')
  pocketTest.expectText('#list', '¥12')

  pocketTest.fill('#add-name', '面包')
  pocketTest.fill('#add-price', '8')
  pocketTest.click('.btn')
  pocketTest.expectText('#list', '面包')
  pocketTest.expectText('#list', '¥8')

  pocketTest.click('#list .row input[type="checkbox"]')
  await new Promise(function (r) { setTimeout(r, 400); })

  pocketTest.expectVisible('#week-total-box')
  pocketTest.expectText('#week-total', '¥20')
  pocketTest.expectInvoked({ connectionId: 'pkg:ledger.spend', name: 'add-spend', times: 1 })
})
`,arguments:{contents:`pocketTest.run(async function () {
  pocketTest.expectText('#list', '牛奶')
  pocketTest.expectText('#list', '¥12')

  pocketTest.fill('#add-name', '面包')
  pocketTest.fill('#add-price', '8')
  pocketTest.click('.btn')
  pocketTest.expectText('#list', '面包')
  pocketTest.expectText('#list', '¥8')

  pocketTest.click('#list .row input[type="checkbox"]')
  await new Promise(function (r) { setTimeout(r, 400); })

  pocketTest.expectVisible('#week-total-box')
  pocketTest.expectText('#week-total', '¥20')
  pocketTest.expectInvoked({ connectionId: 'pkg:ledger.spend', name: 'add-spend', times: 1 })
})
`,path:`tests/ui.js`}},{name:`write_file`,path:`tests/capability.fixtures.json`,contents:`{
  "fixtures": [
    {
      "connectionId": "pkg:ledger.spend",
      "name": "add-spend",
      "result": { "ok": true, "kind": "opened" }
    },
    {
      "connectionId": "pkg:ledger.spend",
      "name": "week-total",
      "result": {
        "ok": true,
        "kind": "result",
        "result": { "type": "data", "mimeType": "application/json", "json": { "total": 20 } }
      }
    }
  ]
}
`,arguments:{contents:`{
  "fixtures": [
    {
      "connectionId": "pkg:ledger.spend",
      "name": "add-spend",
      "result": { "ok": true, "kind": "opened" }
    },
    {
      "connectionId": "pkg:ledger.spend",
      "name": "week-total",
      "result": {
        "ok": true,
        "kind": "result",
        "result": { "type": "data", "mimeType": "application/json", "json": { "total": 20 } }
      }
    }
  ]
}
`,path:`tests/capability.fixtures.json`}}]},{tools:[{name:`check_preview`,arguments:{}}]},{tools:[{name:`run_tests`,arguments:{suite:`all`}}]},{tools:[{name:`update_create_plan`,arguments:{items:[{id:`items`,status:`done`},{id:`check`,status:`done`},{id:`week-total`,status:`done`},{id:`refresh`,status:`done`},{id:`offline`,status:`done`},{id:`seed`,status:`done`},{id:`push`,status:`done`},{id:`ask`,status:`done`}]}}]},{tools:[{name:`finish`,arguments:{summary:`购物清单做好了。底部两个小格加名称和价格，清单里已经有「牛奶 ¥12」；勾掉一行就算买好，带价格的会顺手记进记花销，记完顶上那块「这周在记花销里已记」会自己刷新。从别的应用切回来也会重新取一次合计。没装记花销时合计那块干脆不出现，清单照常勾。`,next_steps:[`删掉买好的行，只留没买的`,`没填价格的行标成待定`,`合计改成今天已记多少`]}}]}]},layoutIterate:{completions:[]},fill:{completions:[]},fillIterate:{completions:[]},promo:{edits:[],turns:[{elapsedMs:1298,model:`deepseek-flash`,finishReason:`tool_calls`,user:`做一个购物清单，自己就能用。勾掉带价格的一行后，推到记花销里记一笔；清单顶上显示记花销里本周已记的合计，回到清单时刷新。没装记花销时清单照常用，合计不显示，也不报错。先放一行「牛奶 12」。

【工作区提示】当前文件：index.html(462B), main.js(79B), styles.css(320B)；入口：index.html。
若只需问答/解释：用用户可见语言回答，然后 finish（summary 写结论），不要改文件。
若要改应用：用工具读写（定位优先 grep_file；需要上下文再 read，可带 offset；勿通读翻页；小改 edit_file；覆盖前须先 read；做成一条就勾完成，预览由宿主勾，全部完成或跳过再 finish）。空应用一轮做完可用的第一版（默认 index.html + styles.css + main.js，不要只写一份 HTML），不要先只做版面再停下来问。
单次模型输出上限约 768 tokens（含 write_file JSON）。超长文件拆模块，或 write_file append=true 续写；勿一次整文件灌满。

用户可见任务计划尚未写下。先写 plans/1.md（或 update_create_plan，至少两条能勾的步骤，加上名称/图标）。每个应用都要有目录图标，并设好图标颜色和背景色。用户发出要做的需求后再写应用文件。参数例 {"plan":["记一笔","看合计"],"name":"记花销","icon":{"id":"wallet","color":"#f0f5f2","background":"#0f766e"}}。

【用户可见语言】界面是 zh-CN。对人说的话（中间助手消息、问答、ask_user、finish.summary、set_meta.name、应用里的界面文案）跟用户这轮消息走；看不出时跟界面。调工具时不要旁白。工具名、JSON、代码仍按系统提示。`,promptTokens:28301,completionTokens:198,totalTokens:28499,cacheHitTokens:28160,cacheHitReported:!0,cacheMissTokens:141,cacheMissReported:!0,completionMs:null,completionMsReported:!1,toolCalls:[{name:`list_files`,arguments:`{}`},{name:`list_capabilities`,arguments:`{}`}],content:``},{elapsedMs:1089,model:`deepseek-flash`,finishReason:`tool_calls`,user:`做一个购物清单，自己就能用。勾掉带价格的一行后，推到记花销里记一笔；清单顶上显示记花销里本周已记的合计，回到清单时刷新。没装记花销时清单照常用，合计不显示，也不报错。先放一行「牛奶 12」。

【工作区提示】当前文件：index.html(462B), main.js(79B), styles.css(320B)；入口：index.html。
若只需问答/解释：用用户可见语言回答，然后 finish（summary 写结论），不要改文件。
若要改应用：用工具读写（定位优先 grep_file；需要上下文再 read，可带 offset；勿通读翻页；小改 edit_file；覆盖前须先 read；做成一条就勾完成，预览由宿主勾，全部完成或跳过再 finish）。空应用一轮做完可用的第一版（默认 index.html + styles.css + main.js，不要只写一份 HTML），不要先只做版面再停下来问。
单次模型输出上限约 768 tokens（含 write_file JSON）。超长文件拆模块，或 write_file append=true 续写；勿一次整文件灌满。

用户可见任务计划尚未写下。先写 plans/1.md（或 update_create_plan，至少两条能勾的步骤，加上名称/图标）。每个应用都要有目录图标，并设好图标颜色和背景色。用户发出要做的需求后再写应用文件。参数例 {"plan":["记一笔","看合计"],"name":"记花销","icon":{"id":"wallet","color":"#f0f5f2","background":"#0f766e"}}。

【用户可见语言】界面是 zh-CN。对人说的话（中间助手消息、问答、ask_user、finish.summary、set_meta.name、应用里的界面文案）跟用户这轮消息走；看不出时跟界面。调工具时不要旁白。工具名、JSON、代码仍按系统提示。`,promptTokens:28839,completionTokens:169,totalTokens:29008,cacheHitTokens:28416,cacheHitReported:!0,cacheMissTokens:423,cacheMissReported:!0,completionMs:null,completionMsReported:!1,toolCalls:[{name:`read_platform_example`,arguments:`{"id": "light-app-action-invoke"}`},{name:`read_file`,arguments:`{"path": "index.html"}`}],content:``},{elapsedMs:1184,model:`deepseek-flash`,finishReason:`tool_calls`,user:`做一个购物清单，自己就能用。勾掉带价格的一行后，推到记花销里记一笔；清单顶上显示记花销里本周已记的合计，回到清单时刷新。没装记花销时清单照常用，合计不显示，也不报错。先放一行「牛奶 12」。

【工作区提示】当前文件：index.html(462B), main.js(79B), styles.css(320B)；入口：index.html。
若只需问答/解释：用用户可见语言回答，然后 finish（summary 写结论），不要改文件。
若要改应用：用工具读写（定位优先 grep_file；需要上下文再 read，可带 offset；勿通读翻页；小改 edit_file；覆盖前须先 read；做成一条就勾完成，预览由宿主勾，全部完成或跳过再 finish）。空应用一轮做完可用的第一版（默认 index.html + styles.css + main.js，不要只写一份 HTML），不要先只做版面再停下来问。
单次模型输出上限约 768 tokens（含 write_file JSON）。超长文件拆模块，或 write_file append=true 续写；勿一次整文件灌满。

用户可见任务计划尚未写下。先写 plans/1.md（或 update_create_plan，至少两条能勾的步骤，加上名称/图标）。每个应用都要有目录图标，并设好图标颜色和背景色。用户发出要做的需求后再写应用文件。参数例 {"plan":["记一笔","看合计"],"name":"记花销","icon":{"id":"wallet","color":"#f0f5f2","background":"#0f766e"}}。

【用户可见语言】界面是 zh-CN。对人说的话（中间助手消息、问答、ask_user、finish.summary、set_meta.name、应用里的界面文案）跟用户这轮消息走；看不出时跟界面。调工具时不要旁白。工具名、JSON、代码仍按系统提示。`,promptTokens:30770,completionTokens:181,totalTokens:30951,cacheHitTokens:28928,cacheHitReported:!0,cacheMissTokens:1842,cacheMissReported:!0,completionMs:null,completionMsReported:!1,toolCalls:[{name:`search_icons`,arguments:`{"query": "shopping cart basket list"}`}],content:``},{elapsedMs:632,model:`deepseek-flash`,finishReason:`tool_calls`,user:`做一个购物清单，自己就能用。勾掉带价格的一行后，推到记花销里记一笔；清单顶上显示记花销里本周已记的合计，回到清单时刷新。没装记花销时清单照常用，合计不显示，也不报错。先放一行「牛奶 12」。

【工作区提示】当前文件：index.html(462B), main.js(79B), styles.css(320B)；入口：index.html。
若只需问答/解释：用用户可见语言回答，然后 finish（summary 写结论），不要改文件。
若要改应用：用工具读写（定位优先 grep_file；需要上下文再 read，可带 offset；勿通读翻页；小改 edit_file；覆盖前须先 read；做成一条就勾完成，预览由宿主勾，全部完成或跳过再 finish）。空应用一轮做完可用的第一版（默认 index.html + styles.css + main.js，不要只写一份 HTML），不要先只做版面再停下来问。
单次模型输出上限约 768 tokens（含 write_file JSON）。超长文件拆模块，或 write_file append=true 续写；勿一次整文件灌满。

用户可见任务计划尚未写下。先写 plans/1.md（或 update_create_plan，至少两条能勾的步骤，加上名称/图标）。每个应用都要有目录图标，并设好图标颜色和背景色。用户发出要做的需求后再写应用文件。参数例 {"plan":["记一笔","看合计"],"name":"记花销","icon":{"id":"wallet","color":"#f0f5f2","background":"#0f766e"}}。

【用户可见语言】界面是 zh-CN。对人说的话（中间助手消息、问答、ask_user、finish.summary、set_meta.name、应用里的界面文案）跟用户这轮消息走；看不出时跟界面。调工具时不要旁白。工具名、JSON、代码仍按系统提示。`,promptTokens:30995,completionTokens:52,totalTokens:31047,cacheHitTokens:30848,cacheHitReported:!0,cacheMissTokens:147,cacheMissReported:!0,completionMs:null,completionMsReported:!1,toolCalls:[{name:`search_icons`,arguments:`{"query": "cart"}`},{name:`list_icons`,arguments:`{}`}],content:``},{elapsedMs:2058,model:`deepseek-flash`,finishReason:`tool_calls`,user:`做一个购物清单，自己就能用。勾掉带价格的一行后，推到记花销里记一笔；清单顶上显示记花销里本周已记的合计，回到清单时刷新。没装记花销时清单照常用，合计不显示，也不报错。先放一行「牛奶 12」。

【工作区提示】当前文件：index.html(462B), main.js(79B), styles.css(320B)；入口：index.html。
若只需问答/解释：用用户可见语言回答，然后 finish（summary 写结论），不要改文件。
若要改应用：用工具读写（定位优先 grep_file；需要上下文再 read，可带 offset；勿通读翻页；小改 edit_file；覆盖前须先 read；做成一条就勾完成，预览由宿主勾，全部完成或跳过再 finish）。空应用一轮做完可用的第一版（默认 index.html + styles.css + main.js，不要只写一份 HTML），不要先只做版面再停下来问。
单次模型输出上限约 768 tokens（含 write_file JSON）。超长文件拆模块，或 write_file append=true 续写；勿一次整文件灌满。

用户可见任务计划尚未写下。先写 plans/1.md（或 update_create_plan，至少两条能勾的步骤，加上名称/图标）。每个应用都要有目录图标，并设好图标颜色和背景色。用户发出要做的需求后再写应用文件。参数例 {"plan":["记一笔","看合计"],"name":"记花销","icon":{"id":"wallet","color":"#f0f5f2","background":"#0f766e"}}。

【用户可见语言】界面是 zh-CN。对人说的话（中间助手消息、问答、ask_user、finish.summary、set_meta.name、应用里的界面文案）跟用户这轮消息走；看不出时跟界面。调工具时不要旁白。工具名、JSON、代码仍按系统提示。`,promptTokens:31444,completionTokens:553,totalTokens:31997,cacheHitTokens:30976,cacheHitReported:!0,cacheMissTokens:468,cacheMissReported:!0,completionMs:null,completionMsReported:!1,toolCalls:[{name:`update_create_plan`,arguments:`{"name": "购物清单", "description": "勾掉带价格的一项，就自动记进记花销；顶上显示本周已记合计。", "icon": {"id": "shopping-cart", "color": "#1d3a2d", "background": "#e8f0ec"}, "plan": ["列表显示「名称 · 价格」，可勾选", "勾掉带价格的一行就记一笔到记花销", "顶部显示本周已记合计，回到页面时刷新", "没装记花销时照常用，合计隐藏不报错", "先放一行「牛奶 12」"], "invokeActions": [{"connectionId": "pkg:ledger.spend", "name": "add-spend", "label": "记花销 · 记一笔"}, {"connectionId": "pkg:ledger.spend", "name": "week-total", "label": "记花销 · 本周已记"}], "groups": [{"id": "list", "title": "清单页", "kind": "region", "items": [{"id": "items", "label": "清单行显示名称和价格", "status": "todo"}, {"id": "check", "label": "勾掉一行", "status": "todo"}, {"id": "week-total", "label": "顶部显示本周已记合计", "status": "todo"}, {"id": "refresh", "label": "回到清单时刷新合计", "status": "todo"}, {"id": "offline", "label": "没装记花销时不显示合计、不报错", "status": "todo"}, {"id": "seed", "label": "先放一行「牛奶 12」", "status": "todo"}]}, {"id": "ledger", "title": "和记花销联动", "kind": "region", "items": [{"id": "push", "label": "勾掉带价格的行就记一笔", "status": "todo"}, {"id": "ask", "label": "向记花销问本周合计", "status": "todo"}]}]}`}],content:``},{elapsedMs:963,model:`deepseek-flash`,finishReason:`tool_calls`,user:`按这份计划开始做。
用户已经发出需求。立刻写应用文件，不要 ask_user 再确认计划或问要不要开始。
分组：[{"id":"list","title":"清单页","items":[{"id":"items","label":"清单行显示名称和价格","status":"todo"},{"id":"check","label":"勾掉一行","status":"todo"},{"id":"week-total","label":"顶部显示本周已记合计","status":"todo"},{"id":"refresh","label":"回到清单时刷新合计","status":"todo"},{"id":"offline","label":"没装记花销时不显示合计、不报错","status":"todo"},{"id":"seed","label":"先放一行「牛奶 12」","status":"todo"}]},{"id":"ledger","title":"和记花销联动","items":[{"id":"push","label":"勾掉带价格的行就记一笔","status":"todo"},{"id":"ask","label":"向记花销问本周合计","status":"todo"}]}]
名称：购物清单
简介：勾掉带价格的一项，就自动记进记花销；顶上显示本周已记合计。
图标：shopping-cart #1d3a2d / #e8f0ec
按工作区 plans 里当前任务计划正文做，不要把占位改成计划。

【已附平台示例】
下面是已选能力的代码参考正文。这些 id 不要再 read_platform_example。接线后 set_meta(requestedCapabilities)。

### light-app-action-invoke
// id=light-app-action-invoke · 调用已装轻应用动作
// sepzok.capability.invoke 打 pkg:/light:；须授权；计划项 + invokeActions；只 set_meta 不够；returnsResult 路线返回 result
// 来源：约束包 packVersion=2026.11.14.2

/**
 * Sepzok platform example: invoke an installed light-app action
 * Source of truth for Agent tool read_platform_example id=light-app-action-invoke
 * Runtime: sepzok.capability is injected when this app requested pkg: / light:
 * (paired gateway not required for those routes). User grant first.
 *
 * Studio Agent (not app JS):
 *   list_capabilities — match type:light-app; connectionId is pkg: or light:
 *   update_create_plan({
 *     invokeActions: [{ connectionId: 'pkg:notes', name: 'write', label: '记一笔' }],
 *     items: [{ label: '调用随手记的记一笔' }],
 *   })
 *   set_meta({
 *     requestedCapabilities: [{
 *       connectionId: 'pkg:notes',
 *       capabilities: ['write'],
 *       optional: true,
 *       description: '随手记 · 记一笔',
 *     }],
 *   })
 * Do not invent pkg ids. Host copies the 动作 chips from invokeActions.
 * Stream invoke is not used for light apps — oneshot invoke only.
 * 只 set_meta requestedCapabilities 不够；应用 JS 必须 sepzok.capability.invoke
 * （把 connectionId 写进代码，或先 listCapabilities 再 invoke）。finish 在写出
 * 写出调用之前会拦住。用户每加一条（语音和手动）都要 invoke；失败要提示用户，
 * 不要空 catch。
 *
 * 互联是增强，应用要能独立使用：对方没装（从没装过，或后来删了）时，应用照常
 * 打开、本应用的功能全部可用。做法：
 *   1. requestedCapabilities 里 pkg: / light: 的行都写 optional: true。打开时不
 *      弹授权，首次真正 invoke 才询问；对方没装时连授权都不会问。finish 会拦
 *      没标 optional 的行。
 *   2. 对方没装时 invoke 以 error.code === 'not_installed' reject。应用自己处理：
 *      联动的那块隐藏或弱化成一行轻提示，不弹错误、不重试、不红字。应用 JS 里
 *      必须出现对这个 code 的判断，finish 会拦。宿主对这个 code 不弹修复提示。
 *      注意 invoke 外面包一层时要把 err.code 带出去，下面的 invokeInstalledAction
 *      就是这样做的。
 *   3. 联动失败不能挡住本应用自己的动作：先完成本应用的事，再 invoke。
 *   4. 其它 code（对方没这个动作、没回应）是真故障，可以给一行提示。
 *
 * 返回值有两种，看 list_capabilities 里那条路线：
 *   returnsResult 不是 true（快捷操作 / 无 handler 的输入口）：
 *     { ok:true, kind:'opened' }，只是交接完成，不含对方的数据。
 *   returnsResult:true（对方带 handler 的输入口，见 light-app-action-provide）：
 *     { ok:true, kind:'result', result:{ type:'data', mimeType, json } }，
 *     result.json 就是对方当场回答的内容，拿来显示即可。想「向对方要数」用这种。
 * 查询路线的 requestedCapabilities.capabilities 写端口 id。对方没回应会 reject，
 * 要提示用户，不要拿缓存或默认值顶替。
 */
function hasSepzokCapability() {
  return typeof sepzok !== 'undefined' && sepzok.capability
}

async function invokeInstalledAction(connectionId, name, args) {
  if (!hasSepzokCapability()) {
    throw new Error('当前无 sepzok.capability（未授权或未注入）')
  }
  try {
    return await sepzok.capability.invoke(connectionId, name, {
      arguments: args || {},
    })
  } catch (err) {
    var msg = err instanceof Error ? err.message : String(err)
    var failure = new Error('调用已装动作失败：' + msg)
    failure.code = err && err.code
    throw failure
  }
}

// 本应用自己的动作先做完，联动是附带的；对方没装就当没这回事。
async function pushToPeer(connectionId, name, args) {
  try {
    await invokeInstalledAction(connectionId, name, args)
  } catch (err) {
    if (err.code === 'not_installed') return
    console.warn('联动失败', err)
  }
}

async function demoInvokeFirstLightApp() {
  if (!hasSepzokCapability()) {
    throw new Error('当前无 sepzok.capability')
  }
  var caps = await sepzok.capability.listCapabilities()
  var items = Array.isArray(caps) ? caps : caps && caps.capabilities
  if (!items || !items.length) {
    throw new Error('还没有已授权的已装动作')
  }
  var first = null
  for (var i = 0; i < items.length; i++) {
    var row = items[i]
    var id = row && (row.connectionId || row.id)
    if (typeof id === 'string' && (id.indexOf('pkg:') === 0 || id.indexOf('light:') === 0)) {
      first = row
      break
    }
  }
  if (!first) throw new Error('列表里没有 pkg: / light: 动作')
  return invokeInstalledAction(first.connectionId || first.id, first.name, {
    text: '买牛奶',
  })
}

async function askInstalledApp(connectionId, name, args) {
  var res = await invokeInstalledAction(connectionId, name, args)
  if (!res || res.kind !== 'result' || !res.result) {
    throw new Error('对方没有给出结果')
  }
  return res.result.json
}

async function showWeekTotal() {
  var box = document.querySelector('#week-total-box')
  try {
    var data = await askInstalledApp('pkg:ledger.spend', 'week-total', {})
    document.querySelector('#week-total').textContent = '¥' + data.total
    box.hidden = false
  } catch (err) {
    // 没装记花销：这块不出现，页面其余照常。
    box.hidden = true
    if (err.code !== 'not_installed') console.warn('查询合计失败', err)
  }
}

void demoInvokeFirstLightApp
void pushToPeer
void showWeekTotal

【工作区提示】当前文件：index.html(462B), main.js(79B), plans/1.md(715B), styles.css(320B)；入口：index.html。
计划在卡片上，还没确定。用户在改某一条：用 update_create_plan 改那一条（按 id），然后停，不要写应用文件。不要 ask_user 问要不要开始，宿主会按偏好自动开始做。还在讨论时不要主动问。
单次模型输出上限约 768 tokens（含 write_file JSON）。超长文件拆模块，或 write_file append=true 续写；勿一次整文件灌满。

当前任务计划是 plans/1.md。项：[{"id":"items","label":"清单行显示名称和价格","status":"todo"},{"id":"check","label":"勾掉一行","status":"todo"},{"id":"week-total","label":"顶部显示本周已记合计","status":"todo"},{"id":"refresh","label":"回到清单时刷新合计","status":"todo"},{"id":"offline","label":"没装记花销时不显示合计、不报错","status":"todo"},{"id":"seed","label":"先放一行「牛奶 12」","status":"todo"},{"id":"push","label":"勾掉带价格的行就记一笔","status":"todo"},{"id":"ask","label":"向记花销问本周合计","status":"todo"}]。
名称「购物清单」已有，用户要改再设。
图标 shopping-cart 已有，用户要改再设。
要调用的动作：记花销 · 记一笔；记花销 · 本周已记。计划里写成验收句，传 invokeActions，应用 JS 里必须 sepzok.capability.invoke。只 set_meta requestedCapabilities 不算做完。
点子、计划和代码已经有了。按用户消息里的用途、能力、联动、偏好改现有工作。不要 suggest_idea，不要整份推倒重来。
计划还没确定。用户在改某一条：用 update_create_plan 改那一条（按 id），然后停，不要写应用文件。不要 ask_user 问要不要开始，宿主会按偏好自动开始做。还在讨论时不要主动问。

【用户可见语言】界面是 zh-CN。对人说的话（中间助手消息、问答、ask_user、finish.summary、set_meta.name、应用里的界面文案）跟用户这轮消息走；看不出时跟界面。调工具时不要旁白。工具名、JSON、代码仍按系统提示。`,promptTokens:30344,completionTokens:194,totalTokens:30538,cacheHitTokens:27776,cacheHitReported:!0,cacheMissTokens:2568,cacheMissReported:!0,completionMs:null,completionMsReported:!1,toolCalls:[{name:`list_capabilities`,arguments:`{}`},{name:`list_files`,arguments:`{}`}],content:``},{elapsedMs:2303,model:`deepseek-flash`,finishReason:`tool_calls`,user:`按这份计划开始做。
用户已经发出需求。立刻写应用文件，不要 ask_user 再确认计划或问要不要开始。
分组：[{"id":"list","title":"清单页","items":[{"id":"items","label":"清单行显示名称和价格","status":"todo"},{"id":"check","label":"勾掉一行","status":"todo"},{"id":"week-total","label":"顶部显示本周已记合计","status":"todo"},{"id":"refresh","label":"回到清单时刷新合计","status":"todo"},{"id":"offline","label":"没装记花销时不显示合计、不报错","status":"todo"},{"id":"seed","label":"先放一行「牛奶 12」","status":"todo"}]},{"id":"ledger","title":"和记花销联动","items":[{"id":"push","label":"勾掉带价格的行就记一笔","status":"todo"},{"id":"ask","label":"向记花销问本周合计","status":"todo"}]}]
名称：购物清单
简介：勾掉带价格的一项，就自动记进记花销；顶上显示本周已记合计。
图标：shopping-cart #1d3a2d / #e8f0ec
按工作区 plans 里当前任务计划正文做，不要把占位改成计划。

【已附平台示例】
下面是已选能力的代码参考正文。这些 id 不要再 read_platform_example。接线后 set_meta(requestedCapabilities)。

### light-app-action-invoke
// id=light-app-action-invoke · 调用已装轻应用动作
// sepzok.capability.invoke 打 pkg:/light:；须授权；计划项 + invokeActions；只 set_meta 不够；returnsResult 路线返回 result
// 来源：约束包 packVersion=2026.11.14.2

/**
 * Sepzok platform example: invoke an installed light-app action
 * Source of truth for Agent tool read_platform_example id=light-app-action-invoke
 * Runtime: sepzok.capability is injected when this app requested pkg: / light:
 * (paired gateway not required for those routes). User grant first.
 *
 * Studio Agent (not app JS):
 *   list_capabilities — match type:light-app; connectionId is pkg: or light:
 *   update_create_plan({
 *     invokeActions: [{ connectionId: 'pkg:notes', name: 'write', label: '记一笔' }],
 *     items: [{ label: '调用随手记的记一笔' }],
 *   })
 *   set_meta({
 *     requestedCapabilities: [{
 *       connectionId: 'pkg:notes',
 *       capabilities: ['write'],
 *       optional: true,
 *       description: '随手记 · 记一笔',
 *     }],
 *   })
 * Do not invent pkg ids. Host copies the 动作 chips from invokeActions.
 * Stream invoke is not used for light apps — oneshot invoke only.
 * 只 set_meta requestedCapabilities 不够；应用 JS 必须 sepzok.capability.invoke
 * （把 connectionId 写进代码，或先 listCapabilities 再 invoke）。finish 在写出
 * 写出调用之前会拦住。用户每加一条（语音和手动）都要 invoke；失败要提示用户，
 * 不要空 catch。
 *
 * 互联是增强，应用要能独立使用：对方没装（从没装过，或后来删了）时，应用照常
 * 打开、本应用的功能全部可用。做法：
 *   1. requestedCapabilities 里 pkg: / light: 的行都写 optional: true。打开时不
 *      弹授权，首次真正 invoke 才询问；对方没装时连授权都不会问。finish 会拦
 *      没标 optional 的行。
 *   2. 对方没装时 invoke 以 error.code === 'not_installed' reject。应用自己处理：
 *      联动的那块隐藏或弱化成一行轻提示，不弹错误、不重试、不红字。应用 JS 里
 *      必须出现对这个 code 的判断，finish 会拦。宿主对这个 code 不弹修复提示。
 *      注意 invoke 外面包一层时要把 err.code 带出去，下面的 invokeInstalledAction
 *      就是这样做的。
 *   3. 联动失败不能挡住本应用自己的动作：先完成本应用的事，再 invoke。
 *   4. 其它 code（对方没这个动作、没回应）是真故障，可以给一行提示。
 *
 * 返回值有两种，看 list_capabilities 里那条路线：
 *   returnsResult 不是 true（快捷操作 / 无 handler 的输入口）：
 *     { ok:true, kind:'opened' }，只是交接完成，不含对方的数据。
 *   returnsResult:true（对方带 handler 的输入口，见 light-app-action-provide）：
 *     { ok:true, kind:'result', result:{ type:'data', mimeType, json } }，
 *     result.json 就是对方当场回答的内容，拿来显示即可。想「向对方要数」用这种。
 * 查询路线的 requestedCapabilities.capabilities 写端口 id。对方没回应会 reject，
 * 要提示用户，不要拿缓存或默认值顶替。
 */
function hasSepzokCapability() {
  return typeof sepzok !== 'undefined' && sepzok.capability
}

async function invokeInstalledAction(connectionId, name, args) {
  if (!hasSepzokCapability()) {
    throw new Error('当前无 sepzok.capability（未授权或未注入）')
  }
  try {
    return await sepzok.capability.invoke(connectionId, name, {
      arguments: args || {},
    })
  } catch (err) {
    var msg = err instanceof Error ? err.message : String(err)
    var failure = new Error('调用已装动作失败：' + msg)
    failure.code = err && err.code
    throw failure
  }
}

// 本应用自己的动作先做完，联动是附带的；对方没装就当没这回事。
async function pushToPeer(connectionId, name, args) {
  try {
    await invokeInstalledAction(connectionId, name, args)
  } catch (err) {
    if (err.code === 'not_installed') return
    console.warn('联动失败', err)
  }
}

async function demoInvokeFirstLightApp() {
  if (!hasSepzokCapability()) {
    throw new Error('当前无 sepzok.capability')
  }
  var caps = await sepzok.capability.listCapabilities()
  var items = Array.isArray(caps) ? caps : caps && caps.capabilities
  if (!items || !items.length) {
    throw new Error('还没有已授权的已装动作')
  }
  var first = null
  for (var i = 0; i < items.length; i++) {
    var row = items[i]
    var id = row && (row.connectionId || row.id)
    if (typeof id === 'string' && (id.indexOf('pkg:') === 0 || id.indexOf('light:') === 0)) {
      first = row
      break
    }
  }
  if (!first) throw new Error('列表里没有 pkg: / light: 动作')
  return invokeInstalledAction(first.connectionId || first.id, first.name, {
    text: '买牛奶',
  })
}

async function askInstalledApp(connectionId, name, args) {
  var res = await invokeInstalledAction(connectionId, name, args)
  if (!res || res.kind !== 'result' || !res.result) {
    throw new Error('对方没有给出结果')
  }
  return res.result.json
}

async function showWeekTotal() {
  var box = document.querySelector('#week-total-box')
  try {
    var data = await askInstalledApp('pkg:ledger.spend', 'week-total', {})
    document.querySelector('#week-total').textContent = '¥' + data.total
    box.hidden = false
  } catch (err) {
    // 没装记花销：这块不出现，页面其余照常。
    box.hidden = true
    if (err.code !== 'not_installed') console.warn('查询合计失败', err)
  }
}

void demoInvokeFirstLightApp
void pushToPeer
void showWeekTotal

【工作区提示】当前文件：index.html(462B), main.js(79B), plans/1.md(715B), styles.css(320B)；入口：index.html。
计划在卡片上，还没确定。用户在改某一条：用 update_create_plan 改那一条（按 id），然后停，不要写应用文件。不要 ask_user 问要不要开始，宿主会按偏好自动开始做。还在讨论时不要主动问。
单次模型输出上限约 768 tokens（含 write_file JSON）。超长文件拆模块，或 write_file append=true 续写；勿一次整文件灌满。

当前任务计划是 plans/1.md。项：[{"id":"items","label":"清单行显示名称和价格","status":"todo"},{"id":"check","label":"勾掉一行","status":"todo"},{"id":"week-total","label":"顶部显示本周已记合计","status":"todo"},{"id":"refresh","label":"回到清单时刷新合计","status":"todo"},{"id":"offline","label":"没装记花销时不显示合计、不报错","status":"todo"},{"id":"seed","label":"先放一行「牛奶 12」","status":"todo"},{"id":"push","label":"勾掉带价格的行就记一笔","status":"todo"},{"id":"ask","label":"向记花销问本周合计","status":"todo"}]。
名称「购物清单」已有，用户要改再设。
图标 shopping-cart 已有，用户要改再设。
要调用的动作：记花销 · 记一笔；记花销 · 本周已记。计划里写成验收句，传 invokeActions，应用 JS 里必须 sepzok.capability.invoke。只 set_meta requestedCapabilities 不算做完。
点子、计划和代码已经有了。按用户消息里的用途、能力、联动、偏好改现有工作。不要 suggest_idea，不要整份推倒重来。
计划还没确定。用户在改某一条：用 update_create_plan 改那一条（按 id），然后停，不要写应用文件。不要 ask_user 问要不要开始，宿主会按偏好自动开始做。还在讨论时不要主动问。

【用户可见语言】界面是 zh-CN。对人说的话（中间助手消息、问答、ask_user、finish.summary、set_meta.name、应用里的界面文案）跟用户这轮消息走；看不出时跟界面。调工具时不要旁白。工具名、JSON、代码仍按系统提示。`,promptTokens:30888,completionTokens:553,totalTokens:31441,cacheHitTokens:30464,cacheHitReported:!0,cacheMissTokens:424,cacheMissReported:!0,completionMs:null,completionMsReported:!1,toolCalls:[{name:`write_file`,arguments:`{"path": "index.html", "contents": "<!DOCTYPE html>\\n<html lang=\\"zh-CN\\">\\n<head>\\n<meta charset=\\"UTF-8\\" />\\n<meta name=\\"viewport\\" content=\\"width=device-width, initial-scale=1, viewport-fit=cover, interactive-widget=resizes-content\\" />\\n<title>购物清单</title>\\n<link rel=\\"stylesheet\\" href=\\"./styles.css\\" />\\n</head>\\n<body>\\n  <header class=\\"topbar\\">\\n    <h1>购物清单</h1>\\n    <p id=\\"week-total-box\\" class=\\"week\\" hidden>这周在记花销里已记 <strong id=\\"week-total\\">¥0</strong></p>\\n  </header>\\n\\n  <main class=\\"wrap\\">\\n    <ul id=\\"list\\" class=\\"list\\"></ul>\\n    <p id=\\"hint\\" class=\\"hint\\"></p>\\n  </main>\\n\\n  <form id=\\"add-form\\" class=\\"composer\\">\\n    <input id=\\"add-name\\" type=\\"text\\" placeholder=\\"买什么\\" autocomplete=\\"off\\" />\\n    <input id=\\"add-price\\" type=\\"text\\" inputmode=\\"decimal\\" placeholder=\\"价格\\" autocomplete=\\"off\\" />\\n    <button type=\\"submit\\" class=\\"btn\\">加一行</button>\\n  </form>\\n\\n  <script src=\\"./main.js\\"><\/script>\\n</body>\\n</html>\\n"}`}],content:``},{elapsedMs:756,model:`deepseek-flash`,finishReason:`tool_calls`,user:`按这份计划开始做。
用户已经发出需求。立刻写应用文件，不要 ask_user 再确认计划或问要不要开始。
分组：[{"id":"list","title":"清单页","items":[{"id":"items","label":"清单行显示名称和价格","status":"todo"},{"id":"check","label":"勾掉一行","status":"todo"},{"id":"week-total","label":"顶部显示本周已记合计","status":"todo"},{"id":"refresh","label":"回到清单时刷新合计","status":"todo"},{"id":"offline","label":"没装记花销时不显示合计、不报错","status":"todo"},{"id":"seed","label":"先放一行「牛奶 12」","status":"todo"}]},{"id":"ledger","title":"和记花销联动","items":[{"id":"push","label":"勾掉带价格的行就记一笔","status":"todo"},{"id":"ask","label":"向记花销问本周合计","status":"todo"}]}]
名称：购物清单
简介：勾掉带价格的一项，就自动记进记花销；顶上显示本周已记合计。
图标：shopping-cart #1d3a2d / #e8f0ec
按工作区 plans 里当前任务计划正文做，不要把占位改成计划。

【已附平台示例】
下面是已选能力的代码参考正文。这些 id 不要再 read_platform_example。接线后 set_meta(requestedCapabilities)。

### light-app-action-invoke
// id=light-app-action-invoke · 调用已装轻应用动作
// sepzok.capability.invoke 打 pkg:/light:；须授权；计划项 + invokeActions；只 set_meta 不够；returnsResult 路线返回 result
// 来源：约束包 packVersion=2026.11.14.2

/**
 * Sepzok platform example: invoke an installed light-app action
 * Source of truth for Agent tool read_platform_example id=light-app-action-invoke
 * Runtime: sepzok.capability is injected when this app requested pkg: / light:
 * (paired gateway not required for those routes). User grant first.
 *
 * Studio Agent (not app JS):
 *   list_capabilities — match type:light-app; connectionId is pkg: or light:
 *   update_create_plan({
 *     invokeActions: [{ connectionId: 'pkg:notes', name: 'write', label: '记一笔' }],
 *     items: [{ label: '调用随手记的记一笔' }],
 *   })
 *   set_meta({
 *     requestedCapabilities: [{
 *       connectionId: 'pkg:notes',
 *       capabilities: ['write'],
 *       optional: true,
 *       description: '随手记 · 记一笔',
 *     }],
 *   })
 * Do not invent pkg ids. Host copies the 动作 chips from invokeActions.
 * Stream invoke is not used for light apps — oneshot invoke only.
 * 只 set_meta requestedCapabilities 不够；应用 JS 必须 sepzok.capability.invoke
 * （把 connectionId 写进代码，或先 listCapabilities 再 invoke）。finish 在写出
 * 写出调用之前会拦住。用户每加一条（语音和手动）都要 invoke；失败要提示用户，
 * 不要空 catch。
 *
 * 互联是增强，应用要能独立使用：对方没装（从没装过，或后来删了）时，应用照常
 * 打开、本应用的功能全部可用。做法：
 *   1. requestedCapabilities 里 pkg: / light: 的行都写 optional: true。打开时不
 *      弹授权，首次真正 invoke 才询问；对方没装时连授权都不会问。finish 会拦
 *      没标 optional 的行。
 *   2. 对方没装时 invoke 以 error.code === 'not_installed' reject。应用自己处理：
 *      联动的那块隐藏或弱化成一行轻提示，不弹错误、不重试、不红字。应用 JS 里
 *      必须出现对这个 code 的判断，finish 会拦。宿主对这个 code 不弹修复提示。
 *      注意 invoke 外面包一层时要把 err.code 带出去，下面的 invokeInstalledAction
 *      就是这样做的。
 *   3. 联动失败不能挡住本应用自己的动作：先完成本应用的事，再 invoke。
 *   4. 其它 code（对方没这个动作、没回应）是真故障，可以给一行提示。
 *
 * 返回值有两种，看 list_capabilities 里那条路线：
 *   returnsResult 不是 true（快捷操作 / 无 handler 的输入口）：
 *     { ok:true, kind:'opened' }，只是交接完成，不含对方的数据。
 *   returnsResult:true（对方带 handler 的输入口，见 light-app-action-provide）：
 *     { ok:true, kind:'result', result:{ type:'data', mimeType, json } }，
 *     result.json 就是对方当场回答的内容，拿来显示即可。想「向对方要数」用这种。
 * 查询路线的 requestedCapabilities.capabilities 写端口 id。对方没回应会 reject，
 * 要提示用户，不要拿缓存或默认值顶替。
 */
function hasSepzokCapability() {
  return typeof sepzok !== 'undefined' && sepzok.capability
}

async function invokeInstalledAction(connectionId, name, args) {
  if (!hasSepzokCapability()) {
    throw new Error('当前无 sepzok.capability（未授权或未注入）')
  }
  try {
    return await sepzok.capability.invoke(connectionId, name, {
      arguments: args || {},
    })
  } catch (err) {
    var msg = err instanceof Error ? err.message : String(err)
    var failure = new Error('调用已装动作失败：' + msg)
    failure.code = err && err.code
    throw failure
  }
}

// 本应用自己的动作先做完，联动是附带的；对方没装就当没这回事。
async function pushToPeer(connectionId, name, args) {
  try {
    await invokeInstalledAction(connectionId, name, args)
  } catch (err) {
    if (err.code === 'not_installed') return
    console.warn('联动失败', err)
  }
}

async function demoInvokeFirstLightApp() {
  if (!hasSepzokCapability()) {
    throw new Error('当前无 sepzok.capability')
  }
  var caps = await sepzok.capability.listCapabilities()
  var items = Array.isArray(caps) ? caps : caps && caps.capabilities
  if (!items || !items.length) {
    throw new Error('还没有已授权的已装动作')
  }
  var first = null
  for (var i = 0; i < items.length; i++) {
    var row = items[i]
    var id = row && (row.connectionId || row.id)
    if (typeof id === 'string' && (id.indexOf('pkg:') === 0 || id.indexOf('light:') === 0)) {
      first = row
      break
    }
  }
  if (!first) throw new Error('列表里没有 pkg: / light: 动作')
  return invokeInstalledAction(first.connectionId || first.id, first.name, {
    text: '买牛奶',
  })
}

async function askInstalledApp(connectionId, name, args) {
  var res = await invokeInstalledAction(connectionId, name, args)
  if (!res || res.kind !== 'result' || !res.result) {
    throw new Error('对方没有给出结果')
  }
  return res.result.json
}

async function showWeekTotal() {
  var box = document.querySelector('#week-total-box')
  try {
    var data = await askInstalledApp('pkg:ledger.spend', 'week-total', {})
    document.querySelector('#week-total').textContent = '¥' + data.total
    box.hidden = false
  } catch (err) {
    // 没装记花销：这块不出现，页面其余照常。
    box.hidden = true
    if (err.code !== 'not_installed') console.warn('查询合计失败', err)
  }
}

void demoInvokeFirstLightApp
void pushToPeer
void showWeekTotal

【工作区提示】当前文件：index.html(462B), main.js(79B), plans/1.md(715B), styles.css(320B)；入口：index.html。
计划在卡片上，还没确定。用户在改某一条：用 update_create_plan 改那一条（按 id），然后停，不要写应用文件。不要 ask_user 问要不要开始，宿主会按偏好自动开始做。还在讨论时不要主动问。
单次模型输出上限约 768 tokens（含 write_file JSON）。超长文件拆模块，或 write_file append=true 续写；勿一次整文件灌满。

当前任务计划是 plans/1.md。项：[{"id":"items","label":"清单行显示名称和价格","status":"todo"},{"id":"check","label":"勾掉一行","status":"todo"},{"id":"week-total","label":"顶部显示本周已记合计","status":"todo"},{"id":"refresh","label":"回到清单时刷新合计","status":"todo"},{"id":"offline","label":"没装记花销时不显示合计、不报错","status":"todo"},{"id":"seed","label":"先放一行「牛奶 12」","status":"todo"},{"id":"push","label":"勾掉带价格的行就记一笔","status":"todo"},{"id":"ask","label":"向记花销问本周合计","status":"todo"}]。
名称「购物清单」已有，用户要改再设。
图标 shopping-cart 已有，用户要改再设。
要调用的动作：记花销 · 记一笔；记花销 · 本周已记。计划里写成验收句，传 invokeActions，应用 JS 里必须 sepzok.capability.invoke。只 set_meta requestedCapabilities 不算做完。
点子、计划和代码已经有了。按用户消息里的用途、能力、联动、偏好改现有工作。不要 suggest_idea，不要整份推倒重来。
计划还没确定。用户在改某一条：用 update_create_plan 改那一条（按 id），然后停，不要写应用文件。不要 ask_user 问要不要开始，宿主会按偏好自动开始做。还在讨论时不要主动问。

【用户可见语言】界面是 zh-CN。对人说的话（中间助手消息、问答、ask_user、finish.summary、set_meta.name、应用里的界面文案）跟用户这轮消息走；看不出时跟界面。调工具时不要旁白。工具名、JSON、代码仍按系统提示。`,promptTokens:31486,completionTokens:90,totalTokens:31576,cacheHitTokens:31232,cacheHitReported:!0,cacheMissTokens:254,cacheMissReported:!0,completionMs:null,completionMsReported:!1,toolCalls:[{name:`read_file`,arguments:`{"path": "main.js"}`},{name:`read_file`,arguments:`{"path": "styles.css"}`}],content:``},{elapsedMs:2873,model:`deepseek-flash`,finishReason:`length`,user:`按这份计划开始做。
用户已经发出需求。立刻写应用文件，不要 ask_user 再确认计划或问要不要开始。
分组：[{"id":"list","title":"清单页","items":[{"id":"items","label":"清单行显示名称和价格","status":"todo"},{"id":"check","label":"勾掉一行","status":"todo"},{"id":"week-total","label":"顶部显示本周已记合计","status":"todo"},{"id":"refresh","label":"回到清单时刷新合计","status":"todo"},{"id":"offline","label":"没装记花销时不显示合计、不报错","status":"todo"},{"id":"seed","label":"先放一行「牛奶 12」","status":"todo"}]},{"id":"ledger","title":"和记花销联动","items":[{"id":"push","label":"勾掉带价格的行就记一笔","status":"todo"},{"id":"ask","label":"向记花销问本周合计","status":"todo"}]}]
名称：购物清单
简介：勾掉带价格的一项，就自动记进记花销；顶上显示本周已记合计。
图标：shopping-cart #1d3a2d / #e8f0ec
按工作区 plans 里当前任务计划正文做，不要把占位改成计划。

【已附平台示例】
下面是已选能力的代码参考正文。这些 id 不要再 read_platform_example。接线后 set_meta(requestedCapabilities)。

### light-app-action-invoke
// id=light-app-action-invoke · 调用已装轻应用动作
// sepzok.capability.invoke 打 pkg:/light:；须授权；计划项 + invokeActions；只 set_meta 不够；returnsResult 路线返回 result
// 来源：约束包 packVersion=2026.11.14.2

/**
 * Sepzok platform example: invoke an installed light-app action
 * Source of truth for Agent tool read_platform_example id=light-app-action-invoke
 * Runtime: sepzok.capability is injected when this app requested pkg: / light:
 * (paired gateway not required for those routes). User grant first.
 *
 * Studio Agent (not app JS):
 *   list_capabilities — match type:light-app; connectionId is pkg: or light:
 *   update_create_plan({
 *     invokeActions: [{ connectionId: 'pkg:notes', name: 'write', label: '记一笔' }],
 *     items: [{ label: '调用随手记的记一笔' }],
 *   })
 *   set_meta({
 *     requestedCapabilities: [{
 *       connectionId: 'pkg:notes',
 *       capabilities: ['write'],
 *       optional: true,
 *       description: '随手记 · 记一笔',
 *     }],
 *   })
 * Do not invent pkg ids. Host copies the 动作 chips from invokeActions.
 * Stream invoke is not used for light apps — oneshot invoke only.
 * 只 set_meta requestedCapabilities 不够；应用 JS 必须 sepzok.capability.invoke
 * （把 connectionId 写进代码，或先 listCapabilities 再 invoke）。finish 在写出
 * 写出调用之前会拦住。用户每加一条（语音和手动）都要 invoke；失败要提示用户，
 * 不要空 catch。
 *
 * 互联是增强，应用要能独立使用：对方没装（从没装过，或后来删了）时，应用照常
 * 打开、本应用的功能全部可用。做法：
 *   1. requestedCapabilities 里 pkg: / light: 的行都写 optional: true。打开时不
 *      弹授权，首次真正 invoke 才询问；对方没装时连授权都不会问。finish 会拦
 *      没标 optional 的行。
 *   2. 对方没装时 invoke 以 error.code === 'not_installed' reject。应用自己处理：
 *      联动的那块隐藏或弱化成一行轻提示，不弹错误、不重试、不红字。应用 JS 里
 *      必须出现对这个 code 的判断，finish 会拦。宿主对这个 code 不弹修复提示。
 *      注意 invoke 外面包一层时要把 err.code 带出去，下面的 invokeInstalledAction
 *      就是这样做的。
 *   3. 联动失败不能挡住本应用自己的动作：先完成本应用的事，再 invoke。
 *   4. 其它 code（对方没这个动作、没回应）是真故障，可以给一行提示。
 *
 * 返回值有两种，看 list_capabilities 里那条路线：
 *   returnsResult 不是 true（快捷操作 / 无 handler 的输入口）：
 *     { ok:true, kind:'opened' }，只是交接完成，不含对方的数据。
 *   returnsResult:true（对方带 handler 的输入口，见 light-app-action-provide）：
 *     { ok:true, kind:'result', result:{ type:'data', mimeType, json } }，
 *     result.json 就是对方当场回答的内容，拿来显示即可。想「向对方要数」用这种。
 * 查询路线的 requestedCapabilities.capabilities 写端口 id。对方没回应会 reject，
 * 要提示用户，不要拿缓存或默认值顶替。
 */
function hasSepzokCapability() {
  return typeof sepzok !== 'undefined' && sepzok.capability
}

async function invokeInstalledAction(connectionId, name, args) {
  if (!hasSepzokCapability()) {
    throw new Error('当前无 sepzok.capability（未授权或未注入）')
  }
  try {
    return await sepzok.capability.invoke(connectionId, name, {
      arguments: args || {},
    })
  } catch (err) {
    var msg = err instanceof Error ? err.message : String(err)
    var failure = new Error('调用已装动作失败：' + msg)
    failure.code = err && err.code
    throw failure
  }
}

// 本应用自己的动作先做完，联动是附带的；对方没装就当没这回事。
async function pushToPeer(connectionId, name, args) {
  try {
    await invokeInstalledAction(connectionId, name, args)
  } catch (err) {
    if (err.code === 'not_installed') return
    console.warn('联动失败', err)
  }
}

async function demoInvokeFirstLightApp() {
  if (!hasSepzokCapability()) {
    throw new Error('当前无 sepzok.capability')
  }
  var caps = await sepzok.capability.listCapabilities()
  var items = Array.isArray(caps) ? caps : caps && caps.capabilities
  if (!items || !items.length) {
    throw new Error('还没有已授权的已装动作')
  }
  var first = null
  for (var i = 0; i < items.length; i++) {
    var row = items[i]
    var id = row && (row.connectionId || row.id)
    if (typeof id === 'string' && (id.indexOf('pkg:') === 0 || id.indexOf('light:') === 0)) {
      first = row
      break
    }
  }
  if (!first) throw new Error('列表里没有 pkg: / light: 动作')
  return invokeInstalledAction(first.connectionId || first.id, first.name, {
    text: '买牛奶',
  })
}

async function askInstalledApp(connectionId, name, args) {
  var res = await invokeInstalledAction(connectionId, name, args)
  if (!res || res.kind !== 'result' || !res.result) {
    throw new Error('对方没有给出结果')
  }
  return res.result.json
}

async function showWeekTotal() {
  var box = document.querySelector('#week-total-box')
  try {
    var data = await askInstalledApp('pkg:ledger.spend', 'week-total', {})
    document.querySelector('#week-total').textContent = '¥' + data.total
    box.hidden = false
  } catch (err) {
    // 没装记花销：这块不出现，页面其余照常。
    box.hidden = true
    if (err.code !== 'not_installed') console.warn('查询合计失败', err)
  }
}

void demoInvokeFirstLightApp
void pushToPeer
void showWeekTotal

【工作区提示】当前文件：index.html(462B), main.js(79B), plans/1.md(715B), styles.css(320B)；入口：index.html。
计划在卡片上，还没确定。用户在改某一条：用 update_create_plan 改那一条（按 id），然后停，不要写应用文件。不要 ask_user 问要不要开始，宿主会按偏好自动开始做。还在讨论时不要主动问。
单次模型输出上限约 768 tokens（含 write_file JSON）。超长文件拆模块，或 write_file append=true 续写；勿一次整文件灌满。

当前任务计划是 plans/1.md。项：[{"id":"items","label":"清单行显示名称和价格","status":"todo"},{"id":"check","label":"勾掉一行","status":"todo"},{"id":"week-total","label":"顶部显示本周已记合计","status":"todo"},{"id":"refresh","label":"回到清单时刷新合计","status":"todo"},{"id":"offline","label":"没装记花销时不显示合计、不报错","status":"todo"},{"id":"seed","label":"先放一行「牛奶 12」","status":"todo"},{"id":"push","label":"勾掉带价格的行就记一笔","status":"todo"},{"id":"ask","label":"向记花销问本周合计","status":"todo"}]。
名称「购物清单」已有，用户要改再设。
图标 shopping-cart 已有，用户要改再设。
要调用的动作：记花销 · 记一笔；记花销 · 本周已记。计划里写成验收句，传 invokeActions，应用 JS 里必须 sepzok.capability.invoke。只 set_meta requestedCapabilities 不算做完。
点子、计划和代码已经有了。按用户消息里的用途、能力、联动、偏好改现有工作。不要 suggest_idea，不要整份推倒重来。
计划还没确定。用户在改某一条：用 update_create_plan 改那一条（按 id），然后停，不要写应用文件。不要 ask_user 问要不要开始，宿主会按偏好自动开始做。还在讨论时不要主动问。

【用户可见语言】界面是 zh-CN。对人说的话（中间助手消息、问答、ask_user、finish.summary、set_meta.name、应用里的界面文案）跟用户这轮消息走；看不出时跟界面。调工具时不要旁白。工具名、JSON、代码仍按系统提示。`,promptTokens:31807,completionTokens:768,totalTokens:32575,cacheHitTokens:31488,cacheHitReported:!0,cacheMissTokens:319,cacheMissReported:!0,completionMs:null,completionMsReported:!1,toolCalls:[{name:`write_file`,arguments:`{"path": "main.js", "contents": "const PREFIX = 'shopping-list-';\\nconst KEYS = { items: PREFIX + 'items' };\\nconst LEDGER = 'pkg:ledger.spend';\\nconst SEED = [{ name: '牛奶', price: 12 }];\\n\\nfunction byId(id) {\\n  return document.getElementById(id);\\n}\\nfunction load(key, fallback) {\\n  try {\\n    const raw = localStorage.getItem(key);\\n    return raw == null ? fallback : JSON.parse(raw);\\n  } catch (e) {\\n    return fallback;\\n  }\\n}\\nfunction save(key, value) {\\n  try {\\n`}],content:``},{elapsedMs:2314,model:`deepseek-flash`,finishReason:`tool_calls`,user:`上一轮模型输出因过长被截断。请勿再次整文件重写：优先 edit_file 局部修改，或按模块拆文件并多次 write_file（单次以能完整落地为准）；若已有部分文件，用 write_file append=true 续写，然后继续完成并 finish。`,promptTokens:32711,completionTokens:449,totalTokens:33160,cacheHitTokens:32512,cacheHitReported:!0,cacheMissTokens:199,cacheMissReported:!0,completionMs:null,completionMsReported:!1,toolCalls:[{name:`edit_file`,arguments:`{"path": "main.js", "old_string": "const el = document.getElementById('app');\\nconsole.log('Sepzok app ready', el);", "new_string": "ShopUI.init();"}`}],content:``},{elapsedMs:683,model:`deepseek-flash`,finishReason:`tool_calls`,user:`上一轮模型输出因过长被截断。请勿再次整文件重写：优先 edit_file 局部修改，或按模块拆文件并多次 write_file（单次以能完整落地为准）；若已有部分文件，用 write_file append=true 续写，然后继续完成并 finish。`,promptTokens:33205,completionTokens:84,totalTokens:33289,cacheHitTokens:33024,cacheHitReported:!0,cacheMissTokens:181,cacheMissReported:!0,completionMs:null,completionMsReported:!1,toolCalls:[{name:`write_file`,arguments:`{"contents": "ShopUI.init();\\n", "path": "main.js"}`}],content:``},{elapsedMs:1404,model:`deepseek-flash`,finishReason:`tool_calls`,user:`上一轮模型输出因过长被截断。请勿再次整文件重写：优先 edit_file 局部修改，或按模块拆文件并多次 write_file（单次以能完整落地为准）；若已有部分文件，用 write_file append=true 续写，然后继续完成并 finish。`,promptTokens:33494,completionTokens:244,totalTokens:33738,cacheHitTokens:33280,cacheHitReported:!0,cacheMissTokens:214,cacheMissReported:!0,completionMs:null,completionMsReported:!1,toolCalls:[{name:`write_file`,arguments:`{"contents": "var ShopStore = (function () {\\n  var KEY = 'shopping-list-items';\\n  var SEED = [{ name: '牛奶', price: 12 }];\\n\\n  function load() {\\n    try {\\n      var raw = localStorage.getItem(KEY);\\n      if (raw) {\\n        var list = JSON.parse(raw);\\n        if (Array.isArray(list)) return list;\\n      }\\n    } catch (e) {}\\n    var seeded = SEED.map(function (s, i) {\\n      return { id: 's' + i, name: s.name, price: s.price, done: false, pushed: false };\\n    });\\n    save(seeded);\\n    return seeded;\\n  }\\n\\n  function save(list) {\\n    try {\\n      localStorage.setItem(KEY, JSON.stringify(list));\\n    } catch (e) {}\\n  }\\n\\n  return { load: load, save: save };\\n})();\\n", "path": "store.js"}`}],content:`现在开始分模块写。`},{elapsedMs:1657,model:`deepseek-flash`,finishReason:`tool_calls`,user:`上一轮模型输出因过长被截断。请勿再次整文件重写：优先 edit_file 局部修改，或按模块拆文件并多次 write_file（单次以能完整落地为准）；若已有部分文件，用 write_file append=true 续写，然后继续完成并 finish。`,promptTokens:34176,completionTokens:460,totalTokens:34636,cacheHitTokens:33664,cacheHitReported:!0,cacheMissTokens:512,cacheMissReported:!0,completionMs:null,completionMsReported:!1,toolCalls:[{name:`write_file`,arguments:`{"contents": "var ShopLedger = (function () {\\n  var CONN = 'pkg:ledger.spend';\\n\\n  function hasBridge() {\\n    return typeof sepzok !== 'undefined' && sepzok.capability;\\n  }\\n\\n  function invoke(name, args) {\\n    if (!hasBridge()) {\\n      var err = new Error('没有可用联动');\\n      err.code = 'not_installed';\\n      return Promise.reject(err);\\n    }\\n    return Promise.resolve(sepzok.capability.invoke(CONN, name, { arguments: args || {} })).catch(function (e) {\\n      var fail = new Error('联动失败：' + (e && e.message ? e.message : e));\\n      fail.code = e && e.code;\\n      throw fail;\\n    });\\n  }\\n\\n  // 记一笔：勾掉带价格的行时推送。没装记花销时安静跳过。\\n  function pushSpend(item) {\\n    var text = item.name + ' ' + item.price;\\n    return invoke('add-spend', { text: text }).then(function () {\\n      return { ok: true };\\n    }).catch(function (e) {\\n      if (e.code === 'not_installed') return { ok: false, missing: true };\\n      return { ok: false, error: e };\\n    });\\n  }\\n\\n  // 问本周合计：result.json 里取总额。\\n  function weekTotal() {\\n    return invoke('week-total', { json: {} }).then(function (res) {\\n      if (!res || res.kind !== 'result' || !res.result) throw new Error('没有拿到合计');\\n      var data = res.result.json || {};\\n      var n = Number(data.total != null ? data.total : data.sum);\\n      return isFinite(n) ? n : 0;\\n    });\\n  }\\n\\n  return { pushSpend: pushSpend, weekTotal: weekTotal };\\n})();\\n", "path": "ledger.js"}`}],content:``},{elapsedMs:1855,model:`deepseek-flash`,finishReason:`tool_calls`,user:`上一轮模型输出因过长被截断。请勿再次整文件重写：优先 edit_file 局部修改，或按模块拆文件并多次 write_file（单次以能完整落地为准）；若已有部分文件，用 write_file append=true 续写，然后继续完成并 finish。`,promptTokens:35327,completionTokens:430,totalTokens:35757,cacheHitTokens:34560,cacheHitReported:!0,cacheMissTokens:767,cacheMissReported:!0,completionMs:null,completionMsReported:!1,toolCalls:[{name:`write_file`,arguments:`{"contents": "<!DOCTYPE html>\\n<html lang=\\"zh-CN\\">\\n<head>\\n<meta charset=\\"UTF-8\\" />\\n<meta name=\\"viewport\\" content=\\"width=device-width, initial-scale=1, viewport-fit=cover, interactive-widget=resizes-content\\" />\\n<title>购物清单</title>\\n<link rel=\\"stylesheet\\" href=\\"./styles.css\\" />\\n</head>\\n<body>\\n  <header class=\\"topbar\\">\\n    <h1>购物清单</h1>\\n    <p id=\\"week-total-box\\" class=\\"week\\" hidden>这周在记花销里已记 <strong id=\\"week-total\\">¥0</strong></p>\\n  </header>\\n\\n  <main class=\\"wrap\\">\\n    <ul id=\\"list\\" class=\\"list\\"></ul>\\n    <p id=\\"empty\\" class=\\"empty\\" hidden>清单空了，下面加一行吧。</p>\\n    <p id=\\"hint\\" class=\\"hint\\" hidden></p>\\n  </main>\\n\\n  <form id=\\"add-form\\" class=\\"composer\\">\\n    <input id=\\"add-name\\" type=\\"text\\" placeholder=\\"买什么\\" autocomplete=\\"off\\" />\\n    <input id=\\"add-price\\" type=\\"text\\" inputmode=\\"decimal\\" placeholder=\\"价格\\" autocomplete=\\"off\\" />\\n    <button type=\\"submit\\" class=\\"btn\\">加一行</button>\\n  </form>\\n\\n  <script src=\\"./store.js\\"><\/script>\\n  <script src=\\"./ledger.js\\"><\/script>\\n  <script src=\\"./ui.js\\"><\/script>\\n  <script src=\\"./main.js\\"><\/script>\\n</body>\\n</html>\\n", "path": "index.html"}`}],content:``},{elapsedMs:2623,model:`deepseek-flash`,finishReason:`length`,user:`上一轮模型输出因过长被截断。请勿再次整文件重写：优先 edit_file 局部修改，或按模块拆文件并多次 write_file（单次以能完整落地为准）；若已有部分文件，用 write_file append=true 续写，然后继续完成并 finish。`,promptTokens:36353,completionTokens:768,totalTokens:37121,cacheHitTokens:35712,cacheHitReported:!0,cacheMissTokens:641,cacheMissReported:!0,completionMs:null,completionMsReported:!1,toolCalls:[],content:``},{elapsedMs:2763,model:`deepseek-flash`,finishReason:`length`,user:`上一轮回复被截断了，请从断开处继续。`,promptTokens:36366,completionTokens:768,totalTokens:37134,cacheHitTokens:36096,cacheHitReported:!0,cacheMissTokens:270,cacheMissReported:!0,completionMs:null,completionMsReported:!1,toolCalls:[{name:`write_file`,arguments:`{"contents": "var ShopUI = (function () {\\n  var items = [];\\n  var hintTimer = null;\\n\\n  function byId(id) {\\n    return document.getElementById(id);\\n  }\\n\\n  function money(n) {\\n    var v = Math.round(Number(n) * 100) / 100;\\n    return '¥' + v;\\n  }\\n\\n  function showHint(text) {\\n    var el = byId('hint');\\n    el.textContent = text;\\n    el.hidden = false;\\n    if (hintTimer) clearTimeout(hintTimer);\\n    hintTimer = setTimeout(function () {\\n      el.hidden = true;\\n    }, 3000);\\n  }\\n\\n  function rowOf(item) {\\n    var li = document.createElement('li');\\n    li.className = 'row' + (item.done ? ' done' : '');\\n    li.setAttribute('data-id', item.id);\\n\\n    var label = document.createElement('label');\\n    label.className = 'tick';\\n    var box = document.createElement('input');\\n    box.type = 'checkbox';\\n    box.checked = !!item.done;\\n    box.addEventListener('change', function () {\\n      onTick(item, box.checked);\\n    });\\n    label.appendChild(box);\\n    li.appendChild(label);\\n\\n    var name = document.createElement('span');\\n    name.className = 'name';\\n    name.textContent = item.name;\\n    li.appendChild(name);\\n\\n    var price = document.createElement('span');\\n    price.className = 'price';\\n    price.textContent = item.price ? money(item.price) : '—';\\n    li.appendChild(price);\\n\\n    return li;\\n  }\\n\\n  function render() {\\n    var list = byId('list');\\n    list.innerHTML = '';\\n    items.forEach(function (it) {\\n      list.appendChild(rowOf(it));\\n    });\\n    byId('empty').hidden = items.length > 0;\\n  }\\n\\n  function persist() {\\n    ShopStore.save(items);\\n  }\\n\\n  function onTick(item, checked) {\\n    item.done = checked;\\n    persist();\\n    render();\\n    if (!checked) return;\\n    if (!item.price) {\\n      showHint('这行没填价格，只在本清单里打勾');\\n      return;\\n    }\\n    ShopLedger.pushSpend(item).then(function (res) {\\n      if (res && res.ok) {\\n        item.pushed = true;\\n        persist();\\n        showHint('已记进记花销：' + item.name + ' ' + money(item.price));\\n        return refreshTotal();\\n      }\\n      if (res && res.missing) return;\\n      showHint('没记上这一笔，稍后再勾一次');\\n    });\\n  }\\n\\n  function refreshTotal() {\\n    var box = byId('week-total-box');\\n    return ShopLedger.weekTotal().then(function (total) {\\n      byId('week-total').textContent = money(total);\\n      box.hidden = false;\\n    }).catch(function () {\\n      box.hidden = true;\\n    });\\n  }\\n\\n  function addRow(ev) {\\n    ev.preventDefault();\\n    var nameEl = byId('add-name');\\n    var priceEl = byId('add-price');\\n    var name = nameEl.value.trim();\\n    var raw = priceEl.value.replace(/[^0-9.]/g, '');\\n    var price = raw ? Number(raw) : 0;\\n    if (!name) {\\n      show`}],content:``},{elapsedMs:1247,model:`deepseek-flash`,finishReason:`tool_calls`,user:`上一轮回复被截断了，请从断开处继续。`,promptTokens:37362,completionTokens:335,totalTokens:37697,cacheHitTokens:36352,cacheHitReported:!0,cacheMissTokens:1010,cacheMissReported:!0,completionMs:null,completionMsReported:!1,toolCalls:[{name:`write_file`,arguments:`{"contents": "var ShopUI = (function () {\\n  var items = [];\\n  var hintTimer = null;\\n\\n  function byId(id) {\\n    return document.getElementById(id);\\n  }\\n\\n  function money(n) {\\n    var v = Math.round(Number(n) * 100) / 100;\\n    return '¥' + v;\\n  }\\n\\n  function showHint(text) {\\n    var el = byId('hint');\\n    el.textContent = text;\\n    el.hidden = false;\\n    if (hintTimer) clearTimeout(hintTimer);\\n    hintTimer = setTimeout(function () { el.hidden = true; }, 3000);\\n  }\\n\\n  function render() {\\n    var list = byId('list');\\n    list.innerHTML = '';\\n    items.forEach(function (it) { list.appendChild(rowOf(it)); });\\n    byId('empty').hidden = items.length > 0;\\n  }\\n\\n  function persist() {\\n    ShopStore.save(items);\\n  }\\n", "path": "ui.js"}`}],content:``},{elapsedMs:2948,model:`deepseek-flash`,finishReason:`tool_calls`,user:`上一轮回复被截断了，请从断开处继续。`,promptTokens:37722,completionTokens:730,totalTokens:38452,cacheHitTokens:37504,cacheHitReported:!0,cacheMissTokens:218,cacheMissReported:!0,completionMs:null,completionMsReported:!1,toolCalls:[{name:`write_file`,arguments:`{"contents": "var shopItems = [];\\nvar hintTimer = null;\\n\\nfunction byId(id) {\\n  return document.getElementById(id);\\n}\\n\\nfunction money(n) {\\n  var v = Math.round(Number(n) * 100) / 100;\\n  return '¥' + v;\\n}\\n\\nfunction persist() {\\n  ShopStore.save(shopItems);\\n}\\n\\nfunction showHint(text) {\\n  var el = byId('hint');\\n  el.textContent = text;\\n  el.hidden = false;\\n  if (hintTimer) clearTimeout(hintTimer);\\n  hintTimer = setTimeout(function () { el.hidden = true; }, 3000);\\n}\\n", "path": "ui.js"}`}],content:``},{elapsedMs:1158,model:`deepseek-flash`,finishReason:`tool_calls`,user:`上一轮回复被截断了，请从断开处继续。`,promptTokens:38829,completionTokens:317,totalTokens:39146,cacheHitTokens:38400,cacheHitReported:!0,cacheMissTokens:429,cacheMissReported:!0,completionMs:null,completionMsReported:!1,toolCalls:[{name:`write_file`,arguments:`{"append": true, "contents": "\\nfunction render() {\\n  var list = byId('list');\\n  list.innerHTML = '';\\n  shopItems.forEach(function (it) {\\n    list.appendChild(rowOf(it));\\n  });\\n  byId('empty').hidden = shopItems.length > 0;\\n}\\n\\nfunction rowOf(item) {\\n  var li = document.createElement('li');\\n  li.className = 'row' + (item.done ? ' done' : '');\\n  li.setAttribute('data-id', item.id);\\n\\n  var label = document.createElement('label');\\n  label.className = 'tick';\\n  var box = document.createElement('input');\\n  box.type = 'checkbox';\\n  box.checked = !!item.done;\\n  box.addEventListener('change', function () {\\n    onTick(item, box.checked);\\n  });\\n  label.appendChild(box);\\n  li.appendChild(label);\\n\\n  var name = document.createElement('span');\\n  name.className = 'name';\\n  name.textContent = item.name;\\n  li.appendChild(name);\\n\\n  var price = document.createElement('span');\\n  price.className = 'price';\\n  price.textContent = item.price ? money(item.price) : '—';\\n  li.appendChild(price);\\n\\n  return li;\\n}\\n", "path": "ui.js"}`}],content:``},{elapsedMs:1314,model:`deepseek-flash`,finishReason:`tool_calls`,user:`上一轮回复被截断了，请从断开处继续。`,promptTokens:39847,completionTokens:293,totalTokens:40140,cacheHitTokens:39040,cacheHitReported:!0,cacheMissTokens:807,cacheMissReported:!0,completionMs:null,completionMsReported:!1,toolCalls:[{name:`write_file`,arguments:`{"append": true, "contents": "\\nfunction refreshTotal() {\\n  var box = byId('week-total-box');\\n  return ShopLedger.weekTotal().then(function (total) {\\n    byId('week-total').textContent = money(total);\\n    box.hidden = false;\\n  }).catch(function () {\\n    box.hidden = true;\\n  });\\n}\\n\\nfunction onTick(item, checked) {\\n  item.done = checked;\\n  persist();\\n  render();\\n  if (!checked) return;\\n  if (!item.price) {\\n    showHint('这行没填价格，只在本清单打勾');\\n    return;\\n  }\\n  ShopLedger.pushSpend(item).then(function (res) {\\n    if (res && res.ok) {\\n      item.pushed = true;\\n      persist();\\n      showHint('已记进记花销：' + item.name + ' ' + money(item.price));\\n      return refreshTotal();\\n    }\\n    if (res && res.missing) return null;\\n    showHint('这一笔没记上，稍后再点一次');\\n    return null;\\n  });\\n}\\n", "path": "ui.js"}`}],content:``},{elapsedMs:1417,model:`deepseek-flash`,finishReason:`tool_calls`,user:`上一轮回复被截断了，请从断开处继续。`,promptTokens:41128,completionTokens:407,totalTokens:41535,cacheHitTokens:40064,cacheHitReported:!0,cacheMissTokens:1064,cacheMissReported:!0,completionMs:null,completionMsReported:!1,toolCalls:[{name:`write_file`,arguments:`{"append": true, "contents": "\\nfunction addRow(ev) {\\n  ev.preventDefault();\\n  var nameEl = byId('add-name');\\n  var priceEl = byId('add-price');\\n  var name = (nameEl.value || '').trim();\\n  var raw = (priceEl.value || '').replace(/[^0-9.]/g, '');\\n  var price = raw ? Number(raw) : 0;\\n  if (!name) {\\n    showHint('先写上买什么');\\n    nameEl.focus();\\n    return;\\n  }\\n  shopItems.push({\\n    id: 'n' + Date.now(),\\n    name: name,\\n    price: isFinite(price) ? price : 0,\\n    done: false,\\n    pushed: false\\n  });\\n  persist();\\n  render();\\n  nameEl.value = '';\\n  priceEl.value = '';\\n  nameEl.focus();\\n}\\n\\nvar ShopUI = {\\n  init: function () {\\n    shopItems = ShopStore.load();\\n    render();\\n    byId('add-form').addEventListener('submit', addRow);\\n    document.addEventListener('visibilitychange', function () {\\n      if (!document.hidden) refreshTotal();\\n    });\\n    window.addEventListener('pageshow', function () { refreshTotal(); });\\n    window.addEventListener('focus', function () { refreshTotal(); });\\n    refreshTotal();\\n  }\\n};\\n", "path": "ui.js"}`}],content:``},{elapsedMs:2174,model:`deepseek-flash`,finishReason:`tool_calls`,user:`上一轮回复被截断了，请从断开处继续。`,promptTokens:42877,completionTokens:524,totalTokens:43401,cacheHitTokens:41472,cacheHitReported:!0,cacheMissTokens:1405,cacheMissReported:!0,completionMs:null,completionMsReported:!1,toolCalls:[{name:`write_file`,arguments:`{"contents": ":root {\\n  --vvh: 100dvh;\\n  --vv-offset-top: 0px;\\n  --keyboard-inset: 0px;\\n  --ink: #1d2a24;\\n  --muted: #6a7a72;\\n  --line: #e2e9e4;\\n  --paper: #fbfcfb;\\n  --brand: #1d3a2d;\\n}\\n* { box-sizing: border-box; }\\nbody {\\n  margin: 0;\\n  font-family: system-ui, -apple-system, \\"PingFang SC\\", sans-serif;\\n  background: #f4f7f5;\\n  color: var(--ink);\\n  min-height: var(--vvh, 100dvh);\\n  padding-bottom: calc(96px + max(var(--safe-b, env(safe-area-inset-bottom, 0px)), var(--keyboard-inset, 0px)));\\n}\\n.topbar {\\n  position: sticky;\\n  top: 0;\\n  z-index: 5;\\n  padding: calc(14px + var(--safe-t, env(safe-area-inset-top, 0px))) 18px 12px;\\n  background: rgba(244, 247, 245, .94);\\n  backdrop-filter: blur(8px);\\n  border-bottom: 1px solid var(--line);\\n}\\nh1 { font-size: 1.25rem; margin: 0; }\\n.week { margin: 6px 0 0; font-size: .85rem; color: var(--muted); }\\n.week strong { color: var(--brand); font-size: 1rem; }\\n", "path": "styles.css"}`}],content:``},{elapsedMs:2151,model:`deepseek-flash`,finishReason:`tool_calls`,user:`上一轮回复被截断了，请从断开处继续。`,promptTokens:44020,completionTokens:594,totalTokens:44614,cacheHitTokens:43392,cacheHitReported:!0,cacheMissTokens:628,cacheMissReported:!0,completionMs:null,completionMsReported:!1,toolCalls:[{name:`write_file`,arguments:`{"append": true, "contents": ".wrap { padding: 14px 14px 0; }\\n.list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 8px; }\\n.row {\\n  display: flex;\\n  align-items: center;\\n  gap: 12px;\\n  background: var(--paper);\\n  border: 1px solid var(--line);\\n  border-radius: 14px;\\n  padding: 14px 16px;\\n  min-height: 56px;\\n}\\n.row.done { opacity: .55; }\\n.row.done .name { text-decoration: line-through; }\\n.tick { display: flex; align-items: center; }\\n.tick input { width: 22px; height: 22px; accent-color: var(--brand); margin: 0; }\\n.name { flex: 1; font-size: 1rem; word-break: normal; overflow-wrap: break-word; }\\n.price { font-variant-numeric: tabular-nums; color: var(--brand); font-weight: 600; }\\n.empty, .hint { font-size: .85rem; color: var(--muted); margin: 14px 4px 0; }\\n.composer {\\n  position: fixed;\\n  left: 0; right: 0; bottom: 0;\\n  display: flex;\\n  gap: 8px;\\n  padding: 10px 14px max(12px, var(--safe-b, env(safe-area-inset-bottom, 0px)));\\n  padding-bottom: calc(12px + max(var(--safe-b, env(safe-area-inset-bottom, 0px)), var(--keyboard-inset, 0px)));\\n  background: rgba(251, 252, 251, .97);\\n  border-top: 1px solid var(--line);\\n}\\n.composer input {\\n  flex: 1;\\n  min-width: 0;\\n  border: 1px solid var(--line);\\n  border-radius: 12px;\\n  padding: 12px;\\n  font-size: 1rem;\\n  background: #fff;\\n  color: var(--ink);\\n}\\n#add-price { flex: 0 0 84px; }\\n.btn {\\n  border: 0;\\n  border-radius: 12px;\\n  background: var(--brand);\\n  color: #fff;\\n  font-size: .95rem;\\n  padding: 0 16px;\\n}\\n", "path": "styles.css"}`}],content:``},{elapsedMs:1531,model:`deepseek-flash`,finishReason:`tool_calls`,user:`上一轮回复被截断了，请从断开处继续。`,promptTokens:45866,completionTokens:382,totalTokens:46248,cacheHitTokens:44544,cacheHitReported:!0,cacheMissTokens:1322,cacheMissReported:!0,completionMs:null,completionMsReported:!1,toolCalls:[{name:`set_meta`,arguments:`{"requestedCapabilities": [{"connectionId": "pkg:ledger.spend", "capabilities": ["add-spend", "week-total"], "optional": true, "description": "记花销 · 记一笔与本周合计"}], "themeColor": "#f4f7f5", "colorScheme": "light"}`},{name:`update_create_plan`,arguments:`{"invokeActions": [{"connectionId": "pkg:ledger.spend", "name": "add-spend", "label": "记一笔"}, {"connectionId": "pkg:ledger.spend", "name": "week-total", "label": "本周已记"}]}`}],content:``},{elapsedMs:1170,model:`deepseek-flash`,finishReason:`tool_calls`,user:`上一轮回复被截断了，请从断开处继续。`,promptTokens:46626,completionTokens:177,totalTokens:46803,cacheHitTokens:46208,cacheHitReported:!0,cacheMissTokens:418,cacheMissReported:!0,completionMs:null,completionMsReported:!1,toolCalls:[{name:`read_platform_example`,arguments:`{"id": "light-app-tests"}`}],content:``},{elapsedMs:2582,model:`deepseek-flash`,finishReason:`tool_calls`,user:`上一轮回复被截断了，请从断开处继续。`,promptTokens:47475,completionTokens:709,totalTokens:48184,cacheHitTokens:46720,cacheHitReported:!0,cacheMissTokens:755,cacheMissReported:!0,completionMs:null,completionMsReported:!1,toolCalls:[{name:`write_file`,arguments:`{"contents": "pocketTest.run(async function () {\\n  pocketTest.expectText('#list', '牛奶')\\n  pocketTest.expectText('#list', '¥12')\\n\\n  pocketTest.fill('#add-name', '面包')\\n  pocketTest.fill('#add-price', '8')\\n  pocketTest.click('.btn')\\n  pocketTest.expectText('#list', '面包')\\n  pocketTest.expectText('#list', '¥8')\\n\\n  pocketTest.click('#list .row input[type=\\"checkbox\\"]')\\n  await new Promise(function (r) { setTimeout(r, 400); })\\n\\n  pocketTest.expectVisible('#week-total-box')\\n  pocketTest.expectText('#week-total', '¥20')\\n  pocketTest.expectInvoked({ connectionId: 'pkg:ledger.spend', name: 'add-spend', times: 1 })\\n})\\n", "path": "tests/ui.js"}`},{name:`write_file`,arguments:`{"contents": "{\\n  \\"fixtures\\": [\\n    {\\n      \\"connectionId\\": \\"pkg:ledger.spend\\",\\n      \\"name\\": \\"add-spend\\",\\n      \\"result\\": { \\"ok\\": true, \\"kind\\": \\"opened\\" }\\n    },\\n    {\\n      \\"connectionId\\": \\"pkg:ledger.spend\\",\\n      \\"name\\": \\"week-total\\",\\n      \\"result\\": {\\n        \\"ok\\": true,\\n        \\"kind\\": \\"result\\",\\n        \\"result\\": { \\"type\\": \\"data\\", \\"mimeType\\": \\"application/json\\", \\"json\\": { \\"total\\": 20 } }\\n      }\\n    }\\n  ]\\n}\\n", "path": "tests/capability.fixtures.json"}`}],content:``},{elapsedMs:855,model:`deepseek-flash`,finishReason:`tool_calls`,user:`上一轮回复被截断了，请从断开处继续。`,promptTokens:48971,completionTokens:23,totalTokens:48994,cacheHitTokens:48128,cacheHitReported:!0,cacheMissTokens:843,cacheMissReported:!0,completionMs:null,completionMsReported:!1,toolCalls:[{name:`check_preview`,arguments:`{}`}],content:``},{elapsedMs:605,model:`deepseek-flash`,finishReason:`tool_calls`,user:`上一轮回复被截断了，请从断开处继续。`,promptTokens:49039,completionTokens:39,totalTokens:49078,cacheHitTokens:48896,cacheHitReported:!0,cacheMissTokens:143,cacheMissReported:!0,completionMs:null,completionMsReported:!1,toolCalls:[{name:`run_tests`,arguments:`{"suite": "all"}`}],content:``},{elapsedMs:1002,model:`deepseek-flash`,finishReason:`tool_calls`,user:`上一轮回复被截断了，请从断开处继续。`,promptTokens:49125,completionTokens:182,totalTokens:49307,cacheHitTokens:48896,cacheHitReported:!0,cacheMissTokens:229,cacheMissReported:!0,completionMs:null,completionMsReported:!1,toolCalls:[{name:`update_create_plan`,arguments:`{"items": [{"id": "items", "status": "done"}, {"id": "check", "status": "done"}, {"id": "week-total", "status": "done"}, {"id": "refresh", "status": "done"}, {"id": "offline", "status": "done"}, {"id": "seed", "status": "done"}, {"id": "push", "status": "done"}, {"id": "ask", "status": "done"}]}`}],content:``},{elapsedMs:1316,model:`deepseek-flash`,finishReason:`tool_calls`,user:`上一轮回复被截断了，请从断开处继续。`,promptTokens:49486,completionTokens:169,totalTokens:49655,cacheHitTokens:49280,cacheHitReported:!0,cacheMissTokens:206,cacheMissReported:!0,completionMs:null,completionMsReported:!1,toolCalls:[{name:`finish`,arguments:`{"summary": "购物清单做好了。底部两个小格加名称和价格，清单里已经有「牛奶 ¥12」；勾掉一行就算买好，带价格的会顺手记进记花销，记完顶上那块「这周在记花销里已记」会自己刷新。从别的应用切回来也会重新取一次合计。没装记花销时合计那块干脆不出现，清单照常勾。", "next_steps": ["删掉买好的行，只留没买的", "没填价格的行标成待定", "合计改成今天已记多少"]}`}],content:``}],totals:{turns:30,elapsedMs:47925,promptTokens:1134879,completionTokens:10842,totalTokens:1145721,cacheHitTokens:1116032,cacheMissTokens:18847},upstream:`https://api.deepseek.com/v1`,hostEnvironment:{lightApps:[{id:`promo-ledger`,name:`记花销`,packageKey:`ledger.spend`,quickActions:[{id:`add-spend`,label:`记一笔花销`,description:`别人送来一句「名字 金额」，按名字猜分类记成一笔`}],ports:[{id:`week-total`,direction:`input`,payloadType:`data`,mimeType:`application/json`,label:`本周已记`,handler:`ports/weekTotal.js`}]}]}}}})))()}n();export{t as default};