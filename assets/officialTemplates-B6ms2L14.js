import{r as e}from"./rolldown-runtime-BWaJ3C7D.js";import{n as t,r as n}from"./catalog-BF_9huku.js";import{n as r,t as i}from"./resolve-BoUz1tAk.js";import{r as a,t as o,u as s}from"./copy-Dlc-n7st.js";import{g as c,m as l,n as u,s as d,v as f}from"./taxonomyCore-CwBdgFBR.js";import{i as p}from"./runtime-D25At1yi.js";import"./appRestorePoint-D6bW2P8T.js";function m(e){let t=e.origin;return t?.type===`official-copy`||t?.type===`legacy-preset`?t.templateId:``}function h(e){return!e.archivedAt&&!!m(e)}function g(e,t){let n=m(e);if(!n)return!1;let r=t(n);return r?e.origin?.type===`legacy-preset`||e.origin?.type===`official-copy`&&e.origin.templateVersion!==r.version:!1}async function _(){return{getOfficialTemplate:t}}async function v(e,t){let n=t??await _();if(!h(e))return{status:`not-official`};let r=m(e),i=n.getOfficialTemplate(r);return i?.version&&s(r,i.version),g(e,n.getOfficialTemplate)?{status:`available`,remoteVersion:i?.version}:{status:`current`,remoteVersion:i?.version}}function y(e){let t=p()===`zh-CN`;if(e===`example`)return t?`示例`:`Example`;if(e===`platform`)return t?`平台`:`Platform`;if(e===`ai`)return`AI`;if(e===`slm`)return t?`本机短答`:`On-device`;if(e===`speech`)return t?`语音`:`Speech`;if(e===`notify`)return t?`提醒`:`Alerts`;if(e===`share`)return t?`分享`:`Share`;if(e===`device`)return t?`界面`:`Display`;if(e===`host`)return t?`能力`:`Capabilities`;if(e===`network`)return t?`局域网`:`LAN`;if(e===`home`)return t?`布局`:`Layout`;if(e===`skin`)return t?`外观`:`Look`;if(e===`scene`)return t?`场景`:`Scene`;let n=l(e);if(n)return t?n.zh:n.en;let r=d(e),i=f.find(e=>e.id===r);return i?t?i.titleZh:i.titleEn:e}function b(){return!1}function x(e){return e===`apps`?[`app`,`domain`]:e===`layouts`?[`home`]:e===`looks`?[`skin`]:[`scene`]}function S(e){if(!b())return[];let t=x(e.category),{sourceFilter:n}=e;return n===`cloud`?[]:i({includeHeavy:!0,kind:t}).filter(e=>e.source===`builtin`)}var C=[`example`,`ai`,`slm`,`speech`,`notify`,`share`,`device`,`host`,`network`,...u];function w(e){let t=e instanceof Set?e:new Set(e),n=[...t].filter(e=>!C.includes(e)).sort();return[...C.filter(e=>t.has(e)),...n]}var T=new Set([`demo-remind`,`demo-alert`,`demo-home-info`,`demo-wait-pet`]),E=new Set([`demo-mobile-safe`,`demo-orientation`,`demo-status-bar`,`demo-media-pick`,`demo-camera-preview`,`demo-activity-steps`,`demo-device-wake`,`demo-overlay-modal`,`demo-app-theme`]),D=new Set([`demo-share-receive`,`demo-share-send`,`demo-clipboard`]);function O(e){return e===`demo-translate`||e.startsWith(`demo-ai-`)?`ai`:e===`demo-decision`||e.startsWith(`demo-slm-`)||e.startsWith(`demo-reply-`)||e===`demo-mine-host-chat`?`slm`:e.startsWith(`demo-speech-`)||e===`demo-mine-host-dictation`?`speech`:T.has(e)?`notify`:D.has(e)||e.startsWith(`demo-share-`)?`share`:E.has(e)?`device`:e===`demo-lan-room`?`network`:`host`}function k(e){return e.source===`cloud`&&(e.kind==null||e.kind===`app`)&&e.shelfRole===`example`?`example`:e.source===`builtin`&&e.domain===`platform`?O(e.id):c(e.domain)}function A(e){let t=k(e);return t===`example`?c(e.domain):t}function j(e){let t=new Set;for(let n of e)t.add(k(n));return w(t)}function M(e){let t=new Map,n=[];for(let r of e){let e=k(r),i=t.get(e);i||(i=[],t.set(e,i),n.push(e)),i.push(r)}return w(n).map(e=>({group:e,items:t.get(e)}))}var N={"demo-action-invoke":{entry:`index.html`,files:{"index.html":`<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover, interactive-widget=resizes-content" />
  <meta name="color-scheme" content="light" />
  <title>调用记一条</title>
  <link rel="stylesheet" href="./styles.css" />
</head>
<body>
  <div class="app" id="app">
    <header class="mast">
      <div>
        <p class="brand">调用记一条</p>
        <p class="tagline">把这一句送到记一条</p>
      </div>
      <span class="pill" id="cap-pill" hidden>检测中</span>
    </header>
    <div class="banner" id="api-banner" hidden></div>
    <div class="toast" id="toast" role="status" aria-live="polite" hidden></div>
    <section class="route-card" id="route-card">
      <p class="route-kicker">去向</p>
      <h1 class="route-title">记一条</h1>
      <p class="route-lead" id="route-lead">写好后点送到记一条。</p>
    </section>
    <section class="compose">
      <label class="field-label" for="text">这一句</label>
      <textarea id="text" rows="4" maxlength="400" autocomplete="off" placeholder="例如：下午三点开会"></textarea>
      <button type="button" class="btn btn-primary btn-block" id="btn-send">送到记一条</button>
      <p class="result" id="out">还没有送出。</p>
    </section>
    <footer class="colophon">调用记一条 · 数据只在本机</footer>
  </div>
  <script src="./main.js"><\/script>
</body>
</html>
`,"main.js":`/**
 * 调用记一条 — builtin invoke: sepzok.capability.invoke oneshot
 * target: pkg:demo-action-provide / write
 * storage: sepzap-demo-action-invoke-
 */
var PREFIX = 'sepzap-demo-action-invoke-'
var KEYS = { text: PREFIX + 'text' }
var TARGET = { connectionId: 'pkg:demo-action-provide', capability: 'write' }

function byId(id) {
  return document.getElementById(id)
}

function loadJSON(key, fallback) {
  try {
    var raw = localStorage.getItem(key)
    if (raw == null) return fallback
    return JSON.parse(raw)
  } catch (e) {
    return fallback
  }
}

function saveJSON(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
    return true
  } catch (e) {
    toast('本地保存失败', 'error')
    return false
  }
}

var toastTimer = null
function toast(msg, kind) {
  var el = byId('toast')
  if (!el) return
  el.hidden = !msg
  el.textContent = msg || ''
  el.classList.remove('is-ok', 'is-err')
  if (kind === 'ok') el.classList.add('is-ok')
  else if (kind === 'error') el.classList.add('is-err')
  if (toastTimer) clearTimeout(toastTimer)
  if (msg) toastTimer = setTimeout(function () { el.hidden = true }, 2400)
}

function showBanner(msg) {
  var el = byId('api-banner')
  if (!el) return
  el.hidden = !msg
  el.textContent = msg || ''
}

function hasInvoke() {
  return (
    typeof sepzok !== 'undefined' &&
    sepzok.capability &&
    typeof sepzok.capability.invoke === 'function'
  )
}

function nextStepForError(err) {
  var raw = String((err && (err.message || err.code)) || err || '')
  var lower = raw.toLowerCase()
  if (/denied|grant|permission|权限|未授权/.test(lower)) {
    return '先允许调用「记一条」。'
  }
  if (/not.?found|missing|unavailable|unknown|找不到|未安装|没有/.test(lower)) {
    return '先把「记一条」加到应用库，并允许调用。'
  }
  return raw || '发送失败。'
}

function setRoute(ok, lead) {
  var pill = byId('cap-pill')
  var card = byId('route-card')
  byId('route-lead').textContent = lead
  if (ok) {
    if (pill) {
      pill.hidden = false
      pill.textContent = '可送达'
      pill.classList.add('is-ok')
      pill.classList.remove('is-err')
    }
    card.classList.add('is-ready')
    card.classList.remove('is-blocked')
  } else {
    if (pill) {
      pill.hidden = false
      pill.textContent = '未就绪'
      pill.classList.add('is-err')
      pill.classList.remove('is-ok')
    }
    card.classList.add('is-blocked')
    card.classList.remove('is-ready')
  }
}

function lookUpRoute() {
  if (!hasInvoke()) {
    showBanner('当前环境送不到其它应用。用安装版打开。')
    setRoute(false, '用安装版打开后，再把「记一条」加到应用库。')
    return Promise.resolve(false)
  }
  var list = sepzok.capability.listCapabilities
  if (typeof list !== 'function') {
    setRoute(true, '写好后点送到记一条。')
    return Promise.resolve(true)
  }
  return list().then(function (caps) {
    var rows = Array.isArray(caps) ? caps : caps && caps.capabilities
    if (!Array.isArray(rows)) rows = []
    var hit = rows.some(function (row) {
      var id = row && (row.connectionId || row.id || '')
      var name = row && (row.name || row.capability || '')
      return id === TARGET.connectionId && (!name || name === TARGET.capability)
    })
    if (hit) {
      setRoute(true, '写好后点送到记一条。对方会打开并收下这一句。')
      return true
    }
    setRoute(false, '先把「记一条」加到应用库，并允许调用。')
    return false
  }).catch(function () {
    setRoute(true, '写好后点送到记一条。')
    return true
  })
}

function watchRoute() {
  var tries = 0
  function tick() {
    lookUpRoute().then(function (ok) {
      if (ok || tries >= 24) return
      tries += 1
      setTimeout(tick, 400)
    })
  }
  tick()
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'visible') lookUpRoute()
  })
}

async function send() {
  var text = String(byId('text').value || '').trim()
  saveJSON(KEYS.text, byId('text').value)
  if (!text) {
    toast('先写一句', 'error')
    return
  }
  if (!hasInvoke()) {
    showBanner('当前环境送不到其它应用。用安装版打开。')
    byId('out').textContent = '当前环境送不到其它应用。'
    return
  }
  byId('btn-send').disabled = true
  byId('out').textContent = '正在送出…'
  try {
    await sepzok.capability.invoke(TARGET.connectionId, TARGET.capability, {
      text: text,
    })
    byId('out').textContent = '已送到记一条。'
    toast('已送出', 'ok')
  } catch (err) {
    var next = nextStepForError(err)
    byId('out').textContent = next
    toast(next, 'error')
  } finally {
    byId('btn-send').disabled = false
  }
}

var text = byId('text')
text.value = loadJSON(KEYS.text, '') || ''
text.addEventListener('input', function () {
  saveJSON(KEYS.text, text.value)
})
byId('btn-send').addEventListener('click', send)
watchRoute()
`,"styles.css":`/* Hallmark · pre-emit critique: P4 H5 E4 S4 R4 V4
 * macrostructure: Dispatch flag + route card
 * theme: Dispatch Desk · accent: flag-red
 */
:root {
  --color-bg: oklch(96.5% 0.008 250);
  --color-bg-2: oklch(93% 0.012 250);
  --color-ink: oklch(22% 0.03 250);
  --color-muted: oklch(45% 0.025 250);
  --color-line: oklch(84% 0.018 250);
  --color-accent: oklch(48% 0.16 25);
  --color-accent-ink: oklch(99% 0.01 250);
  --color-surface: oklch(99% 0.004 250);
  --color-input: oklch(98% 0.008 250);
  --color-result: oklch(96% 0.012 250);
  --color-ready: oklch(40% 0.08 155);
  --color-ready-soft: oklch(95% 0.03 155);
  --color-warn: oklch(46% 0.08 70);
  --color-warn-soft: oklch(96% 0.03 85);
  --color-danger: oklch(48% 0.14 25);
  --color-danger-soft: oklch(95% 0.03 25);
  --color-ok: oklch(40% 0.08 155);
  --color-ok-soft: oklch(95% 0.03 155);
  --color-rail: oklch(90% 0.01 250);
  --color-shadow: oklch(22% 0.03 250 / 0.1);
  --space-md: 16px;
  --space-lg: 24px;
  --radius-sm: 6px;
  --radius-md: 10px;
  --radius-lg: 14px;
  --radius-pill: 999px;
  --touch: 44px;
  --vvh: 100dvh;
  --font-display: "Avenir Next Condensed", "DIN Alternate", "PingFang SC", sans-serif;
  --font-body: "Avenir Next", "PingFang SC", "Hiragino Sans GB", sans-serif;
}
*, *::before, *::after { box-sizing: border-box; }
html, body {
  margin: 0;
  min-height: 100%;
  overflow-x: clip;
  color: var(--color-ink);
  font-family: var(--font-body);
  font-size: 16px;
  line-height: 1.5;
  background:
    repeating-linear-gradient(
      90deg,
      transparent 0 18px,
      var(--color-rail) 18px 19px
    ),
    linear-gradient(180deg, var(--color-bg), var(--color-bg-2));
  -webkit-tap-highlight-color: transparent;
}
button, textarea {
  font: inherit;
  color: inherit;
  appearance: none;
  -webkit-appearance: none;
}
button {
  border: 0;
  background: none;
  cursor: pointer;
  padding: 0;
}
textarea {
  width: 100%;
  border: 1px solid var(--color-line);
  border-radius: var(--radius-sm);
  padding: 10px 14px;
  background: var(--color-input);
  min-height: var(--touch);
  resize: vertical;
}
textarea:focus-visible, button:focus-visible {
  outline: 2px solid var(--color-accent);
  outline-offset: 2px;
}
.app {
  min-height: var(--vvh);
  max-width: 440px;
  margin: 0 auto;
  padding: calc(var(--space-md) + var(--safe-t, env(safe-area-inset-top, 0px))) var(--space-md) calc(var(--space-lg) + env(safe-area-inset-bottom, 0px));
  display: flex;
  flex-direction: column;
  gap: var(--space-md);
}
.mast {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 12px;
  align-items: start;
}
.brand {
  margin: 0;
  font-family: var(--font-display);
  font-weight: 750;
  font-size: clamp(1.55rem, 5vw, 2rem);
  letter-spacing: -0.03em;
  line-height: 1.15;
  font-style: normal;
  overflow-wrap: anywhere;
  min-width: 0;
}
.tagline { margin: 4px 0 0; color: var(--color-muted); font-size: 0.9rem; }
.pill {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 32px;
  padding: 0 12px;
  border-radius: var(--radius-pill);
  border: 1px solid var(--color-line);
  background: var(--color-surface);
  font-size: 0.78rem;
  font-weight: 650;
  color: var(--color-muted);
  white-space: nowrap;
  align-self: start;
}
.pill.is-ok {
  color: var(--color-ok);
  border-color: color-mix(in oklab, var(--color-ok) 35%, var(--color-line));
  background: var(--color-ok-soft);
}
.pill.is-err {
  color: var(--color-danger);
  border-color: color-mix(in oklab, var(--color-danger) 35%, var(--color-line));
  background: var(--color-danger-soft);
}
.banner {
  padding: 12px 14px;
  border-radius: var(--radius-md);
  border: 1px solid color-mix(in oklab, var(--color-warn) 40%, var(--color-line));
  background: var(--color-warn-soft);
  color: var(--color-warn);
  font-size: 0.9rem;
}
.banner[hidden], .toast[hidden], .pill[hidden] { display: none !important; }
.toast {
  position: sticky;
  top: calc(8px + var(--safe-t, env(safe-area-inset-top, 0px)));
  z-index: 40;
  padding: 12px 14px;
  border-radius: var(--radius-md);
  background: var(--color-ink);
  color: var(--color-accent-ink);
  font-size: 0.9rem;
  box-shadow: 0 10px 28px var(--color-shadow);
}
.toast.is-ok { background: var(--color-ok); }
.toast.is-err { background: var(--color-danger); }
.route-card {
  background: var(--color-surface);
  border: 1px solid var(--color-line);
  border-left: 6px solid var(--color-accent);
  border-radius: var(--radius-lg);
  padding: var(--space-lg) var(--space-md);
  box-shadow: 0 8px 24px var(--color-shadow);
}
.route-card.is-ready { border-left-color: var(--color-ready); }
.route-card.is-blocked { border-left-color: var(--color-warn); }
.route-kicker {
  margin: 0 0 8px;
  font-size: 0.78rem;
  font-weight: 700;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  color: var(--color-accent);
}
.route-card.is-ready .route-kicker { color: var(--color-ready); }
.route-title {
  margin: 0;
  font-family: var(--font-display);
  font-weight: 750;
  font-size: clamp(1.35rem, 4.5vw, 1.7rem);
  letter-spacing: -0.02em;
  font-style: normal;
  overflow-wrap: anywhere;
}
.route-lead { margin: 8px 0 0; color: var(--color-muted); font-size: 0.95rem; }
.compose {
  background: var(--color-surface);
  border: 1px solid var(--color-line);
  border-radius: var(--radius-lg);
  padding: var(--space-md);
}
.field-label { display: block; margin: 0 0 8px; font-weight: 650; }
.btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: var(--touch);
  padding: 0 18px;
  border-radius: var(--radius-md);
  font-weight: 700;
}
.btn:active { transform: translateY(1px); }
.btn:disabled { opacity: 0.55; cursor: default; }
.btn-primary {
  background: var(--color-accent);
  color: var(--color-accent-ink);
  margin: 14px 0;
}
.btn-block { width: 100%; }
.result {
  margin: 0;
  padding: 14px;
  border-radius: var(--radius-md);
  border: 1px dashed var(--color-line);
  background: var(--color-result);
  overflow-wrap: anywhere;
}
.colophon { margin: 0; text-align: center; color: var(--color-muted); font-size: 0.78rem; }
@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after {
    animation-duration: 0.01ms !important;
    transition-duration: 0.01ms !important;
  }
}
`},requestedCapabilities:[{connectionId:`pkg:demo-action-provide`,capabilities:[`write`],description:`记一条`}]},"demo-action-provide":{entry:`index.html`,files:{"index.html":`<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover, interactive-widget=resizes-content" />
  <meta name="color-scheme" content="light" />
  <title>记一条</title>
  <link rel="stylesheet" href="./styles.css" />
</head>
<body>
  <div class="app" id="app">
    <header class="mast">
      <div>
        <p class="brand">记一条</p>
        <p class="tagline">写下这一句，或等其它应用送来</p>
      </div>
      <span class="pill" id="cap-pill" hidden>检测中</span>
    </header>
    <div class="banner" id="api-banner" hidden></div>
    <div class="toast" id="toast" role="status" aria-live="polite" hidden></div>
    <section class="pad">
      <p class="pad-kicker">本页</p>
      <h1 class="pad-title">写下这一句</h1>
      <p class="pad-lead">写好后点记下。其它应用送来时会出现在下面。</p>
      <label class="field-label" for="note">这一句</label>
      <textarea id="note" rows="4" maxlength="400" autocomplete="off"></textarea>
      <button type="button" class="btn btn-primary btn-block" id="btn-save">记下</button>
      <p class="result" id="out" hidden></p>
    </section>
    <section class="slips" aria-label="已记下">
      <p class="slips-kicker">已记下</p>
      <ul class="slip-list" id="log"></ul>
      <p class="empty" id="log-empty">还没有记下的句子。</p>
    </section>
    <footer class="colophon">记一条 · 数据只在本机</footer>
  </div>
  <script src="./main.js"><\/script>
</body>
</html>
`,"main.js":`/**
 * 记一条 — builtin provide: sepzok.quickAction.consume
 * storage: sepzap-demo-action-provide-
 */
var PREFIX = 'sepzap-demo-action-provide-'
var KEYS = { note: PREFIX + 'note', log: PREFIX + 'log' }

function byId(id) {
  return document.getElementById(id)
}

function loadJSON(key, fallback) {
  try {
    var raw = localStorage.getItem(key)
    if (raw == null) return fallback
    return JSON.parse(raw)
  } catch (e) {
    return fallback
  }
}

function saveJSON(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
    return true
  } catch (e) {
    toast('本地保存失败', 'error')
    return false
  }
}

var toastTimer = null
function toast(msg, kind) {
  var el = byId('toast')
  if (!el) return
  el.hidden = !msg
  el.textContent = msg || ''
  el.classList.remove('is-ok', 'is-err')
  if (kind === 'ok') el.classList.add('is-ok')
  else if (kind === 'error') el.classList.add('is-err')
  if (toastTimer) clearTimeout(toastTimer)
  if (msg) toastTimer = setTimeout(function () { el.hidden = true }, 2400)
}

function showBanner(msg) {
  var el = byId('api-banner')
  if (!el) return
  el.hidden = !msg
  el.textContent = msg || ''
}

function hasQuick() {
  return (
    typeof sepzok !== 'undefined' &&
    sepzok.quickAction &&
    typeof sepzok.quickAction.consume === 'function'
  )
}

function formatWhen(ts) {
  try {
    return new Date(ts).toLocaleString('zh-CN', {
      month: 'numeric',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    })
  } catch (e) {
    return ''
  }
}

function renderLog(list) {
  var ul = byId('log')
  var empty = byId('log-empty')
  if (!ul) return
  ul.textContent = ''
  if (!list || !list.length) {
    ul.hidden = true
    if (empty) empty.hidden = false
    return
  }
  ul.hidden = false
  if (empty) empty.hidden = true
  list.slice().reverse().forEach(function (item) {
    var li = document.createElement('li')
    li.className = 'slip'
    var strong = document.createElement('strong')
    strong.textContent = item.text || '（空）'
    var span = document.createElement('span')
    span.textContent = (item.from === 'invoke' ? '其它应用送来' : '本页记下') +
      (item.at ? ' · ' + formatWhen(item.at) : '')
    li.appendChild(strong)
    li.appendChild(span)
    ul.appendChild(li)
  })
}

function pushLog(text, from) {
  var list = loadJSON(KEYS.log, [])
  if (!Array.isArray(list)) list = []
  list.push({ text: text, from: from, at: Date.now() })
  if (list.length > 20) list = list.slice(-20)
  saveJSON(KEYS.log, list)
  renderLog(list)
}

function saveNote(from) {
  var text = String(byId('note').value || '').trim()
  saveJSON(KEYS.note, byId('note').value)
  if (!text) {
    toast('先写一句', 'error')
    return false
  }
  pushLog(text, from)
  toast(from === 'invoke' ? '已收下' : '已记下', 'ok')
  return true
}

var note = byId('note')
note.value = loadJSON(KEYS.note, '') || ''
note.addEventListener('input', function () {
  saveJSON(KEYS.note, note.value)
})
byId('btn-save').addEventListener('click', function () {
  saveNote('local')
})
renderLog(loadJSON(KEYS.log, []))

var pill = byId('cap-pill')
if (!hasQuick()) {
  showBanner('当前环境无法读取发来的句子。用安装版打开。')
  if (pill) {
    pill.hidden = false
    pill.textContent = '未就绪'
    pill.classList.add('is-err')
  }
} else {
  if (pill) pill.hidden = true
  sepzok.quickAction.consume().then(function (pending) {
    if (!pending || !pending.id) return
    if (pending.id !== 'write') {
      byId('out').hidden = false
      byId('out').textContent = '收到动作：' + pending.id
      return
    }
    var text =
      pending.arguments && typeof pending.arguments.text === 'string'
        ? pending.arguments.text.trim()
        : ''
    if (text) note.value = text
    saveJSON(KEYS.note, note.value)
    byId('out').hidden = false
    byId('out').textContent = text
      ? ('其它应用送来：' + text)
      : '其它应用打开了记一条，还没有带句子。'
    note.focus()
    if (text) saveNote('invoke')
    else toast('可以写了', 'ok')
  }).catch(function () {
    showBanner('读取送来的句子失败。')
  })
}
`,"styles.css":`/* Hallmark · pre-emit critique: P4 H5 E4 S4 R4 V4
 * macrostructure: Perforated carbon pad + numbered slips
 * theme: Carbon Desk · accent: ink-blue
 */
:root {
  --color-bg: oklch(96% 0.012 250);
  --color-bg-2: oklch(92% 0.02 252);
  --color-ink: oklch(24% 0.04 250);
  --color-muted: oklch(44% 0.03 250);
  --color-line: oklch(82% 0.025 250);
  --color-accent: oklch(38% 0.08 250);
  --color-accent-ink: oklch(99% 0.01 250);
  --color-surface: oklch(99% 0.006 250);
  --color-input: oklch(98% 0.01 250);
  --color-result: oklch(96% 0.016 250);
  --color-slip: oklch(97% 0.014 250);
  --color-warn: oklch(46% 0.08 70);
  --color-warn-soft: oklch(96% 0.03 85);
  --color-danger: oklch(48% 0.14 25);
  --color-danger-soft: oklch(95% 0.03 25);
  --color-ok: oklch(40% 0.08 155);
  --color-ok-soft: oklch(95% 0.03 155);
  --color-perf: oklch(78% 0.03 250);
  --color-shadow: oklch(24% 0.04 250 / 0.1);
  --space-md: 16px;
  --space-lg: 24px;
  --radius-sm: 6px;
  --radius-md: 10px;
  --radius-lg: 4px;
  --radius-pill: 999px;
  --touch: 44px;
  --vvh: 100dvh;
  --font-display: "Avenir Next Condensed", "DIN Alternate", "PingFang SC", sans-serif;
  --font-body: "Avenir Next", "PingFang SC", "Hiragino Sans GB", sans-serif;
}
*, *::before, *::after { box-sizing: border-box; }
html, body {
  margin: 0;
  min-height: 100%;
  overflow-x: clip;
  color: var(--color-ink);
  font-family: var(--font-body);
  font-size: 16px;
  line-height: 1.5;
  background:
    radial-gradient(circle at 0 12px, var(--color-bg-2) 8px, transparent 9px),
    linear-gradient(180deg, var(--color-bg), var(--color-bg-2));
  background-size: 24px 24px, auto;
  -webkit-tap-highlight-color: transparent;
}
button, textarea {
  font: inherit;
  color: inherit;
  appearance: none;
  -webkit-appearance: none;
}
button {
  border: 0;
  background: none;
  cursor: pointer;
  padding: 0;
}
textarea {
  width: 100%;
  border: 1px solid var(--color-line);
  border-radius: var(--radius-sm);
  padding: 10px 14px;
  background: var(--color-input);
  min-height: var(--touch);
  resize: vertical;
}
textarea:focus-visible, button:focus-visible {
  outline: 2px solid var(--color-accent);
  outline-offset: 2px;
}
.app {
  min-height: var(--vvh);
  max-width: 440px;
  margin: 0 auto;
  padding: calc(var(--space-md) + var(--safe-t, env(safe-area-inset-top, 0px))) var(--space-md) calc(var(--space-lg) + env(safe-area-inset-bottom, 0px));
  display: flex;
  flex-direction: column;
  gap: var(--space-md);
}
.mast {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 12px;
  align-items: start;
}
.brand {
  margin: 0;
  font-family: var(--font-display);
  font-weight: 750;
  font-size: clamp(1.55rem, 5vw, 2rem);
  letter-spacing: -0.03em;
  line-height: 1.15;
  font-style: normal;
  overflow-wrap: anywhere;
  min-width: 0;
}
.tagline { margin: 4px 0 0; color: var(--color-muted); font-size: 0.9rem; }
.pill {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 32px;
  padding: 0 12px;
  border-radius: var(--radius-pill);
  border: 1px solid var(--color-line);
  background: var(--color-surface);
  font-size: 0.78rem;
  font-weight: 650;
  color: var(--color-muted);
  white-space: nowrap;
  align-self: start;
}
.pill.is-ok {
  color: var(--color-ok);
  border-color: color-mix(in oklab, var(--color-ok) 35%, var(--color-line));
  background: var(--color-ok-soft);
}
.pill.is-err {
  color: var(--color-danger);
  border-color: color-mix(in oklab, var(--color-danger) 35%, var(--color-line));
  background: var(--color-danger-soft);
}
.banner {
  padding: 12px 14px;
  border-radius: var(--radius-md);
  border: 1px solid color-mix(in oklab, var(--color-warn) 40%, var(--color-line));
  background: var(--color-warn-soft);
  color: var(--color-warn);
  font-size: 0.9rem;
}
.banner[hidden], .toast[hidden], .empty[hidden], .slip-list[hidden], .result[hidden], .pill[hidden] { display: none !important; }
.toast {
  position: sticky;
  top: calc(8px + var(--safe-t, env(safe-area-inset-top, 0px)));
  z-index: 40;
  padding: 12px 14px;
  border-radius: var(--radius-md);
  background: var(--color-ink);
  color: var(--color-accent-ink);
  font-size: 0.9rem;
  box-shadow: 0 10px 28px var(--color-shadow);
}
.toast.is-ok { background: var(--color-ok); }
.toast.is-err { background: var(--color-danger); }
.pad {
  background: var(--color-surface);
  border: 1px solid var(--color-ink);
  border-radius: var(--radius-lg);
  box-shadow: 8px 0 0 var(--color-perf);
  padding: var(--space-lg) var(--space-md);
}
.pad-kicker {
  margin: 0 0 8px;
  font-size: 0.78rem;
  font-weight: 700;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  color: var(--color-accent);
}
.pad-title {
  margin: 0;
  font-family: var(--font-display);
  font-weight: 750;
  font-size: clamp(1.25rem, 4vw, 1.55rem);
  letter-spacing: -0.02em;
  font-style: normal;
  overflow-wrap: anywhere;
}
.pad-lead { margin: 8px 0 16px; color: var(--color-muted); font-size: 0.9rem; }
.field-label { display: block; margin: 0 0 8px; font-weight: 650; }
.btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: var(--touch);
  padding: 0 18px;
  border-radius: var(--radius-md);
  font-weight: 700;
}
.btn:active { transform: translateY(1px); }
.btn-primary {
  background: var(--color-accent);
  color: var(--color-accent-ink);
  margin: 14px 0;
}
.btn-block { width: 100%; }
.result {
  margin: 0;
  padding: 14px;
  border-radius: var(--radius-md);
  border: 1px dashed var(--color-line);
  background: var(--color-result);
  overflow-wrap: anywhere;
}
.slips-kicker {
  margin: 0 0 10px;
  font-size: 0.78rem;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--color-accent);
}
.slip-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 8px;
  counter-reset: slip;
}
.slip {
  display: grid;
  gap: 2px;
  padding: 12px 14px 12px 40px;
  border-radius: var(--radius-md);
  border: 1px solid var(--color-line);
  background: var(--color-slip);
  position: relative;
  min-width: 0;
}
.slip::before {
  counter-increment: slip;
  content: counter(slip, decimal-leading-zero);
  position: absolute;
  left: 10px;
  top: 12px;
  font-family: var(--font-display);
  font-weight: 750;
  font-size: 0.78rem;
  color: var(--color-accent);
}
.slip strong {
  font-size: 0.95rem;
  overflow-wrap: anywhere;
  min-width: 0;
}
.slip span { font-size: 0.82rem; color: var(--color-muted); }
.empty {
  margin: 0;
  padding: 16px 12px;
  text-align: center;
  color: var(--color-muted);
  font-size: 0.92rem;
}
.colophon { margin: 0; text-align: center; color: var(--color-muted); font-size: 0.78rem; }
@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after {
    animation-duration: 0.01ms !important;
    transition-duration: 0.01ms !important;
  }
}
`},quickActions:[{id:`write`,label:`记一条`}],packageKey:`demo-action-provide`},"demo-activity-steps":{entry:`index.html`,files:{"index.html":`<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover, interactive-widget=resizes-content" />
  <meta name="color-scheme" content="light" />
  <title>今日步数</title>
  <link rel="stylesheet" href="./styles.css" />
</head>
<body>
  <div class="app" id="app">
    <header class="mast">
      <div>
        <p class="brand">今日步数</p>
        <p class="tagline">本机计步，点一下再读</p>
      </div>
      <span class="pill" id="cap-pill">检测中</span>
    </header>
    <div class="banner" id="api-banner" hidden></div>
    <div class="toast" id="toast" role="status" aria-live="polite" hidden></div>

    <section class="bib" aria-labelledby="today-label">
      <p class="bib-kicker" id="today-label">今日</p>
      <p class="bib-num" id="today-steps">—</p>
      <p class="bib-unit">步</p>
      <p class="bib-note" id="today-note">还没读取</p>
      <button type="button" class="btn btn-primary btn-block" id="btn-read">读取今日步数</button>
    </section>

    <section class="tickets" aria-label="其它区间">
      <article class="ticket">
        <p class="ticket-kicker">打开后</p>
        <p class="ticket-num" id="session-steps">—</p>
        <p class="ticket-unit">步</p>
      </article>
      <article class="ticket">
        <p class="ticket-kicker">开机后</p>
        <p class="ticket-num" id="boot-steps">—</p>
        <p class="ticket-unit">步</p>
      </article>
    </section>

    <footer class="colophon">今日步数 · 只读本机计步器</footer>
  </div>
  <script src="./main.js"><\/script>
</body>
</html>
`,"main.js":`/**
 * 今日步数 — builtin demo: sepzok.activity.getSteps
 * storage: sepzap-demo-activity-steps-
 */
var PREFIX = 'sepzap-demo-activity-steps-'
var KEYS = { last: PREFIX + 'last' }

function byId(id) {
  return document.getElementById(id)
}

function loadJSON(key, fallback) {
  try {
    var raw = localStorage.getItem(key)
    if (raw == null) return fallback
    return JSON.parse(raw)
  } catch (e) {
    return fallback
  }
}

function saveJSON(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
    return true
  } catch (e) {
    toast('本地保存失败', 'error')
    return false
  }
}

var toastTimer = null
function toast(msg, kind) {
  var el = byId('toast')
  if (!el) return
  el.hidden = !msg
  el.textContent = msg || ''
  el.classList.remove('is-ok', 'is-err', 'is-busy')
  if (kind === 'ok') el.classList.add('is-ok')
  else if (kind === 'error') el.classList.add('is-err')
  else if (kind === 'busy') el.classList.add('is-busy')
  if (toastTimer) clearTimeout(toastTimer)
  if (msg) toastTimer = setTimeout(function () { el.hidden = true }, 2800)
}

function showBanner(msg) {
  var el = byId('api-banner')
  if (!el) return
  el.hidden = !msg
  el.textContent = msg || ''
}

function hasSepzokActivity() {
  return (
    typeof sepzok !== 'undefined' &&
    sepzok.activity &&
    typeof sepzok.activity.getSteps === 'function'
  )
}

function formatSteps(n) {
  if (typeof n !== 'number' || !Number.isFinite(n)) return '—'
  return String(Math.max(0, Math.floor(n)))
}

function reasonText(reason) {
  if (reason === 'preview') return '网页上看不到步数，用安装版应用才能记'
  if (reason === 'unsupported') return '这台设备没有计步器'
  if (reason === 'permission') return '需要身体活动权限，再点一次'
  if (reason === 'warming') return '计步器还在准备，再点一次'
  return reason ? String(reason) : '读取失败'
}

function paint(today, session, boot, note) {
  byId('today-steps').textContent = formatSteps(today && today.steps)
  byId('session-steps').textContent = formatSteps(session && session.steps)
  byId('boot-steps').textContent = formatSteps(boot && boot.steps)
  var noteEl = byId('today-note')
  if (today && today.ok) {
    noteEl.textContent = today.completeDay ? '从今天零点起算' : '从打开起算'
  } else {
    noteEl.textContent = note || '还没读取'
  }
}

async function readRange(range) {
  var result = await sepzok.activity.getSteps({ range: range })
  if (!result || !result.ok) {
    return { ok: false, reason: (result && result.reason) || 'unsupported' }
  }
  return result
}

async function readAll() {
  if (!hasSepzokActivity()) {
    showBanner('网页上看不到步数，用安装版应用才能记。')
    toast('网页上看不到步数，用安装版应用才能记', 'error')
    return
  }
  var btn = byId('btn-read')
  btn.disabled = true
  toast('正在读取…', 'busy')
  try {
    var today = await readRange('today')
    if (!today.ok) {
      paint(null, null, null, reasonText(today.reason))
      toast(reasonText(today.reason), today.reason === 'warming' ? 'busy' : 'error')
      return
    }
    var session = await readRange('session')
    var boot = await readRange('boot')
    paint(today, session.ok ? session : null, boot.ok ? boot : null)
    saveJSON(KEYS.last, {
      today: today.steps,
      session: session.ok ? session.steps : null,
      boot: boot.ok ? boot.steps : null,
      completeDay: !!today.completeDay,
      at: Date.now(),
    })
    toast('已更新', 'ok')
  } finally {
    btn.disabled = false
  }
}

var last = loadJSON(KEYS.last, null)
if (hasSepzokActivity() && last && typeof last.today === 'number') {
  paint(
    { ok: true, steps: last.today, completeDay: !!last.completeDay },
    typeof last.session === 'number' ? { ok: true, steps: last.session } : null,
    typeof last.boot === 'number' ? { ok: true, steps: last.boot } : null,
  )
}

var pill = byId('cap-pill')
if (!hasSepzokActivity()) {
  showBanner('网页上看不到步数，用安装版应用才能记。')
  pill.textContent = '网页上看不到'
  pill.classList.add('is-err')
} else {
  pill.textContent = '可读取'
  pill.classList.add('is-ok')
  if (typeof sepzok.activity.getCapabilities === 'function') {
    sepzok.activity.getCapabilities().then(function (caps) {
      if (!caps) return
      if (!caps.steps) {
        pill.textContent = '无计步器'
        pill.classList.remove('is-ok')
        pill.classList.add('is-err')
        showBanner('这台设备没有计步器。')
        return
      }
      if (caps.permission === 'denied') {
        pill.textContent = '未授权'
        pill.classList.remove('is-ok')
        pill.classList.add('is-err')
      } else {
        pill.textContent = '可读取'
      }
    }).catch(function () {})
  }
}

byId('btn-read').addEventListener('click', function () {
  readAll().catch(function (err) {
    toast((err && err.message) || String(err), 'error')
  })
})
`,"styles.css":`/* Hallmark · pre-emit critique: P4 H5 E4 S4 R4 V4
 * macrostructure: Race bib + two stub tickets
 * theme: Trail Ticket · accent: pine
 */
:root {
  --color-bg: oklch(96.5% 0.018 145);
  --color-bg-2: oklch(92% 0.028 148);
  --color-ink: oklch(24% 0.04 150);
  --color-muted: oklch(44% 0.03 150);
  --color-line: oklch(84% 0.03 148);
  --color-accent: oklch(42% 0.09 152);
  --color-accent-ink: oklch(99% 0.01 145);
  --color-accent-soft: oklch(93% 0.04 148);
  --color-surface: oklch(99% 0.008 140);
  --color-chip: oklch(95% 0.025 148);
  --color-warn: oklch(46% 0.1 70);
  --color-warn-soft: oklch(95% 0.04 85);
  --color-danger: oklch(48% 0.14 25);
  --color-danger-soft: oklch(95% 0.03 25);
  --color-ok: oklch(40% 0.08 155);
  --color-ok-soft: oklch(95% 0.03 155);
  --color-shadow: oklch(24% 0.04 150 / 0.12);
  --color-perf: oklch(78% 0.04 148);
  --space-md: 16px;
  --space-lg: 24px;
  --radius-sm: 8px;
  --radius-md: 12px;
  --radius-lg: 8px;
  --radius-pill: 999px;
  --touch: 44px;
  --vvh: 100dvh;
  --font-display: "Avenir Next Condensed", "DIN Alternate", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif;
  --font-body: "Avenir Next", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif;
  --font-mono: "SF Mono", "Menlo", "Consolas", "PingFang SC", monospace;
}
*, *::before, *::after { box-sizing: border-box; }
html, body {
  margin: 0;
  min-height: 100%;
  overflow-x: clip;
  color: var(--color-ink);
  font-family: var(--font-body);
  font-size: 16px;
  line-height: 1.5;
  background:
    repeating-linear-gradient(
      90deg,
      transparent,
      transparent 47px,
      color-mix(in oklab, var(--color-line) 40%, transparent) 47px,
      color-mix(in oklab, var(--color-line) 40%, transparent) 48px
    ),
    linear-gradient(180deg, var(--color-bg), var(--color-bg-2));
  -webkit-tap-highlight-color: transparent;
}
button {
  font: inherit;
  color: inherit;
  appearance: none;
  -webkit-appearance: none;
  border: 0;
  background: none;
  cursor: pointer;
  padding: 0;
}
button:focus-visible {
  outline: 2px solid var(--color-accent);
  outline-offset: 2px;
}
.app {
  min-height: var(--vvh);
  max-width: 440px;
  margin: 0 auto;
  padding: calc(var(--space-md) + var(--safe-t, env(safe-area-inset-top, 0px))) var(--space-md) calc(var(--space-lg) + env(safe-area-inset-bottom, 0px));
  display: flex;
  flex-direction: column;
  gap: var(--space-md);
}
.mast { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 12px; align-items: start; }
.brand {
  margin: 0;
  font-family: var(--font-display);
  font-weight: 750;
  font-size: clamp(1.55rem, 5vw, 2rem);
  letter-spacing: -0.03em;
  line-height: 1.15;
  font-style: normal;
  overflow-wrap: anywhere;
  min-width: 0;
}
.tagline { margin: 4px 0 0; color: var(--color-muted); font-size: 0.9rem; }
.pill {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 32px;
  padding: 0 12px;
  border-radius: var(--radius-pill);
  border: 1px solid var(--color-line);
  background: var(--color-surface);
  font-size: 0.78rem;
  font-weight: 650;
  color: var(--color-muted);
  white-space: nowrap;
  align-self: start;
}
.pill.is-ok { color: var(--color-ok); border-color: color-mix(in oklab, var(--color-ok) 35%, var(--color-line)); background: var(--color-ok-soft); }
.pill.is-err { color: var(--color-danger); border-color: color-mix(in oklab, var(--color-danger) 35%, var(--color-line)); background: var(--color-danger-soft); }
.banner {
  padding: 12px 14px;
  border-radius: var(--radius-md);
  border: 1px solid color-mix(in oklab, var(--color-warn) 40%, var(--color-line));
  background: var(--color-warn-soft);
  color: var(--color-warn);
  font-size: 0.9rem;
}
.banner[hidden], .toast[hidden] { display: none !important; }
.toast {
  position: sticky;
  top: calc(8px + var(--safe-t, env(safe-area-inset-top, 0px)));
  z-index: 40;
  padding: 12px 14px;
  border-radius: var(--radius-md);
  background: var(--color-ink);
  color: var(--color-accent-ink);
  font-size: 0.9rem;
  box-shadow: 0 10px 28px var(--color-shadow);
}
.toast.is-ok { background: var(--color-ok); }
.toast.is-err { background: var(--color-danger); }
.toast.is-busy { background: var(--color-accent); }
.bib {
  background: var(--color-surface);
  border: 2px solid var(--color-ink);
  border-radius: var(--radius-lg);
  box-shadow: 0 14px 0 var(--color-perf);
  padding: 22px 18px 18px;
  text-align: center;
}
.bib-kicker {
  margin: 0;
  font-size: 0.78rem;
  font-weight: 700;
  letter-spacing: 0.16em;
  text-transform: uppercase;
  color: var(--color-accent);
}
.bib-num {
  margin: 4px 0 0;
  font-family: var(--font-display);
  font-weight: 800;
  font-style: normal;
  font-size: clamp(3.4rem, 18vw, 5.4rem);
  letter-spacing: -0.04em;
  line-height: 0.95;
  font-variant-numeric: tabular-nums;
  overflow-wrap: anywhere;
}
.bib-unit {
  margin: 4px 0 0;
  font-weight: 700;
  letter-spacing: 0.12em;
  color: var(--color-muted);
}
.bib-note {
  margin: 12px 0 16px;
  color: var(--color-muted);
  font-size: 0.88rem;
}
.btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: var(--touch);
  padding: 0 18px;
  border-radius: var(--radius-md);
  font-weight: 700;
}
.btn:active { transform: translateY(1px); }
.btn:disabled { opacity: 0.45; cursor: not-allowed; }
.btn-primary { background: var(--color-accent); color: var(--color-accent-ink); }
.btn-block { width: 100%; }
.tickets {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  gap: 10px;
}
.ticket {
  background: var(--color-chip);
  border: 1px dashed var(--color-line);
  border-radius: var(--radius-md);
  padding: 14px 12px;
  min-width: 0;
}
.ticket-kicker {
  margin: 0;
  font-size: 0.75rem;
  font-weight: 700;
  letter-spacing: 0.06em;
  color: var(--color-accent);
}
.ticket-num {
  margin: 6px 0 0;
  font-family: var(--font-display);
  font-weight: 750;
  font-style: normal;
  font-size: clamp(1.4rem, 7vw, 1.85rem);
  letter-spacing: -0.03em;
  font-variant-numeric: tabular-nums;
  overflow-wrap: anywhere;
}
.ticket-unit { margin: 2px 0 0; font-size: 0.8rem; color: var(--color-muted); }
.colophon { margin: 4px 0 0; text-align: center; color: var(--color-muted); font-size: 0.78rem; }
@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after { animation-duration: 0.01ms !important; transition-duration: 0.01ms !important; }
}
`},requestedCapabilities:[{connectionId:`sepzok-activity`,capabilities:[`activity_steps`],description:`读取本机步数`}]},"demo-ai-chat":{entry:`index.html`,files:{"index.html":`<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover, interactive-widget=resizes-content" />
  <meta name="color-scheme" content="light" />
  <title>随造短答</title>
  <link rel="stylesheet" href="./styles.css" />
</head>
<body>
  <div class="app" id="app">
    <header class="mast">
      <div class="mast-text">
        <p class="brand">随造短答</p>
        <p class="tagline">一次问清</p>
      </div>
      <span class="pill" id="conn-pill" aria-live="polite">检测中</span>
    </header>

    <div class="banner" id="api-banner" hidden></div>
    <div class="toast" id="toast" role="status" aria-live="polite" hidden></div>

    <section class="provider-stage">
      <p class="provider-kicker">对话模型</p>
      <div class="provider-row" id="provider-row" role="tablist" aria-label="对话模型"></div>
      <p class="provider-hint" id="provider-hint" hidden></p>
    </section>

    <section class="stage chat-stage">
      <p class="stage-kicker">对话</p>
      <div class="messages" id="messages" aria-live="polite"></div>
      <p class="empty" id="empty" hidden>还没有消息。点下方快捷问题，或直接输入。</p>

      <p class="field-label" id="quick-label">快捷问题</p>
      <div class="chips" id="quick-chips" role="group" aria-labelledby="quick-label">
        <button type="button" class="chip" data-q="用一句话介绍随造轻应用">介绍随造</button>
        <button type="button" class="chip" data-q="列三条写官方模板时要注意的点">模板要点</button>
        <button type="button" class="chip" data-q="什么时候该用 chat，什么时候用 chatStream？">chat 对比</button>
      </div>

      <div class="composer">
        <label class="sr-only" for="prompt">问题</label>
        <textarea id="prompt" rows="2" maxlength="800" placeholder="写一个短问题…" autocomplete="off"></textarea>
        <div class="btn-row">
          <button type="button" class="btn btn-primary" id="btn-send">发送</button>
          <button type="button" class="btn btn-ghost" id="btn-clear">清空对话</button>
        </div>
      </div>
    </section>

    <footer class="colophon">随造短答 · 数据仅存本机 · 勿硬编码密钥</footer>
  </div>
  <script src="./voice-input.js"><\/script>
  <script src="./llm-provider-ui.js"><\/script>
  <script src="./main.js"><\/script>
</body>
</html>
`,"llm-provider-ui.js":`/**
 * Shared model switcher for AI chat demos.
 * Requires sepzok.ai.getProviders / selectProvider / onProvidersChange.
 */
(function (global) {
  function byId(id) {
    return document.getElementById(id);
  }

  function renderProviders(view, toast) {
    var row = byId('provider-row');
    var hint = byId('provider-hint');
    if (!row) return;
    row.textContent = '';
    if (!view || !Array.isArray(view.options) || !view.options.length) return;
    view.options.forEach(function (opt) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'provider-chip' + (view.selectedId === opt.id ? ' is-active' : '');
      if (!opt.ready) btn.classList.add('is-muted');
      btn.setAttribute('role', 'tab');
      btn.setAttribute('aria-selected', view.selectedId === opt.id ? 'true' : 'false');
      btn.textContent = opt.label;
      btn.addEventListener('click', function () {
        void selectProvider(opt, toast);
      });
      row.appendChild(btn);
    });
    var selected = null;
    for (var i = 0; i < view.options.length; i += 1) {
      if (view.options[i].id === view.selectedId) selected = view.options[i];
    }
    if (hint) {
      if (selected && !selected.ready && selected.hint) {
        hint.textContent = selected.hint;
        hint.hidden = false;
      } else {
        hint.hidden = true;
        hint.textContent = '';
      }
    }
  }

  function hasProviderBridge() {
    return typeof sepzok !== 'undefined' && sepzok.ai &&
      typeof sepzok.ai.getProviders === 'function' &&
      typeof sepzok.ai.selectProvider === 'function';
  }

  async function refreshProviders(toast) {
    if (!hasProviderBridge()) return;
    try {
      renderProviders(await sepzok.ai.getProviders(), toast);
    } catch (err) {
      var hint = byId('provider-hint');
      if (hint) {
        hint.textContent = err && err.message ? err.message : '无法读取模型列表';
        hint.hidden = false;
      }
    }
  }

  async function selectProvider(opt, toast) {
    if (!hasProviderBridge()) return;
    try {
      var view = await sepzok.ai.selectProvider(opt.id);
      renderProviders(view, toast);
      if (toast) toast('已切换为「' + opt.label + '」', 'ok');
    } catch (err) {
      if (toast) toast(err && err.message ? err.message : '切换失败', 'error');
    }
  }

  global.installLlmProviderSwitcher = function (toast) {
    void refreshProviders(toast);
    if (typeof sepzok !== 'undefined' && sepzok.ai &&
      typeof sepzok.ai.onProvidersChange === 'function') {
      sepzok.ai.onProvidersChange(function () {
        void refreshProviders(toast);
      });
    }
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'visible') {
        void refreshProviders(toast);
      }
    });
  };
})(typeof window !== 'undefined' ? window : globalThis);
`,"main.js":`/**
 * 随造短答 — commercial demo: sepzok.ai.chat
 * storage: sepzap-demo-ai-chat-
 */
const PREFIX = 'sepzap-demo-ai-chat-';
const KEYS = { messages: PREFIX + 'messages', draft: PREFIX + 'draft', seeded: PREFIX + 'seeded' };

const SEED = [
  { role: 'user', content: '用一句话介绍随造轻应用' },
  { role: 'assistant', content: '随造轻应用是跑在宿主里的小网页：本地数据、系统能力桥接，打开就能用。' },
  { role: 'user', content: '那我现在可以问什么？' },
  { role: 'assistant', content: '短问题最合适——一次问清。下方芯片可快速填入；宿主未注入 AI 时会提示，不会假成功。' }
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

function hasChat() {
  return typeof sepzok !== 'undefined' && sepzok.ai && typeof sepzok.ai.chat === 'function';
}
function hasProviderBridge() {
  return typeof sepzok !== 'undefined' && sepzok.ai &&
    typeof sepzok.ai.getProviders === 'function';
}
function selectedLlmProvider(view) {
  if (!view || !Array.isArray(view.options)) return null;
  for (var i = 0; i < view.options.length; i += 1) {
    if (view.options[i].id === view.selectedId) return view.options[i];
  }
  return null;
}
async function refreshChatReadiness() {
  var pill = byId('conn-pill');
  if (!pill) return;
  pill.classList.remove('is-ok', 'is-err');
  if (!hasChat()) {
    showBanner('当前环境无 sepzok.ai.chat。请配对网关并授权 chat_completions；勿在前端硬编码 API Key。');
    pill.textContent = '未连接';
    pill.classList.add('is-err');
    return;
  }
  if (!hasProviderBridge()) {
    showBanner('');
    pill.textContent = '已连接';
    pill.classList.add('is-ok');
    return;
  }
  try {
    var view = await sepzok.ai.getProviders();
    var selected = selectedLlmProvider(view);
    if (selected && !selected.ready) {
      pill.textContent = '未就绪';
      pill.classList.add('is-err');
      showBanner(selected.hint || '当前模型未就绪。请到设置 → AI 配置官方模型。');
      return;
    }
    showBanner('');
    pill.textContent = '已连接';
    pill.classList.add('is-ok');
  } catch (err) {
    pill.textContent = '未连接';
    pill.classList.add('is-err');
    showBanner(err && err.message ? err.message : '无法读取模型状态');
  }
}
function ensureSeed() {
  if (loadJSON(KEYS.seeded, false)) return loadJSON(KEYS.messages, []);
  var msgs = SEED.slice();
  saveJSON(KEYS.messages, msgs);
  saveJSON(KEYS.seeded, true);
  return msgs;
}
function renderMessages(list) {
  var box = byId('messages');
  var empty = byId('empty');
  box.textContent = '';
  if (!list.length) { empty.hidden = false; return; }
  empty.hidden = true;
  list.forEach(function (m) {
    var el = document.createElement('div');
    el.className = 'bubble ' + (m.role === 'user' ? 'user' : 'assistant');
    el.textContent = m.content;
    box.appendChild(el);
  });
  box.scrollTop = box.scrollHeight;
}
installKeyboardAssist();
var voiceInput = window.PocketVoiceInput
  ? window.PocketVoiceInput.mount({
      textarea: byId('prompt'),
      onStatus: function (msg, kind) { toast(msg, kind || 'error'); },
      onDraft: function () { saveJSON(KEYS.draft, byId('prompt').value); },
    })
  : null;
var messages = ensureSeed();
if (!Array.isArray(messages)) messages = SEED.slice();
renderMessages(messages);
byId('prompt').value = loadJSON(KEYS.draft, '') || '';
var pill = byId('conn-pill');
if (typeof installLlmProviderSwitcher === 'function') {
  installLlmProviderSwitcher(toast);
}
if (!hasChat()) {
  showBanner('当前环境无 sepzok.ai.chat。请配对网关并授权 chat_completions；勿在前端硬编码 API Key。');
  pill.textContent = '未连接';
  pill.classList.add('is-err');
} else {
  void refreshChatReadiness();
}
byId('quick-chips').addEventListener('click', function (e) {
  var btn = e.target.closest('.chip');
  if (!btn) return;
  document.querySelectorAll('#quick-chips .chip').forEach(function (c) { c.classList.remove('is-active'); });
  btn.classList.add('is-active');
  byId('prompt').value = btn.getAttribute('data-q') || '';
  saveJSON(KEYS.draft, byId('prompt').value);
});
byId('prompt').addEventListener('input', function () { saveJSON(KEYS.draft, byId('prompt').value); });
byId('btn-clear').onclick = function () {
  if (!confirm('清空全部对话？示例种子也会清除。')) return;
  messages = [];
  saveJSON(KEYS.messages, messages);
  saveJSON(KEYS.seeded, true);
  renderMessages(messages);
  toast('已清空', 'ok');
};
byId('btn-send').onclick = async function () {
  var prompt = byId('prompt').value.trim();
  if (!prompt) { toast('请先输入问题', 'error'); return; }
  saveJSON(KEYS.draft, prompt);
  if (!hasChat()) { toast('无 sepzok.ai.chat，未发送', 'error'); return; }
  messages.push({ role: 'user', content: prompt });
  saveJSON(KEYS.messages, messages);
  byId('prompt').value = '';
  saveJSON(KEYS.draft, '');
  renderMessages(messages);
  var pending = document.createElement('div');
  pending.className = 'bubble assistant is-pending';
  pending.textContent = '正在回答…';
  byId('messages').appendChild(pending);
  byId('empty').hidden = true;
  byId('messages').scrollTop = byId('messages').scrollHeight;
  byId('btn-send').disabled = true;
  if (voiceInput) voiceInput.setDisabled(true);
  toast('请求中…', 'busy');
  try {
    var result = await sepzok.ai.chat({ messages: [{ role: 'user', content: prompt }] });
    var data = (result && result.result && result.result.data) || (result && result.data) || result;
    var text = data && data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content;
    pending.remove();
    if (typeof text === 'string' && text.trim()) {
      messages.push({ role: 'assistant', content: text.trim() });
      saveJSON(KEYS.messages, messages);
      renderMessages(messages);
      toast('已收到答复', 'ok');
    } else {
      messages.push({ role: 'assistant', content: '模型返回为空或无法解析。' });
      saveJSON(KEYS.messages, messages);
      renderMessages(messages);
      toast('返回为空', 'error');
    }
  } catch (e) {
    pending.remove();
    var err = e instanceof Error ? e.message : String(e);
    messages.push({ role: 'assistant', content: '出错：' + err });
    saveJSON(KEYS.messages, messages);
    renderMessages(messages);
    toast(err, 'error');
  } finally {
    byId('btn-send').disabled = false;
    if (voiceInput) voiceInput.setDisabled(false);
  }
};
`,"styles.css":`/* Hallmark · pre-emit critique: P5 H5 E5 S5 R4 V5
 * macrostructure: Compact chat desk · tone: cool indigo · genre: product-minimal
 * theme: Indigo Desk · paper: cool-mist · display: geometric-sans · accent: deep-indigo
 * audience: people who want one clear answer · use: sepzok.ai.chat oneshot product
 */
@import url('./voice-listening.css');
:root {
  --color-bg: oklch(96% 0.025 275);
  --color-bg-2: oklch(92% 0.035 270);
  --color-ink: oklch(24% 0.05 275);
  --color-muted: oklch(46% 0.03 275);
  --color-line: oklch(84% 0.03 275);
  --color-accent: oklch(45% 0.16 275);
  --color-accent-ink: oklch(99% 0.01 275);
  --color-accent-soft: oklch(93% 0.045 275);
  --color-surface: oklch(99% 0.01 275);
  --color-input: oklch(98% 0.012 275);
  --color-chip: oklch(94% 0.03 275);
  --color-user: oklch(45% 0.16 275);
  --color-assistant: oklch(96% 0.02 275);
  --color-warn: oklch(48% 0.1 70);
  --color-warn-soft: oklch(95% 0.04 85);
  --color-danger: oklch(48% 0.14 25);
  --color-danger-soft: oklch(95% 0.03 25);
  --color-ok: oklch(42% 0.1 160);
  --color-ok-soft: oklch(95% 0.03 160);
  --color-shadow: oklch(24% 0.05 275 / 0.1);

  --space-md: 16px; --space-lg: 24px;
  --radius-sm: 10px; --radius-md: 14px; --radius-lg: 22px; --radius-pill: 999px;
  --touch: 44px; --vvh: 100dvh; --vv-offset-top: 0px;
  --ease: cubic-bezier(0.22, 1, 0.36, 1); --dur-fast: 150ms; --dur-mid: 280ms;
  --font-display: "Avenir Next", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif;
  --font-body: "Avenir Next", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif;
}
html, body {
  background:
    radial-gradient(720px 360px at 90% -10%, var(--color-accent-soft), transparent 55%),
    linear-gradient(165deg, var(--color-bg), var(--color-bg-2));
}

*,*::before,*::after{box-sizing:border-box}
html,body{margin:0;min-height:100%;overflow-x:clip;color:var(--color-ink);font-family:var(--font-body);font-size:16px;line-height:1.5;-webkit-tap-highlight-color:transparent}
button,input,textarea{font:inherit;color:inherit;appearance:none;-webkit-appearance:none}
button{border:0;background:none;cursor:pointer;padding:0}
input,textarea{width:100%;border:1px solid var(--color-line);border-radius:var(--radius-sm);padding:10px 14px;background:var(--color-input);min-height:var(--touch)}
textarea{resize:vertical;line-height:1.45}
input:focus-visible,textarea:focus-visible,button:focus-visible{outline:2px solid var(--color-accent);outline-offset:2px}
.app{min-height:var(--vvh);max-width:440px;margin:0 auto;padding:calc(var(--space-md) + var(--safe-t, env(safe-area-inset-top, 0px))) var(--space-md) calc(var(--space-lg) + env(safe-area-inset-bottom,0px));display:flex;flex-direction:column;gap:var(--space-md)}
.mast{display:grid;grid-template-columns:1fr auto;gap:var(--space-sm);align-items:start}
.brand{margin:0;font-family:var(--font-display);font-weight:750;font-size:clamp(1.65rem,5vw,2.1rem);letter-spacing:-0.03em;line-height:1.15}
.tagline{margin:4px 0 0;color:var(--color-muted);font-size:.9rem}
.pill{display:inline-flex;align-items:center;justify-content:center;min-height:32px;padding:0 12px;border-radius:var(--radius-pill);border:1px solid var(--color-line);background:var(--color-surface);font-size:.78rem;font-weight:650;color:var(--color-muted);white-space:nowrap;align-self:start}
.pill.is-ok{color:var(--color-ok);border-color:color-mix(in oklab,var(--color-ok) 35%,var(--color-line));background:var(--color-ok-soft)}
.pill.is-err{color:var(--color-danger);border-color:color-mix(in oklab,var(--color-danger) 35%,var(--color-line));background:var(--color-danger-soft)}
.banner{padding:12px 14px;border-radius:var(--radius-md);border:1px solid color-mix(in oklab,var(--color-warn) 40%,var(--color-line));background:var(--color-warn-soft);color:var(--color-warn);font-size:.9rem;animation:fade-up var(--dur-mid) var(--ease)}
.banner[hidden]{display:none!important}
.toast{position:sticky;top:calc(8px + var(--safe-t, env(safe-area-inset-top, 0px)));z-index:40;padding:12px 14px;border-radius:var(--radius-md);background:var(--color-ink);color:var(--color-accent-ink);font-size:.9rem;box-shadow:0 10px 28px var(--color-shadow);transition:opacity var(--dur-mid) var(--ease),transform var(--dur-mid) var(--ease)}
.toast[hidden]{display:none!important}
.toast.is-ok{background:var(--color-ok)}.toast.is-err{background:var(--color-danger)}.toast.is-busy{background:var(--color-accent)}
.stage{background:var(--color-surface);border:1px solid var(--color-line);border-radius:var(--radius-lg);box-shadow:0 1px 0 oklch(28% .03 40 / .03),0 14px 36px var(--color-shadow);padding:var(--space-lg) var(--space-md);animation:fade-up var(--dur-mid) var(--ease)}
.stage-kicker{margin:0 0 8px;font-size:.78rem;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:var(--color-accent)}
.stage-title{margin:0;font-family:var(--font-display);font-weight:750;font-size:clamp(1.35rem,4vw,1.7rem);letter-spacing:-.02em}
.stage-lead{margin:8px 0 16px;color:var(--color-muted);font-size:.9rem}
.field-label{display:block;margin:0 0 8px;font-size:.9rem;font-weight:650}
.dur-row,.chips{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:16px}
.chip{min-height:var(--touch);padding:0 16px;border-radius:var(--radius-pill);border:1px solid var(--color-line);background:var(--color-chip);font-weight:650;font-size:.92rem;transition:transform var(--dur-fast) var(--ease),background var(--dur-fast) var(--ease),border-color var(--dur-fast) var(--ease),color var(--dur-fast) var(--ease)}
.chip:hover{border-color:var(--color-accent)}.chip:active{transform:translateY(1px)}
.chip.is-active{background:var(--color-accent);border-color:var(--color-accent);color:var(--color-accent-ink)}
.chip:disabled{opacity:.45;cursor:not-allowed}
.btn{display:inline-flex;align-items:center;justify-content:center;min-height:var(--touch);padding:0 18px;border-radius:var(--radius-md);font-weight:700;transition:transform var(--dur-fast) var(--ease),opacity var(--dur-fast) var(--ease),background var(--dur-fast) var(--ease)}
.btn:active{transform:translateY(1px)}.btn:disabled{opacity:.45;cursor:not-allowed}
.btn-primary{background:var(--color-accent);color:var(--color-accent-ink)}
.btn-ghost{background:transparent;border:1px solid var(--color-line);color:var(--color-ink)}
.btn-danger{background:var(--color-danger-soft);color:var(--color-danger);border:1px solid color-mix(in oklab,var(--color-danger) 30%,var(--color-line))}
.btn-quiet{background:transparent;color:var(--color-muted);min-height:40px;font-weight:600}
.btn-block{width:100%}.btn-row{display:flex;flex-wrap:wrap;gap:8px}.btn-row .btn{flex:1 1 120px}
.empty{margin:0;padding:20px 12px;text-align:center;color:var(--color-muted);font-size:.92rem}
.empty[hidden],.log[hidden]{display:none!important}
@keyframes fade-up{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:translateY(0)}}
@media (prefers-reduced-motion:reduce){*,*::before,*::after{animation-duration:.01ms!important;transition-duration:.01ms!important}}
.sr-only{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);border:0}
.colophon{margin:0;text-align:center;color:var(--color-muted);font-size:.78rem}
.field{margin-bottom:12px}
.chat-stage { display: flex; flex-direction: column; gap: 12px; flex: 1; min-height: 0; }
.messages {
  display: flex; flex-direction: column; gap: 10px;
  min-height: 220px; max-height: min(48vh, 420px);
  overflow-y: auto; padding: 4px 2px;
}
.bubble {
  max-width: 92%; padding: 12px 14px; border-radius: 16px;
  font-size: 0.95rem; line-height: 1.45;
  animation: fade-up var(--dur-mid) var(--ease);
  white-space: pre-wrap; word-break: break-word;
}
.bubble.user {
  align-self: flex-end; background: var(--color-user);
  color: var(--color-accent-ink); border-bottom-right-radius: 6px;
}
.bubble.assistant {
  align-self: flex-start; background: var(--color-assistant);
  border: 1px solid var(--color-line); border-bottom-left-radius: 6px;
}
.bubble.is-pending { opacity: 0.7; }
.composer { display: flex; flex-direction: column; gap: 10px; }
.composer textarea { min-height: 72px; }
.vf-composer { display: grid; gap: 8px; min-width: 0; }
.vf-voice-row { display: flex; align-items: stretch; gap: 8px; }
.vf-text-row { display: flex; align-items: flex-start; gap: 8px; min-width: 0; }
.vf-text-row textarea { flex: 1 1 auto; min-width: 0; }
.vf-side { flex: 0 0 auto; align-self: flex-start; min-width: 64px; min-height: var(--touch); }
.vf-hold {
  appearance: none; -webkit-appearance: none;
  flex: 1 1 auto; min-height: var(--touch);
  border: 1px solid var(--color-line); border-radius: var(--radius-md);
  background: var(--color-surface, #fff); color: var(--color-ink);
  font: inherit; font-weight: 650; cursor: pointer; touch-action: none; user-select: none;
}
.vf-hold.is-preparing {
  border-color: color-mix(in oklab, var(--color-warn) 45%, var(--color-line));
  background: var(--color-warn-soft); color: var(--color-warn);
}
.vf-hold.is-recording, .vf-hold.is-busy {
  border-color: var(--color-danger); background: var(--color-danger); color: #fff;
  box-shadow: 0 0 0 3px color-mix(in oklab, var(--color-danger) 22%, transparent);
  animation: pocket-voice-hold-pulse 1.2s ease infinite;
}
.vf-note { margin: 0; color: var(--color-muted); font-size: 0.82rem; }
.provider-stage{display:flex;flex-direction:column;gap:8px}
.provider-kicker{margin:0;font-size:.78rem;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:var(--color-accent)}
.provider-row{display:flex;flex-wrap:wrap;gap:8px;align-items:start}
.provider-chip{min-height:var(--touch);padding:0 14px;border-radius:var(--radius-pill);border:1px solid var(--color-line);background:var(--color-chip);font-weight:650;font-size:.88rem;transition:transform var(--dur-fast) var(--ease),background var(--dur-fast) var(--ease),border-color var(--dur-fast) var(--ease),color var(--dur-fast) var(--ease)}
.provider-chip.is-active{background:var(--color-accent);border-color:var(--color-accent);color:var(--color-accent-ink)}
.provider-chip.is-muted{opacity:.55}
.provider-hint{margin:0;font-size:.85rem;color:var(--color-warn)}
.provider-hint[hidden],#provider-row:empty{display:none!important}
`,"voice-input.js":`/**
 * Voice-first hold-to-talk for official chat light apps.
 * Host capture only (sepzok.speech.record) — never iframe getUserMedia.
 */
(function (global) {
  function hasRecognize() {
    return (
      typeof sepzok !== 'undefined' &&
      sepzok.speech &&
      typeof sepzok.speech.recognize === 'function'
    )
  }

  async function startWavRecording() {
    if (
      typeof sepzok !== 'undefined' &&
      sepzok.speech &&
      typeof sepzok.speech.record === 'function'
    ) {
      return sepzok.speech.record()
    }
    throw new Error(
      '当前无宿主麦采集。请授权 sepzok-speech；勿在轻应用 iframe 里 getUserMedia。',
    )
  }

  function mount(opts) {
    var textarea = opts.textarea
    if (!textarea || !textarea.parentNode) return { setDisabled: function () {} }
    var onStatus = opts.onStatus || function () {}
    var onDraft = opts.onDraft || function () {}
    var voiceOk = hasRecognize()
    var mode = voiceOk ? 'voice' : 'text'
    var rec = null
    var preparing = false
    var sessionGen = 0
    var pendingAfterStart = 'none'
    var disabled = false
    var recognizing = false
    var liveText = ''
    var liveTimer = 0
    var liveBusy = false
    var liveLastPcm = 0
    var LIVE_MIN_PCM = 12800
    var LIVE_GROW_PCM = 5760

    function stopLivePump() {
      if (liveTimer) clearInterval(liveTimer)
      liveTimer = 0
      liveBusy = false
      liveLastPcm = 0
    }

    function startLivePump(session) {
      stopLivePump()
      liveText = ''
      if (!session || typeof session.snapshot !== 'function' || !hasRecognize()) return
      function tick() {
        if (liveBusy || !rec) return
        liveBusy = true
        Promise.resolve(session.snapshot()).then(function (wav) {
          if (!rec || !wav || !wav.audioBase64) return
          var pcm = typeof wav.pcmBytes === 'number' ? wav.pcmBytes : 0
          if (pcm && pcm < LIVE_MIN_PCM) return
          if (pcm && liveLastPcm && pcm - liveLastPcm < LIVE_GROW_PCM) return
          return sepzok.speech.recognize(wav).then(function (result) {
            if (!rec) return
            if (pcm) liveLastPcm = pcm
            var text = String((result && result.text) || '').trim()
            if (text) {
              liveText = text
              syncHoldLabel()
            }
          })
        }).catch(function () {
          /* live preview must not surface mid-utterance errors */
        }).then(function () {
          liveBusy = false
        })
      }
      liveTimer = setInterval(tick, 650)
      tick()
    }

    var wrap = document.createElement('div')
    wrap.className = 'vf-composer'
    var voiceRow = document.createElement('div')
    voiceRow.className = 'vf-voice-row'
    var btnKb = document.createElement('button')
    btnKb.type = 'button'
    btnKb.className = 'btn btn-ghost vf-side'
    btnKb.textContent = '键盘'
    var hold = document.createElement('button')
    hold.type = 'button'
    hold.className = 'vf-hold'
    hold.textContent = '按住说话'
    voiceRow.appendChild(btnKb)
    voiceRow.appendChild(hold)

    var textRow = document.createElement('div')
    textRow.className = 'vf-text-row'
    var btnMic = document.createElement('button')
    btnMic.type = 'button'
    btnMic.className = 'btn btn-ghost vf-side'
    btnMic.textContent = '语音'
    textarea.parentNode.insertBefore(wrap, textarea)
    if (voiceOk) textRow.appendChild(btnMic)
    textRow.appendChild(textarea)
    wrap.appendChild(voiceRow)
    wrap.appendChild(textRow)

    var note = document.createElement('p')
    note.className = 'vf-note'
    note.textContent = '预览或未授权语音时请用键盘输入。'
    if (!voiceOk) wrap.appendChild(note)

    function holdLabelText() {
      var live = String(liveText || '').trim()
      if (recognizing) return live || '识别中…'
      if (rec) return live || '松开结束'
      return '按住说话'
    }

    function syncHoldLabel() {
      hold.textContent = holdLabelText()
      var live = Boolean(String(liveText || '').trim())
      hold.classList.toggle('has-live', live && (!!rec || recognizing))
      hold.classList.remove('is-preparing')
    }

    function sync() {
      var showVoice = voiceOk && mode === 'voice'
      voiceRow.hidden = !showVoice
      textRow.hidden = showVoice
      hold.disabled = disabled || recognizing
      btnKb.disabled = disabled || recognizing || !!rec
      btnMic.disabled = disabled || recognizing
      syncHoldLabel()
    }

    function fail(msg) {
      onStatus(msg, 'error')
    }

    async function stopAndRecognize() {
      var session = rec
      rec = null
      preparing = false
      stopLivePump()
      hold.classList.remove('is-recording', 'is-preparing')
      if (!session) {
        liveText = ''
        sync()
        return
      }
      recognizing = true
      sync()
      try {
        var wav = await Promise.resolve(session.stop())
        var result = await sepzok.speech.recognize(wav)
        var text = String((result && result.text) || result || '').trim()
        if (!text) {
          fail('听写未识别，请再说一次')
          mode = 'voice'
          return
        }
        var cur = String(textarea.value || '').trim()
        textarea.value = cur ? cur + ' ' + text : text
        mode = 'text'
        onStatus('', '')
        onDraft()
      } catch (err) {
        fail(err instanceof Error ? err.message : '录音或识别失败')
        mode = 'voice'
      } finally {
        recognizing = false
        liveText = ''
        hold.textContent = '按住说话'
        hold.classList.remove('is-busy')
        sync()
      }
    }

    async function startRec(gen) {
      if (disabled || recognizing) {
        preparing = false
        sync()
        return
      }
      onStatus('', '')
      try {
        var session = await startWavRecording()
        var pending = pendingAfterStart
        if (sessionGen !== gen || pending === 'cancel') {
          session.cancel()
          preparing = false
          sync()
          return
        }
        rec = session
        preparing = false
        startLivePump(session)
        hold.classList.add('is-recording')
        syncHoldLabel()
        if (pending === 'stop') {
          void stopAndRecognize()
          return
        }
        sync()
      } catch (err) {
        preparing = false
        fail(err instanceof Error ? err.message : '需允许使用麦克风')
        sync()
      }
    }

    hold.addEventListener('pointerdown', function (e) {
      if (disabled || recognizing) return
      e.preventDefault()
      try { hold.setPointerCapture(e.pointerId) } catch (err) { /* ignore */ }
      sessionGen += 1
      pendingAfterStart = 'none'
      preparing = true
      sync()
      void startRec(sessionGen)
    })
    hold.addEventListener('pointerup', function () {
      if (!rec) {
        pendingAfterStart = 'stop'
        return
      }
      void stopAndRecognize()
    })
    hold.addEventListener('pointercancel', function () {
      pendingAfterStart = 'cancel'
      sessionGen += 1
      if (rec) rec.cancel()
      rec = null
      preparing = false
      stopLivePump()
      liveText = ''
      hold.classList.remove('is-recording', 'is-preparing')
      hold.textContent = '按住说话'
      sync()
    })
    btnKb.addEventListener('click', function () {
      mode = 'text'
      sync()
    })
    btnMic.addEventListener('click', function () {
      mode = 'voice'
      sync()
    })
    sync()
    return {
      setDisabled: function (on) {
        disabled = !!on
        sync()
      },
    }
  }

  global.PocketVoiceInput = { hasRecognize: hasRecognize, mount: mount }
})(typeof window !== 'undefined' ? window : this)
`,"voice-listening.css":`/* Shared hold-to-talk pulse + leftover strip styles (status copy lives on the button). */
.voice-listening-strip {
  display: none;
  align-items: center;
  gap: 10px;
  min-height: 44px;
  padding: 10px 14px;
  border-radius: 8px;
  border: 1px solid
    color-mix(
      in srgb,
      var(--voice-listen-accent, var(--color-danger, #c0392b)) 30%,
      var(--voice-listen-border, var(--color-border, var(--color-line, #ccc)))
    );
  background: color-mix(
    in srgb,
    var(--voice-listen-accent, var(--color-danger, #c0392b)) 8%,
    var(--voice-listen-bg, var(--color-bg-panel, var(--color-danger-soft, #fdecea)))
  );
  color: var(--voice-listen-accent, var(--color-danger, #c0392b));
  font-size: 0.9rem;
  font-weight: 650;
}

.voice-listening-strip.is-visible,
.voice-listening-strip:not([hidden]) {
  display: flex;
}

.voice-listening-strip[hidden] {
  display: none !important;
}

/* Spectrum only while actively recording — see .is-listening on the strip. */
.voice-listening-strip:not(.is-listening) .voice-listening-dot,
.voice-listening-strip:not(.is-listening) .voice-listening-bars {
  display: none;
}

.voice-listening-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: currentColor;
  flex-shrink: 0;
  animation: pocket-voice-listen-pulse 900ms ease infinite;
}

.voice-listening-bars {
  display: inline-flex;
  align-items: flex-end;
  gap: 3px;
  height: 18px;
  flex-shrink: 0;
}

.voice-listening-bars span {
  display: block;
  width: 3px;
  border-radius: 2px;
  background: currentColor;
  transform-origin: bottom center;
  animation: pocket-voice-listen-bar 680ms ease-in-out infinite;
}

.voice-listening-bars span:nth-child(1) {
  height: 8px;
  animation-delay: 0ms;
}

.voice-listening-bars span:nth-child(2) {
  height: 14px;
  animation-delay: 120ms;
}

.voice-listening-bars span:nth-child(3) {
  height: 10px;
  animation-delay: 240ms;
}

.voice-listening-bars span:nth-child(4) {
  height: 16px;
  animation-delay: 360ms;
}

.voice-listening-bars span:nth-child(5) {
  height: 9px;
  animation-delay: 480ms;
}

.voice-listening-spinner {
  display: none;
  width: 16px;
  height: 16px;
  border: 2px solid color-mix(in srgb, currentColor 24%, transparent);
  border-top-color: currentColor;
  border-radius: 50%;
  flex-shrink: 0;
  animation: pocket-voice-listen-spin 0.7s linear infinite;
}

.voice-listening-strip.is-recognizing .voice-listening-spinner {
  display: block;
}

.voice-listening-text {
  min-width: 0;
  flex: 1 1 auto;
}

.voice-listening-live {
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  overflow: hidden;
  font-weight: 650;
}

.voice-listening-hint {
  margin: 0;
  font-size: 0.78rem;
  font-weight: 500;
  opacity: 0.85;
}

@keyframes pocket-voice-listen-pulse {
  0%,
  100% {
    opacity: 0.4;
    transform: scale(0.85);
  }

  50% {
    opacity: 1;
    transform: scale(1);
  }
}

@keyframes pocket-voice-listen-bar {
  0%,
  100% {
    transform: scaleY(0.45);
    opacity: 0.55;
  }

  50% {
    transform: scaleY(1);
    opacity: 1;
  }
}

@keyframes pocket-voice-listen-spin {
  to {
    transform: rotate(360deg);
  }
}

.voice-first-hold.has-live,
.vf-hold.has-live,
.speech-test-hold.has-live,
.hold.has-live {
  letter-spacing: 0;
  padding: 8px 12px;
  line-height: 1.35;
  white-space: normal;
  max-height: 4.2em;
  overflow: hidden;
}

@keyframes pocket-voice-hold-pulse {
  0%,
  100% {
    box-shadow: 0 0 0 3px
      color-mix(in srgb, var(--color-danger, #c0392b) 18%, transparent);
  }

  50% {
    box-shadow: 0 0 0 6px color-mix(in srgb, var(--color-danger, #c0392b) 6%, transparent);
  }
}

@media (prefers-reduced-motion: reduce) {
  .voice-listening-dot,
  .voice-listening-bars span,
  .voice-listening-spinner,
  .voice-first-hold.is-recording,
  .voice-first-hold.is-busy,
  .vf-hold.is-recording,
  .vf-hold.is-busy,
  .speech-test-hold.is-on,
  .hold.is-on {
    animation: none !important;
  }
}
`},requestedCapabilities:[{connectionId:`sepzok-llm`,capabilities:[`chat_completions`],description:`宿主对话接口 chat`},{connectionId:`sepzok-speech`,capabilities:[`speech_recognize`],description:`语音识别`}]},"demo-ai-chat-stream":{entry:`index.html`,files:{"index.html":`<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover, interactive-widget=resizes-content" />
  <meta name="color-scheme" content="light" />
  <title>随造流式聊</title>
  <link rel="stylesheet" href="./styles.css" />
</head>
<body>
  <div class="app" id="app">
    <header class="mast">
      <div class="mast-text">
        <p class="brand">随造流式聊</p>
        <p class="tagline">边说边出</p>
      </div>
      <span class="pill" id="conn-pill" aria-live="polite">检测中</span>
    </header>
    <div class="banner" id="api-banner" hidden></div>
    <div class="toast" id="toast" role="status" aria-live="polite" hidden></div>
    <section class="provider-stage">
      <p class="provider-kicker">对话模型</p>
      <div class="provider-row" id="provider-row" role="tablist" aria-label="对话模型"></div>
      <p class="provider-hint" id="provider-hint" hidden></p>
    </section>
    <section class="stage chat-stage">
      <p class="stage-kicker">流式</p>
      <div class="messages" id="messages" aria-live="polite"></div>
      <p class="empty" id="empty" hidden>还没有消息。发送后文字会逐段出现。</p>
      <p class="field-label" id="quick-label">快捷开场</p>
      <div class="chips" id="quick-chips" role="group" aria-labelledby="quick-label">
        <button type="button" class="chip" data-q="写三句轻松开场白">开场白</button>
        <button type="button" class="chip" data-q="用短句说明流式输出的好处">流式好处</button>
        <button type="button" class="chip" data-q="给一个 30 秒的番茄钟口令">番茄口令</button>
      </div>
      <div class="composer">
        <label class="sr-only" for="prompt">问题</label>
        <textarea id="prompt" rows="2" maxlength="800" placeholder="说点什么，看它边写边出…" autocomplete="off"></textarea>
        <div class="btn-row">
          <button type="button" class="btn btn-primary" id="btn-send">发送</button>
          <button type="button" class="btn btn-danger" id="btn-stop" hidden>停止</button>
          <button type="button" class="btn btn-ghost" id="btn-clear">清空</button>
        </div>
      </div>
    </section>
    <footer class="colophon">随造流式聊 · 生成中可停止 · 勿硬编码密钥</footer>
  </div>
  <script src="./voice-input.js"><\/script>
  <script src="./llm-provider-ui.js"><\/script>
  <script src="./main.js"><\/script>
</body>
</html>
`,"llm-provider-ui.js":`/**
 * Shared model switcher for AI chat demos.
 * Requires sepzok.ai.getProviders / selectProvider / onProvidersChange.
 */
(function (global) {
  function byId(id) {
    return document.getElementById(id);
  }

  function renderProviders(view, toast) {
    var row = byId('provider-row');
    var hint = byId('provider-hint');
    if (!row) return;
    row.textContent = '';
    if (!view || !Array.isArray(view.options) || !view.options.length) return;
    view.options.forEach(function (opt) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'provider-chip' + (view.selectedId === opt.id ? ' is-active' : '');
      if (!opt.ready) btn.classList.add('is-muted');
      btn.setAttribute('role', 'tab');
      btn.setAttribute('aria-selected', view.selectedId === opt.id ? 'true' : 'false');
      btn.textContent = opt.label;
      btn.addEventListener('click', function () {
        void selectProvider(opt, toast);
      });
      row.appendChild(btn);
    });
    var selected = null;
    for (var i = 0; i < view.options.length; i += 1) {
      if (view.options[i].id === view.selectedId) selected = view.options[i];
    }
    if (hint) {
      if (selected && !selected.ready && selected.hint) {
        hint.textContent = selected.hint;
        hint.hidden = false;
      } else {
        hint.hidden = true;
        hint.textContent = '';
      }
    }
  }

  function hasProviderBridge() {
    return typeof sepzok !== 'undefined' && sepzok.ai &&
      typeof sepzok.ai.getProviders === 'function' &&
      typeof sepzok.ai.selectProvider === 'function';
  }

  async function refreshProviders(toast) {
    if (!hasProviderBridge()) return;
    try {
      renderProviders(await sepzok.ai.getProviders(), toast);
    } catch (err) {
      var hint = byId('provider-hint');
      if (hint) {
        hint.textContent = err && err.message ? err.message : '无法读取模型列表';
        hint.hidden = false;
      }
    }
  }

  async function selectProvider(opt, toast) {
    if (!hasProviderBridge()) return;
    try {
      var view = await sepzok.ai.selectProvider(opt.id);
      renderProviders(view, toast);
      if (toast) toast('已切换为「' + opt.label + '」', 'ok');
    } catch (err) {
      if (toast) toast(err && err.message ? err.message : '切换失败', 'error');
    }
  }

  global.installLlmProviderSwitcher = function (toast) {
    void refreshProviders(toast);
    if (typeof sepzok !== 'undefined' && sepzok.ai &&
      typeof sepzok.ai.onProvidersChange === 'function') {
      sepzok.ai.onProvidersChange(function () {
        void refreshProviders(toast);
      });
    }
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'visible') {
        void refreshProviders(toast);
      }
    });
  };
})(typeof window !== 'undefined' ? window : globalThis);
`,"main.js":`/**
 * 随造流式聊 — commercial demo: sepzok.ai.chatStream
 * storage: sepzap-demo-ai-chat-stream-
 */
const PREFIX = 'sepzap-demo-ai-chat-stream-';
const KEYS = { messages: PREFIX + 'messages', draft: PREFIX + 'draft', seeded: PREFIX + 'seeded' };

const SEED = [
  { role: 'user', content: '写三句轻松开场白' },
  { role: 'assistant', content: '你好，我在听。\\n先说一件小事也行。\\n文字会一点点冒出来——不用等整段。' }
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

var handle = null;
function hasStream() {
  return typeof sepzok !== 'undefined' && sepzok.ai && typeof sepzok.ai.chatStream === 'function';
}
function hasProviderBridge() {
  return typeof sepzok !== 'undefined' && sepzok.ai &&
    typeof sepzok.ai.getProviders === 'function';
}
function selectedLlmProvider(view) {
  if (!view || !Array.isArray(view.options)) return null;
  for (var i = 0; i < view.options.length; i += 1) {
    if (view.options[i].id === view.selectedId) return view.options[i];
  }
  return null;
}
async function refreshStreamReadiness() {
  var pill = byId('conn-pill');
  if (!pill) return;
  pill.classList.remove('is-ok', 'is-err');
  if (!hasStream()) {
    showBanner('当前环境无 sepzok.ai.chatStream（Studio 预览常见）。真机/配对网关后可用；勿硬编码 Key。');
    pill.textContent = '未连接';
    pill.classList.add('is-err');
    return;
  }
  if (!hasProviderBridge()) {
    showBanner('');
    pill.textContent = '已连接';
    pill.classList.add('is-ok');
    return;
  }
  try {
    var view = await sepzok.ai.getProviders();
    var selected = selectedLlmProvider(view);
    if (selected && !selected.ready) {
      pill.textContent = '未就绪';
      pill.classList.add('is-err');
      showBanner(selected.hint || '当前模型未就绪。请到设置 → AI 配置官方模型。');
      return;
    }
    showBanner('');
    pill.textContent = '已连接';
    pill.classList.add('is-ok');
  } catch (err) {
    pill.textContent = '未连接';
    pill.classList.add('is-err');
    showBanner(err && err.message ? err.message : '无法读取模型状态');
  }
}
function ensureSeed() {
  if (loadJSON(KEYS.seeded, false)) return loadJSON(KEYS.messages, []);
  var msgs = SEED.slice();
  saveJSON(KEYS.messages, msgs);
  saveJSON(KEYS.seeded, true);
  return msgs;
}
function renderMessages(list) {
  var box = byId('messages');
  var empty = byId('empty');
  box.textContent = '';
  if (!list.length) { empty.hidden = false; return; }
  empty.hidden = true;
  list.forEach(function (m) {
    var el = document.createElement('div');
    el.className = 'bubble ' + (m.role === 'user' ? 'user' : 'assistant');
    el.textContent = m.content;
    box.appendChild(el);
  });
  box.scrollTop = box.scrollHeight;
}
var voiceInput = null;
function setStreamingUI(on) {
  byId('btn-send').disabled = on;
  byId('btn-stop').hidden = !on;
  byId('btn-clear').disabled = on;
  if (voiceInput) voiceInput.setDisabled(on);
}
installKeyboardAssist();
voiceInput = window.PocketVoiceInput
  ? window.PocketVoiceInput.mount({
      textarea: byId('prompt'),
      onStatus: function (msg, kind) { toast(msg, kind || 'error'); },
      onDraft: function () { saveJSON(KEYS.draft, byId('prompt').value); },
    })
  : null;
var messages = ensureSeed();
if (!Array.isArray(messages)) messages = SEED.slice();
renderMessages(messages);
byId('prompt').value = loadJSON(KEYS.draft, '') || '';
var pill = byId('conn-pill');
if (typeof installLlmProviderSwitcher === 'function') {
  installLlmProviderSwitcher(toast);
}
if (!hasStream()) {
  showBanner('当前环境无 sepzok.ai.chatStream（Studio 预览常见）。真机/配对网关后可用；勿硬编码 Key。');
  pill.textContent = '未连接';
  pill.classList.add('is-err');
} else {
  void refreshStreamReadiness();
}
byId('quick-chips').addEventListener('click', function (e) {
  var btn = e.target.closest('.chip');
  if (!btn) return;
  document.querySelectorAll('#quick-chips .chip').forEach(function (c) { c.classList.remove('is-active'); });
  btn.classList.add('is-active');
  byId('prompt').value = btn.getAttribute('data-q') || '';
  saveJSON(KEYS.draft, byId('prompt').value);
});
byId('prompt').addEventListener('input', function () { saveJSON(KEYS.draft, byId('prompt').value); });
byId('btn-clear').onclick = function () {
  if (handle) return;
  if (!confirm('清空全部对话？')) return;
  messages = [];
  saveJSON(KEYS.messages, messages);
  saveJSON(KEYS.seeded, true);
  renderMessages(messages);
  toast('已清空', 'ok');
};
byId('btn-stop').onclick = function () {
  if (handle && typeof handle.cancel === 'function') {
    handle.cancel();
    handle = null;
    var last = byId('messages').querySelector('.bubble.assistant.streaming');
    if (last) {
      last.classList.remove('streaming');
      var text = last.textContent || '';
      if (text) {
        messages.push({ role: 'assistant', content: text + '\\n（已停止）' });
        saveJSON(KEYS.messages, messages);
      }
    }
    setStreamingUI(false);
    toast('已停止生成', 'error');
  }
};
byId('btn-send').onclick = function () {
  var prompt = byId('prompt').value.trim();
  if (!prompt) { toast('请先输入内容', 'error'); return; }
  saveJSON(KEYS.draft, prompt);
  if (!hasStream()) { toast('无 chatStream，未发送', 'error'); return; }
  if (handle && typeof handle.cancel === 'function') handle.cancel();
  messages.push({ role: 'user', content: prompt });
  saveJSON(KEYS.messages, messages);
  byId('prompt').value = '';
  saveJSON(KEYS.draft, '');
  renderMessages(messages);
  var assistant = document.createElement('div');
  assistant.className = 'bubble assistant streaming';
  assistant.textContent = '';
  byId('messages').appendChild(assistant);
  byId('empty').hidden = true;
  setStreamingUI(true);
  toast('流式生成中…', 'busy');
  handle = sepzok.ai.chatStream({
    messages: [{ role: 'user', content: prompt }],
    onDelta: function (t) {
      assistant.textContent += t;
      byId('messages').scrollTop = byId('messages').scrollHeight;
    },
    onDone: function (p) {
      assistant.classList.remove('streaming');
      var text = ((p && p.text) || assistant.textContent || '').trim();
      if (text) {
        messages.push({ role: 'assistant', content: text });
        saveJSON(KEYS.messages, messages);
      }
      handle = null;
      setStreamingUI(false);
      toast('完成 ' + text.length + ' 字', 'ok');
    },
    onError: function (e) {
      assistant.classList.remove('streaming');
      var err = e || '流式错误';
      if (!assistant.textContent) assistant.textContent = '出错：' + err;
      else {
        messages.push({ role: 'assistant', content: assistant.textContent });
        saveJSON(KEYS.messages, messages);
      }
      handle = null;
      setStreamingUI(false);
      toast(String(err), 'error');
    }
  });
};
`,"styles.css":`/* Hallmark · pre-emit critique: P5 H5 E5 S5 R4 V5
 * macrostructure: Streaming chat · tone: fresh verdant · genre: product-minimal
 * theme: Stream Verdant · paper: mist-green · display: geometric-sans · accent: verdant
 * audience: readers who watch text arrive · use: sepzok.ai.chatStream product
 */
@import url('./voice-listening.css');
:root {
  --color-bg: oklch(96% 0.03 155);
  --color-bg-2: oklch(92% 0.04 150);
  --color-ink: oklch(24% 0.04 155);
  --color-muted: oklch(44% 0.03 155);
  --color-line: oklch(84% 0.03 150);
  --color-accent: oklch(42% 0.12 155);
  --color-accent-ink: oklch(99% 0.01 155);
  --color-accent-soft: oklch(93% 0.05 155);
  --color-surface: oklch(99% 0.01 150);
  --color-input: oklch(98% 0.012 150);
  --color-chip: oklch(94% 0.035 150);
  --color-user: oklch(42% 0.12 155);
  --color-assistant: oklch(96% 0.025 150);
  --color-warn: oklch(48% 0.1 70);
  --color-warn-soft: oklch(95% 0.04 85);
  --color-danger: oklch(48% 0.14 25);
  --color-danger-soft: oklch(95% 0.03 25);
  --color-ok: oklch(40% 0.1 155);
  --color-ok-soft: oklch(95% 0.03 155);
  --color-shadow: oklch(24% 0.04 155 / 0.1);

  --space-md: 16px; --space-lg: 24px;
  --radius-sm: 10px; --radius-md: 14px; --radius-lg: 22px; --radius-pill: 999px;
  --touch: 44px; --vvh: 100dvh; --vv-offset-top: 0px;
  --ease: cubic-bezier(0.22, 1, 0.36, 1); --dur-fast: 150ms; --dur-mid: 280ms;
  --font-display: "Avenir Next", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif;
  --font-body: "Avenir Next", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif;

}
html, body {
  background:
    radial-gradient(680px 340px at 10% 0%, var(--color-accent-soft), transparent 55%),
    linear-gradient(170deg, var(--color-bg), var(--color-bg-2));
}

*,*::before,*::after{box-sizing:border-box}
html,body{margin:0;min-height:100%;overflow-x:clip;color:var(--color-ink);font-family:var(--font-body);font-size:16px;line-height:1.5;-webkit-tap-highlight-color:transparent}
button,input,textarea{font:inherit;color:inherit;appearance:none;-webkit-appearance:none}
button{border:0;background:none;cursor:pointer;padding:0}
input,textarea{width:100%;border:1px solid var(--color-line);border-radius:var(--radius-sm);padding:10px 14px;background:var(--color-input);min-height:var(--touch)}
textarea{resize:vertical;line-height:1.45}
input:focus-visible,textarea:focus-visible,button:focus-visible{outline:2px solid var(--color-accent);outline-offset:2px}
.app{min-height:var(--vvh);max-width:440px;margin:0 auto;padding:calc(var(--space-md) + var(--safe-t, env(safe-area-inset-top, 0px))) var(--space-md) calc(var(--space-lg) + env(safe-area-inset-bottom,0px));display:flex;flex-direction:column;gap:var(--space-md)}
.mast{display:grid;grid-template-columns:1fr auto;gap:var(--space-sm);align-items:start}
.brand{margin:0;font-family:var(--font-display);font-weight:750;font-size:clamp(1.65rem,5vw,2.1rem);letter-spacing:-0.03em;line-height:1.15}
.tagline{margin:4px 0 0;color:var(--color-muted);font-size:.9rem}
.pill{display:inline-flex;align-items:center;justify-content:center;min-height:32px;padding:0 12px;border-radius:var(--radius-pill);border:1px solid var(--color-line);background:var(--color-surface);font-size:.78rem;font-weight:650;color:var(--color-muted);white-space:nowrap;align-self:start}
.pill.is-ok{color:var(--color-ok);border-color:color-mix(in oklab,var(--color-ok) 35%,var(--color-line));background:var(--color-ok-soft)}
.pill.is-err{color:var(--color-danger);border-color:color-mix(in oklab,var(--color-danger) 35%,var(--color-line));background:var(--color-danger-soft)}
.banner{padding:12px 14px;border-radius:var(--radius-md);border:1px solid color-mix(in oklab,var(--color-warn) 40%,var(--color-line));background:var(--color-warn-soft);color:var(--color-warn);font-size:.9rem;animation:fade-up var(--dur-mid) var(--ease)}
.banner[hidden]{display:none!important}
.toast{position:sticky;top:calc(8px + var(--safe-t, env(safe-area-inset-top, 0px)));z-index:40;padding:12px 14px;border-radius:var(--radius-md);background:var(--color-ink);color:var(--color-accent-ink);font-size:.9rem;box-shadow:0 10px 28px var(--color-shadow);transition:opacity var(--dur-mid) var(--ease),transform var(--dur-mid) var(--ease)}
.toast[hidden]{display:none!important}
.toast.is-ok{background:var(--color-ok)}.toast.is-err{background:var(--color-danger)}.toast.is-busy{background:var(--color-accent)}
.stage{background:var(--color-surface);border:1px solid var(--color-line);border-radius:var(--radius-lg);box-shadow:0 1px 0 oklch(28% .03 40 / .03),0 14px 36px var(--color-shadow);padding:var(--space-lg) var(--space-md);animation:fade-up var(--dur-mid) var(--ease)}
.stage-kicker{margin:0 0 8px;font-size:.78rem;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:var(--color-accent)}
.stage-title{margin:0;font-family:var(--font-display);font-weight:750;font-size:clamp(1.35rem,4vw,1.7rem);letter-spacing:-.02em}
.stage-lead{margin:8px 0 16px;color:var(--color-muted);font-size:.9rem}
.field-label{display:block;margin:0 0 8px;font-size:.9rem;font-weight:650}
.dur-row,.chips{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:16px}
.chip{min-height:var(--touch);padding:0 16px;border-radius:var(--radius-pill);border:1px solid var(--color-line);background:var(--color-chip);font-weight:650;font-size:.92rem;transition:transform var(--dur-fast) var(--ease),background var(--dur-fast) var(--ease),border-color var(--dur-fast) var(--ease),color var(--dur-fast) var(--ease)}
.chip:hover{border-color:var(--color-accent)}.chip:active{transform:translateY(1px)}
.chip.is-active{background:var(--color-accent);border-color:var(--color-accent);color:var(--color-accent-ink)}
.chip:disabled{opacity:.45;cursor:not-allowed}
.btn{display:inline-flex;align-items:center;justify-content:center;min-height:var(--touch);padding:0 18px;border-radius:var(--radius-md);font-weight:700;transition:transform var(--dur-fast) var(--ease),opacity var(--dur-fast) var(--ease),background var(--dur-fast) var(--ease)}
.btn:active{transform:translateY(1px)}.btn:disabled{opacity:.45;cursor:not-allowed}
.btn-primary{background:var(--color-accent);color:var(--color-accent-ink)}
.btn-ghost{background:transparent;border:1px solid var(--color-line);color:var(--color-ink)}
.btn-danger{background:var(--color-danger-soft);color:var(--color-danger);border:1px solid color-mix(in oklab,var(--color-danger) 30%,var(--color-line))}
.btn-quiet{background:transparent;color:var(--color-muted);min-height:40px;font-weight:600}
.btn-block{width:100%}.btn-row{display:flex;flex-wrap:wrap;gap:8px}.btn-row .btn{flex:1 1 120px}
.empty{margin:0;padding:20px 12px;text-align:center;color:var(--color-muted);font-size:.92rem}
.empty[hidden],.log[hidden]{display:none!important}
@keyframes fade-up{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:translateY(0)}}
@media (prefers-reduced-motion:reduce){*,*::before,*::after{animation-duration:.01ms!important;transition-duration:.01ms!important}}
.sr-only{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);border:0}
.colophon{margin:0;text-align:center;color:var(--color-muted);font-size:.78rem}
.field{margin-bottom:12px}

.chat-stage { display: flex; flex-direction: column; gap: 12px; flex: 1; min-height: 0; }
.messages {
  display: flex; flex-direction: column; gap: 10px;
  min-height: 220px; max-height: min(48vh, 420px);
  overflow-y: auto; padding: 4px 2px;
}
.bubble {
  max-width: 92%; padding: 12px 14px; border-radius: 16px;
  font-size: 0.95rem; line-height: 1.45;
  animation: fade-up var(--dur-mid) var(--ease);
  white-space: pre-wrap; word-break: break-word;
}
.bubble.user {
  align-self: flex-end; background: var(--color-user);
  color: var(--color-accent-ink); border-bottom-right-radius: 6px;
}
.bubble.assistant {
  align-self: flex-start; background: var(--color-assistant);
  border: 1px solid var(--color-line); border-bottom-left-radius: 6px;
}
.bubble.streaming::after {
  content: "";
  display: inline-block; width: 0.45em; height: 1em;
  margin-left: 2px; vertical-align: text-bottom;
  background: var(--color-accent);
  animation: caret 0.9s steps(1) infinite;
}
@keyframes caret { 50% { opacity: 0; } }
.composer { display: flex; flex-direction: column; gap: 10px; }
.composer textarea { min-height: 72px; }
.vf-composer { display: grid; gap: 8px; min-width: 0; }
.vf-voice-row { display: flex; align-items: stretch; gap: 8px; }
.vf-text-row { display: flex; align-items: flex-start; gap: 8px; min-width: 0; }
.vf-text-row textarea { flex: 1 1 auto; min-width: 0; }
.vf-side { flex: 0 0 auto; align-self: flex-start; min-width: 64px; min-height: var(--touch); }
.vf-hold {
  appearance: none; -webkit-appearance: none;
  flex: 1 1 auto; min-height: var(--touch);
  border: 1px solid var(--color-line); border-radius: var(--radius-md);
  background: var(--color-surface, #fff); color: var(--color-ink);
  font: inherit; font-weight: 650; cursor: pointer; touch-action: none; user-select: none;
}
.vf-hold.is-preparing {
  border-color: color-mix(in oklab, var(--color-warn) 45%, var(--color-line));
  background: var(--color-warn-soft); color: var(--color-warn);
}
.vf-hold.is-recording, .vf-hold.is-busy {
  border-color: var(--color-danger); background: var(--color-danger); color: #fff;
  box-shadow: 0 0 0 3px color-mix(in oklab, var(--color-danger) 22%, transparent);
  animation: pocket-voice-hold-pulse 1.2s ease infinite;
}
.vf-note { margin: 0; color: var(--color-muted); font-size: 0.82rem; }
.provider-stage{display:flex;flex-direction:column;gap:8px}
.provider-kicker{margin:0;font-size:.78rem;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:var(--color-accent)}
.provider-row{display:flex;flex-wrap:wrap;gap:8px;align-items:start}
.provider-chip{min-height:var(--touch);padding:0 14px;border-radius:var(--radius-pill);border:1px solid var(--color-line);background:var(--color-chip);font-weight:650;font-size:.88rem;transition:transform var(--dur-fast) var(--ease),background var(--dur-fast) var(--ease),border-color var(--dur-fast) var(--ease),color var(--dur-fast) var(--ease)}
.provider-chip.is-active{background:var(--color-accent);border-color:var(--color-accent);color:var(--color-accent-ink)}
.provider-chip.is-muted{opacity:.55}
.provider-hint{margin:0;font-size:.85rem;color:var(--color-warn)}
.provider-hint[hidden],#provider-row:empty{display:none!important}
`,"voice-input.js":`/**
 * Voice-first hold-to-talk for official chat light apps.
 * Host capture only (sepzok.speech.record) — never iframe getUserMedia.
 */
(function (global) {
  function hasRecognize() {
    return (
      typeof sepzok !== 'undefined' &&
      sepzok.speech &&
      typeof sepzok.speech.recognize === 'function'
    )
  }

  async function startWavRecording() {
    if (
      typeof sepzok !== 'undefined' &&
      sepzok.speech &&
      typeof sepzok.speech.record === 'function'
    ) {
      return sepzok.speech.record()
    }
    throw new Error(
      '当前无宿主麦采集。请授权 sepzok-speech；勿在轻应用 iframe 里 getUserMedia。',
    )
  }

  function mount(opts) {
    var textarea = opts.textarea
    if (!textarea || !textarea.parentNode) return { setDisabled: function () {} }
    var onStatus = opts.onStatus || function () {}
    var onDraft = opts.onDraft || function () {}
    var voiceOk = hasRecognize()
    var mode = voiceOk ? 'voice' : 'text'
    var rec = null
    var preparing = false
    var sessionGen = 0
    var pendingAfterStart = 'none'
    var disabled = false
    var recognizing = false
    var liveText = ''
    var liveTimer = 0
    var liveBusy = false
    var liveLastPcm = 0
    var LIVE_MIN_PCM = 12800
    var LIVE_GROW_PCM = 5760

    function stopLivePump() {
      if (liveTimer) clearInterval(liveTimer)
      liveTimer = 0
      liveBusy = false
      liveLastPcm = 0
    }

    function startLivePump(session) {
      stopLivePump()
      liveText = ''
      if (!session || typeof session.snapshot !== 'function' || !hasRecognize()) return
      function tick() {
        if (liveBusy || !rec) return
        liveBusy = true
        Promise.resolve(session.snapshot()).then(function (wav) {
          if (!rec || !wav || !wav.audioBase64) return
          var pcm = typeof wav.pcmBytes === 'number' ? wav.pcmBytes : 0
          if (pcm && pcm < LIVE_MIN_PCM) return
          if (pcm && liveLastPcm && pcm - liveLastPcm < LIVE_GROW_PCM) return
          return sepzok.speech.recognize(wav).then(function (result) {
            if (!rec) return
            if (pcm) liveLastPcm = pcm
            var text = String((result && result.text) || '').trim()
            if (text) {
              liveText = text
              syncHoldLabel()
            }
          })
        }).catch(function () {
          /* live preview must not surface mid-utterance errors */
        }).then(function () {
          liveBusy = false
        })
      }
      liveTimer = setInterval(tick, 650)
      tick()
    }

    var wrap = document.createElement('div')
    wrap.className = 'vf-composer'
    var voiceRow = document.createElement('div')
    voiceRow.className = 'vf-voice-row'
    var btnKb = document.createElement('button')
    btnKb.type = 'button'
    btnKb.className = 'btn btn-ghost vf-side'
    btnKb.textContent = '键盘'
    var hold = document.createElement('button')
    hold.type = 'button'
    hold.className = 'vf-hold'
    hold.textContent = '按住说话'
    voiceRow.appendChild(btnKb)
    voiceRow.appendChild(hold)

    var textRow = document.createElement('div')
    textRow.className = 'vf-text-row'
    var btnMic = document.createElement('button')
    btnMic.type = 'button'
    btnMic.className = 'btn btn-ghost vf-side'
    btnMic.textContent = '语音'
    textarea.parentNode.insertBefore(wrap, textarea)
    if (voiceOk) textRow.appendChild(btnMic)
    textRow.appendChild(textarea)
    wrap.appendChild(voiceRow)
    wrap.appendChild(textRow)

    var note = document.createElement('p')
    note.className = 'vf-note'
    note.textContent = '预览或未授权语音时请用键盘输入。'
    if (!voiceOk) wrap.appendChild(note)

    function holdLabelText() {
      var live = String(liveText || '').trim()
      if (recognizing) return live || '识别中…'
      if (rec) return live || '松开结束'
      return '按住说话'
    }

    function syncHoldLabel() {
      hold.textContent = holdLabelText()
      var live = Boolean(String(liveText || '').trim())
      hold.classList.toggle('has-live', live && (!!rec || recognizing))
      hold.classList.remove('is-preparing')
    }

    function sync() {
      var showVoice = voiceOk && mode === 'voice'
      voiceRow.hidden = !showVoice
      textRow.hidden = showVoice
      hold.disabled = disabled || recognizing
      btnKb.disabled = disabled || recognizing || !!rec
      btnMic.disabled = disabled || recognizing
      syncHoldLabel()
    }

    function fail(msg) {
      onStatus(msg, 'error')
    }

    async function stopAndRecognize() {
      var session = rec
      rec = null
      preparing = false
      stopLivePump()
      hold.classList.remove('is-recording', 'is-preparing')
      if (!session) {
        liveText = ''
        sync()
        return
      }
      recognizing = true
      sync()
      try {
        var wav = await Promise.resolve(session.stop())
        var result = await sepzok.speech.recognize(wav)
        var text = String((result && result.text) || result || '').trim()
        if (!text) {
          fail('听写未识别，请再说一次')
          mode = 'voice'
          return
        }
        var cur = String(textarea.value || '').trim()
        textarea.value = cur ? cur + ' ' + text : text
        mode = 'text'
        onStatus('', '')
        onDraft()
      } catch (err) {
        fail(err instanceof Error ? err.message : '录音或识别失败')
        mode = 'voice'
      } finally {
        recognizing = false
        liveText = ''
        hold.textContent = '按住说话'
        hold.classList.remove('is-busy')
        sync()
      }
    }

    async function startRec(gen) {
      if (disabled || recognizing) {
        preparing = false
        sync()
        return
      }
      onStatus('', '')
      try {
        var session = await startWavRecording()
        var pending = pendingAfterStart
        if (sessionGen !== gen || pending === 'cancel') {
          session.cancel()
          preparing = false
          sync()
          return
        }
        rec = session
        preparing = false
        startLivePump(session)
        hold.classList.add('is-recording')
        syncHoldLabel()
        if (pending === 'stop') {
          void stopAndRecognize()
          return
        }
        sync()
      } catch (err) {
        preparing = false
        fail(err instanceof Error ? err.message : '需允许使用麦克风')
        sync()
      }
    }

    hold.addEventListener('pointerdown', function (e) {
      if (disabled || recognizing) return
      e.preventDefault()
      try { hold.setPointerCapture(e.pointerId) } catch (err) { /* ignore */ }
      sessionGen += 1
      pendingAfterStart = 'none'
      preparing = true
      sync()
      void startRec(sessionGen)
    })
    hold.addEventListener('pointerup', function () {
      if (!rec) {
        pendingAfterStart = 'stop'
        return
      }
      void stopAndRecognize()
    })
    hold.addEventListener('pointercancel', function () {
      pendingAfterStart = 'cancel'
      sessionGen += 1
      if (rec) rec.cancel()
      rec = null
      preparing = false
      stopLivePump()
      liveText = ''
      hold.classList.remove('is-recording', 'is-preparing')
      hold.textContent = '按住说话'
      sync()
    })
    btnKb.addEventListener('click', function () {
      mode = 'text'
      sync()
    })
    btnMic.addEventListener('click', function () {
      mode = 'voice'
      sync()
    })
    sync()
    return {
      setDisabled: function (on) {
        disabled = !!on
        sync()
      },
    }
  }

  global.PocketVoiceInput = { hasRecognize: hasRecognize, mount: mount }
})(typeof window !== 'undefined' ? window : this)
`,"voice-listening.css":`/* Shared hold-to-talk pulse + leftover strip styles (status copy lives on the button). */
.voice-listening-strip {
  display: none;
  align-items: center;
  gap: 10px;
  min-height: 44px;
  padding: 10px 14px;
  border-radius: 8px;
  border: 1px solid
    color-mix(
      in srgb,
      var(--voice-listen-accent, var(--color-danger, #c0392b)) 30%,
      var(--voice-listen-border, var(--color-border, var(--color-line, #ccc)))
    );
  background: color-mix(
    in srgb,
    var(--voice-listen-accent, var(--color-danger, #c0392b)) 8%,
    var(--voice-listen-bg, var(--color-bg-panel, var(--color-danger-soft, #fdecea)))
  );
  color: var(--voice-listen-accent, var(--color-danger, #c0392b));
  font-size: 0.9rem;
  font-weight: 650;
}

.voice-listening-strip.is-visible,
.voice-listening-strip:not([hidden]) {
  display: flex;
}

.voice-listening-strip[hidden] {
  display: none !important;
}

/* Spectrum only while actively recording — see .is-listening on the strip. */
.voice-listening-strip:not(.is-listening) .voice-listening-dot,
.voice-listening-strip:not(.is-listening) .voice-listening-bars {
  display: none;
}

.voice-listening-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: currentColor;
  flex-shrink: 0;
  animation: pocket-voice-listen-pulse 900ms ease infinite;
}

.voice-listening-bars {
  display: inline-flex;
  align-items: flex-end;
  gap: 3px;
  height: 18px;
  flex-shrink: 0;
}

.voice-listening-bars span {
  display: block;
  width: 3px;
  border-radius: 2px;
  background: currentColor;
  transform-origin: bottom center;
  animation: pocket-voice-listen-bar 680ms ease-in-out infinite;
}

.voice-listening-bars span:nth-child(1) {
  height: 8px;
  animation-delay: 0ms;
}

.voice-listening-bars span:nth-child(2) {
  height: 14px;
  animation-delay: 120ms;
}

.voice-listening-bars span:nth-child(3) {
  height: 10px;
  animation-delay: 240ms;
}

.voice-listening-bars span:nth-child(4) {
  height: 16px;
  animation-delay: 360ms;
}

.voice-listening-bars span:nth-child(5) {
  height: 9px;
  animation-delay: 480ms;
}

.voice-listening-spinner {
  display: none;
  width: 16px;
  height: 16px;
  border: 2px solid color-mix(in srgb, currentColor 24%, transparent);
  border-top-color: currentColor;
  border-radius: 50%;
  flex-shrink: 0;
  animation: pocket-voice-listen-spin 0.7s linear infinite;
}

.voice-listening-strip.is-recognizing .voice-listening-spinner {
  display: block;
}

.voice-listening-text {
  min-width: 0;
  flex: 1 1 auto;
}

.voice-listening-live {
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  overflow: hidden;
  font-weight: 650;
}

.voice-listening-hint {
  margin: 0;
  font-size: 0.78rem;
  font-weight: 500;
  opacity: 0.85;
}

@keyframes pocket-voice-listen-pulse {
  0%,
  100% {
    opacity: 0.4;
    transform: scale(0.85);
  }

  50% {
    opacity: 1;
    transform: scale(1);
  }
}

@keyframes pocket-voice-listen-bar {
  0%,
  100% {
    transform: scaleY(0.45);
    opacity: 0.55;
  }

  50% {
    transform: scaleY(1);
    opacity: 1;
  }
}

@keyframes pocket-voice-listen-spin {
  to {
    transform: rotate(360deg);
  }
}

.voice-first-hold.has-live,
.vf-hold.has-live,
.speech-test-hold.has-live,
.hold.has-live {
  letter-spacing: 0;
  padding: 8px 12px;
  line-height: 1.35;
  white-space: normal;
  max-height: 4.2em;
  overflow: hidden;
}

@keyframes pocket-voice-hold-pulse {
  0%,
  100% {
    box-shadow: 0 0 0 3px
      color-mix(in srgb, var(--color-danger, #c0392b) 18%, transparent);
  }

  50% {
    box-shadow: 0 0 0 6px color-mix(in srgb, var(--color-danger, #c0392b) 6%, transparent);
  }
}

@media (prefers-reduced-motion: reduce) {
  .voice-listening-dot,
  .voice-listening-bars span,
  .voice-listening-spinner,
  .voice-first-hold.is-recording,
  .voice-first-hold.is-busy,
  .vf-hold.is-recording,
  .vf-hold.is-busy,
  .speech-test-hold.is-on,
  .hold.is-on {
    animation: none !important;
  }
}
`},requestedCapabilities:[{connectionId:`sepzok-llm`,capabilities:[`chat_completions`],description:`宿主对话接口 chat`},{connectionId:`sepzok-speech`,capabilities:[`speech_recognize`],description:`语音识别`}]},"demo-ai-chat-vision":{entry:`index.html`,files:{"index.html":`<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover, interactive-widget=resizes-content" />
  <meta name="color-scheme" content="light" />
  <title>随造识图</title>
  <link rel="stylesheet" href="./styles.css" />
</head>
<body>
  <div class="app" id="app">
    <header class="mast">
      <div class="mast-text">
        <p class="brand">随造识图</p>
        <p class="tagline">看图再答</p>
      </div>
      <span class="pill" id="conn-pill" aria-live="polite">检测中</span>
    </header>

    <div class="banner" id="api-banner" hidden></div>
    <div class="toast" id="toast" role="status" aria-live="polite" hidden></div>

    <section class="provider-stage">
      <p class="provider-kicker">对话模型</p>
      <div class="provider-row" id="provider-row" role="tablist" aria-label="对话模型"></div>
      <p class="provider-hint" id="provider-hint" hidden></p>
    </section>

    <section class="stage chat-stage">
      <p class="stage-kicker">识图</p>
      <div class="messages" id="messages" aria-live="polite"></div>
      <p class="empty" id="empty" hidden>先选一张图，再问它看见了什么。本机模型最多两张。</p>

      <p class="field-label" id="quick-label">快捷问题</p>
      <div class="chips" id="quick-chips" role="group" aria-labelledby="quick-label">
        <button type="button" class="chip" data-q="这张图里有什么？">图里有什么</button>
        <button type="button" class="chip" data-q="用一句话描述这张图。">一句话描述</button>
        <button type="button" class="chip" data-q="图上的文字读出来。">读文字</button>
      </div>

      <div class="thumbs" id="thumbs" hidden></div>

      <div class="composer">
        <label class="sr-only" for="prompt">问题</label>
        <textarea id="prompt" rows="2" maxlength="800" placeholder="选图后写问题…" autocomplete="off"></textarea>
        <div class="btn-row">
          <button type="button" class="btn btn-ghost" id="btn-album">相册</button>
          <button type="button" class="btn btn-ghost" id="btn-camera">拍照</button>
          <button type="button" class="btn btn-primary" id="btn-send">发送</button>
          <button type="button" class="btn btn-ghost" id="btn-clear">清空</button>
        </div>
      </div>
    </section>

    <div class="confirm-bar" id="confirm-bar" hidden>
      <p>清空对话和已选图片？</p>
      <div class="btn-row">
        <button type="button" class="btn btn-danger" id="btn-confirm-clear">清空</button>
        <button type="button" class="btn btn-ghost" id="btn-cancel-clear">取消</button>
      </div>
    </div>

    <footer class="colophon">随造识图 · 数据仅存本机 · 勿硬编码密钥</footer>
  </div>
  <input id="pick-album" class="sr-only" type="file" accept="image/*" tabindex="-1" />
  <input id="pick-camera" class="sr-only" type="file" accept="image/*" capture="environment" tabindex="-1" />
  <script src="./llm-provider-ui.js"><\/script>
  <script src="./main.js"><\/script>
</body>
</html>
`,"llm-provider-ui.js":`/**
 * Shared model switcher for AI chat demos.
 * Requires sepzok.ai.getProviders / selectProvider / onProvidersChange.
 */
(function (global) {
  function byId(id) {
    return document.getElementById(id);
  }

  function renderProviders(view, toast) {
    var row = byId('provider-row');
    var hint = byId('provider-hint');
    if (!row) return;
    row.textContent = '';
    if (!view || !Array.isArray(view.options) || !view.options.length) return;
    view.options.forEach(function (opt) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'provider-chip' + (view.selectedId === opt.id ? ' is-active' : '');
      if (!opt.ready) btn.classList.add('is-muted');
      btn.setAttribute('role', 'tab');
      btn.setAttribute('aria-selected', view.selectedId === opt.id ? 'true' : 'false');
      btn.textContent = opt.label;
      btn.addEventListener('click', function () {
        void selectProvider(opt, toast);
      });
      row.appendChild(btn);
    });
    var selected = null;
    for (var i = 0; i < view.options.length; i += 1) {
      if (view.options[i].id === view.selectedId) selected = view.options[i];
    }
    if (hint) {
      if (selected && !selected.ready && selected.hint) {
        hint.textContent = selected.hint;
        hint.hidden = false;
      } else {
        hint.hidden = true;
        hint.textContent = '';
      }
    }
  }

  function hasProviderBridge() {
    return typeof sepzok !== 'undefined' && sepzok.ai &&
      typeof sepzok.ai.getProviders === 'function' &&
      typeof sepzok.ai.selectProvider === 'function';
  }

  async function refreshProviders(toast) {
    if (!hasProviderBridge()) return;
    try {
      renderProviders(await sepzok.ai.getProviders(), toast);
    } catch (err) {
      var hint = byId('provider-hint');
      if (hint) {
        hint.textContent = err && err.message ? err.message : '无法读取模型列表';
        hint.hidden = false;
      }
    }
  }

  async function selectProvider(opt, toast) {
    if (!hasProviderBridge()) return;
    try {
      var view = await sepzok.ai.selectProvider(opt.id);
      renderProviders(view, toast);
      if (toast) toast('已切换为「' + opt.label + '」', 'ok');
    } catch (err) {
      if (toast) toast(err && err.message ? err.message : '切换失败', 'error');
    }
  }

  global.installLlmProviderSwitcher = function (toast) {
    void refreshProviders(toast);
    if (typeof sepzok !== 'undefined' && sepzok.ai &&
      typeof sepzok.ai.onProvidersChange === 'function') {
      sepzok.ai.onProvidersChange(function () {
        void refreshProviders(toast);
      });
    }
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'visible') {
        void refreshProviders(toast);
      }
    });
  };
})(typeof window !== 'undefined' ? window : globalThis);
`,"main.js":`/**
 * 随造识图 — commercial demo: sepzok.ai.chat with images
 * storage: sepzap-demo-ai-chat-vision-
 */
const PREFIX = 'sepzap-demo-ai-chat-vision-';
const KEYS = { messages: PREFIX + 'messages', draft: PREFIX + 'draft' };
const MAX_IMAGES = 2;
const PICK_INPUT_FOCUS_CANCEL_MS = 1500;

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

function hasChat() {
  return typeof sepzok !== 'undefined' && sepzok.ai && typeof sepzok.ai.chat === 'function';
}
function hasProviderBridge() {
  return typeof sepzok !== 'undefined' && sepzok.ai &&
    typeof sepzok.ai.getProviders === 'function';
}
function selectedLlmProvider(view) {
  if (!view || !Array.isArray(view.options)) return null;
  for (var i = 0; i < view.options.length; i += 1) {
    if (view.options[i].id === view.selectedId) return view.options[i];
  }
  return null;
}
async function refreshChatReadiness() {
  var pill = byId('conn-pill');
  if (!pill) return;
  pill.classList.remove('is-ok', 'is-err');
  if (!hasChat()) {
    showBanner('当前环境无 sepzok.ai.chat。请授权 chat_completions；安装版可选本机模型。勿硬编码 Key。');
    pill.textContent = '未连接';
    pill.classList.add('is-err');
    return;
  }
  if (!hasProviderBridge()) {
    showBanner('');
    pill.textContent = '已连接';
    pill.classList.add('is-ok');
    return;
  }
  try {
    var view = await sepzok.ai.getProviders();
    var selected = selectedLlmProvider(view);
    if (selected && !selected.ready) {
      pill.textContent = '未就绪';
      pill.classList.add('is-err');
      showBanner(selected.hint || '当前模型未就绪。请到设置 → AI 配置支持识图的官方模型。');
      return;
    }
    showBanner('');
    pill.textContent = '已连接';
    pill.classList.add('is-ok');
  } catch (err) {
    pill.textContent = '未连接';
    pill.classList.add('is-err');
    showBanner(err && err.message ? err.message : '无法读取模型状态');
  }
}

async function ensureCameraPermission() {
  if (typeof window.requestHostPermission === 'function') {
    var st = await window.requestHostPermission('camera');
    if (st === 'denied' || st === 'prompt') {
      throw new Error('需允许使用相机');
    }
  }
}

function pickImageFiles(inputEl, mode) {
  var ready = mode === 'camera' ? ensureCameraPermission() : Promise.resolve();
  return ready.then(function () {
    inputEl.value = '';
    if (mode === 'camera') {
      inputEl.setAttribute('accept', 'image/*');
      inputEl.setAttribute('capture', 'environment');
    } else {
      inputEl.setAttribute('accept', 'image/*');
      inputEl.removeAttribute('capture');
    }
    return new Promise(function (resolve, reject) {
      var settled = false;
      function finish(files) {
        if (settled) return;
        settled = true;
        inputEl.removeEventListener('change', onChange);
        window.removeEventListener('focus', onFocus);
        resolve(files);
      }
      function onChange() {
        finish(inputEl.files ? Array.from(inputEl.files) : []);
      }
      function onFocus() {
        window.setTimeout(function () {
          if (!settled) finish([]);
        }, PICK_INPUT_FOCUS_CANCEL_MS);
      }
      inputEl.addEventListener('change', onChange, { once: true });
      window.addEventListener('focus', onFocus, { once: true });
      try {
        inputEl.click();
      } catch (err) {
        settled = true;
        inputEl.removeEventListener('change', onChange);
        window.removeEventListener('focus', onFocus);
        reject(err instanceof Error ? err : new Error('无法打开图片选择器'));
      }
    });
  });
}

function fileToDataUrl(file) {
  if (!file || file.size === 0) return Promise.reject(new Error('图片文件为空，请重试'));
  return new Promise(function (resolve, reject) {
    var reader = new FileReader();
    reader.onload = function () {
      if (typeof reader.result === 'string') resolve(reader.result);
      else reject(new Error('读取图片失败'));
    };
    reader.onerror = function () { reject(new Error('读取图片失败')); };
    reader.readAsDataURL(file);
  });
}

function buildUserMessage(text, dataUrls) {
  var urls = (dataUrls || []).slice(0, MAX_IMAGES);
  if (!urls.length) return { role: 'user', content: text || '' };
  var parts = [];
  if (text && String(text).trim()) parts.push({ type: 'text', text: String(text).trim() });
  urls.forEach(function (url) {
    parts.push({ type: 'image_url', image_url: { url: url } });
  });
  return { role: 'user', content: parts };
}

function userPreview(content) {
  if (typeof content === 'string') return content;
  if (!Array.isArray(content)) return '';
  var texts = [];
  content.forEach(function (part) {
    if (part && part.type === 'text' && part.text) texts.push(part.text);
  });
  var n = content.filter(function (p) { return p && p.type === 'image_url'; }).length;
  return (n ? '（' + n + ' 张图）' : '') + (texts.length ? ' ' + texts.join(' ') : '');
}

function imageUrlsOf(content) {
  if (!Array.isArray(content)) return [];
  return content.map(function (p) {
    return p && p.type === 'image_url' && p.image_url ? p.image_url.url : '';
  }).filter(Boolean);
}

var pendingImages = [];
var messages = loadJSON(KEYS.messages, []);
if (!Array.isArray(messages)) messages = [];

function renderThumbs() {
  var box = byId('thumbs');
  box.textContent = '';
  box.hidden = pendingImages.length === 0;
  pendingImages.forEach(function (url, idx) {
    var wrap = document.createElement('div');
    wrap.className = 'thumb';
    var img = document.createElement('img');
    img.src = url;
    img.alt = '已选图片 ' + (idx + 1);
    var x = document.createElement('button');
    x.type = 'button';
    x.className = 'thumb-x';
    x.setAttribute('aria-label', '去掉这张图');
    x.textContent = '×';
    x.onclick = function () {
      pendingImages.splice(idx, 1);
      renderThumbs();
    };
    wrap.appendChild(img);
    wrap.appendChild(x);
    box.appendChild(wrap);
  });
}

function renderMessages(list) {
  var box = byId('messages');
  var empty = byId('empty');
  box.textContent = '';
  if (!list.length) { empty.hidden = false; return; }
  empty.hidden = true;
  list.forEach(function (m) {
    var el = document.createElement('div');
    el.className = 'bubble ' + (m.role === 'user' ? 'user' : 'assistant');
    var urls = imageUrlsOf(m.content);
    if (urls.length) {
      var row = document.createElement('div');
      row.className = 'bubble-thumbs';
      urls.forEach(function (url) {
        var img = document.createElement('img');
        img.src = url;
        img.alt = '';
        row.appendChild(img);
      });
      el.appendChild(row);
    }
    var text = document.createElement('div');
    text.textContent = m.role === 'user' ? userPreview(m.content) : (m.content || '');
    el.appendChild(text);
    box.appendChild(el);
  });
  box.scrollTop = box.scrollHeight;
}

async function addFiles(files) {
  var room = MAX_IMAGES - pendingImages.length;
  if (room <= 0) {
    toast('本机识图最多 ' + MAX_IMAGES + ' 张', 'error');
    return;
  }
  var take = files.slice(0, room);
  for (var i = 0; i < take.length; i += 1) {
    pendingImages.push(await fileToDataUrl(take[i]));
  }
  renderThumbs();
  if (files.length > room) toast('只保留前 ' + MAX_IMAGES + ' 张', 'error');
}

installKeyboardAssist();
renderMessages(messages);
byId('prompt').value = loadJSON(KEYS.draft, '') || '';
if (typeof installLlmProviderSwitcher === 'function') {
  installLlmProviderSwitcher(toast);
}
if (!hasChat()) {
  showBanner('当前环境无 sepzok.ai.chat。请授权 chat_completions；安装版可选本机模型。勿硬编码 Key。');
  byId('conn-pill').textContent = '未连接';
  byId('conn-pill').classList.add('is-err');
} else {
  void refreshChatReadiness();
}

byId('quick-chips').addEventListener('click', function (e) {
  var btn = e.target.closest('.chip');
  if (!btn) return;
  document.querySelectorAll('#quick-chips .chip').forEach(function (c) { c.classList.remove('is-active'); });
  btn.classList.add('is-active');
  byId('prompt').value = btn.getAttribute('data-q') || '';
  saveJSON(KEYS.draft, byId('prompt').value);
});
byId('prompt').addEventListener('input', function () { saveJSON(KEYS.draft, byId('prompt').value); });
byId('prompt').addEventListener('paste', function (e) {
  var items = e.clipboardData && e.clipboardData.items;
  if (!items) return;
  var files = [];
  for (var i = 0; i < items.length; i += 1) {
    if (items[i].type && items[i].type.indexOf('image/') === 0) {
      var f = items[i].getAsFile();
      if (f) files.push(f);
    }
  }
  if (!files.length) return;
  e.preventDefault();
  void addFiles(files).catch(function (err) {
    toast(err instanceof Error ? err.message : String(err), 'error');
  });
});

byId('btn-album').onclick = function () {
  void pickImageFiles(byId('pick-album'), 'album').then(addFiles).catch(function (err) {
    toast(err instanceof Error ? err.message : String(err), 'error');
  });
};
byId('btn-camera').onclick = function () {
  void pickImageFiles(byId('pick-camera'), 'camera').then(addFiles).catch(function (err) {
    toast(err instanceof Error ? err.message : String(err), 'error');
  });
};

byId('btn-clear').onclick = function () {
  byId('confirm-bar').hidden = false;
};
byId('btn-cancel-clear').onclick = function () {
  byId('confirm-bar').hidden = true;
};
byId('btn-confirm-clear').onclick = function () {
  messages = [];
  pendingImages = [];
  saveJSON(KEYS.messages, messages);
  renderMessages(messages);
  renderThumbs();
  byId('confirm-bar').hidden = true;
  toast('已清空', 'ok');
};

byId('btn-send').onclick = async function () {
  var prompt = byId('prompt').value.trim();
  if (!pendingImages.length && !prompt) {
    toast('请先选图或输入问题', 'error');
    return;
  }
  if (!pendingImages.length) {
    toast('识图需要至少一张图', 'error');
    return;
  }
  saveJSON(KEYS.draft, prompt);
  if (!hasChat()) { toast('无 sepzok.ai.chat，未发送', 'error'); return; }
  var userMsg = buildUserMessage(prompt || '这张图里有什么？', pendingImages);
  messages.push(userMsg);
  saveJSON(KEYS.messages, messages);
  pendingImages = [];
  renderThumbs();
  byId('prompt').value = '';
  saveJSON(KEYS.draft, '');
  renderMessages(messages);
  var pending = document.createElement('div');
  pending.className = 'bubble assistant is-pending';
  pending.textContent = '正在看图…';
  byId('messages').appendChild(pending);
  byId('empty').hidden = true;
  byId('btn-send').disabled = true;
  toast('请求中…', 'busy');
  try {
    var result = await sepzok.ai.chat({ messages: [userMsg] });
    var data = (result && result.result && result.result.data) || (result && result.data) || result;
    var text = data && data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content;
    pending.remove();
    if (typeof text === 'string' && text.trim()) {
      messages.push({ role: 'assistant', content: text.trim() });
      saveJSON(KEYS.messages, messages);
      renderMessages(messages);
      toast('已收到答复', 'ok');
    } else {
      messages.push({ role: 'assistant', content: '模型返回为空或无法解析。' });
      saveJSON(KEYS.messages, messages);
      renderMessages(messages);
      toast('返回为空', 'error');
    }
  } catch (e) {
    pending.remove();
    var err = e instanceof Error ? e.message : String(e);
    messages.push({ role: 'assistant', content: '出错：' + err });
    saveJSON(KEYS.messages, messages);
    renderMessages(messages);
    toast(err, 'error');
  } finally {
    byId('btn-send').disabled = false;
  }
};
`,"styles.css":`/* Hallmark · pre-emit critique: P5 H5 E5 S5 R4 V5
 * macrostructure: Compact vision desk · tone: warm clay · genre: product-minimal
 * theme: Clay Desk · paper: warm-mist · display: geometric-sans · accent: clay
 * audience: people who want to ask about a photo · use: sepzok.ai.chat with images
 */
:root {
  --color-bg: oklch(97% 0.02 70);
  --color-bg-2: oklch(93% 0.03 65);
  --color-ink: oklch(26% 0.04 55);
  --color-muted: oklch(46% 0.03 55);
  --color-line: oklch(86% 0.025 70);
  --color-accent: oklch(48% 0.12 55);
  --color-accent-ink: oklch(99% 0.01 80);
  --color-accent-soft: oklch(94% 0.04 70);
  --color-surface: oklch(99.5% 0.008 80);
  --color-input: oklch(98% 0.012 75);
  --color-chip: oklch(95% 0.025 70);
  --color-user: oklch(48% 0.12 55);
  --color-assistant: oklch(97% 0.015 70);
  --color-warn: oklch(48% 0.1 70);
  --color-warn-soft: oklch(95% 0.04 85);
  --color-danger: oklch(48% 0.14 25);
  --color-danger-soft: oklch(95% 0.03 25);
  --color-ok: oklch(42% 0.1 160);
  --color-ok-soft: oklch(95% 0.03 160);
  --color-shadow: oklch(26% 0.04 55 / 0.1);

  --space-md: 16px; --space-lg: 24px;
  --radius-sm: 10px; --radius-md: 14px; --radius-lg: 22px; --radius-pill: 999px;
  --touch: 44px; --vvh: 100dvh; --vv-offset-top: 0px;
  --ease: cubic-bezier(0.22, 1, 0.36, 1); --dur-fast: 150ms; --dur-mid: 280ms;
  --font-display: "Avenir Next", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif;
  --font-body: "Avenir Next", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif;
}
html, body {
  background:
    radial-gradient(720px 360px at 8% -8%, var(--color-accent-soft), transparent 55%),
    linear-gradient(165deg, var(--color-bg), var(--color-bg-2));
}

*,*::before,*::after{box-sizing:border-box}
html,body{margin:0;min-height:100%;overflow-x:clip;color:var(--color-ink);font-family:var(--font-body);font-size:16px;line-height:1.5;-webkit-tap-highlight-color:transparent}
button,input,textarea{font:inherit;color:inherit;appearance:none;-webkit-appearance:none}
button{border:0;background:none;cursor:pointer;padding:0}
input,textarea{width:100%;border:1px solid var(--color-line);border-radius:var(--radius-sm);padding:10px 14px;background:var(--color-input);min-height:var(--touch)}
textarea{resize:vertical;line-height:1.45}
input:focus-visible,textarea:focus-visible,button:focus-visible{outline:2px solid var(--color-accent);outline-offset:2px}
.app{min-height:var(--vvh);max-width:440px;margin:0 auto;padding:calc(var(--space-md) + var(--safe-t, env(safe-area-inset-top, 0px))) var(--space-md) calc(var(--space-lg) + env(safe-area-inset-bottom,0px));display:flex;flex-direction:column;gap:var(--space-md)}
.mast{display:grid;grid-template-columns:1fr auto;gap:var(--space-sm);align-items:start}
.brand{margin:0;font-family:var(--font-display);font-weight:750;font-size:clamp(1.65rem,5vw,2.1rem);letter-spacing:-0.03em;line-height:1.15}
.tagline{margin:4px 0 0;color:var(--color-muted);font-size:.9rem}
.pill{display:inline-flex;align-items:center;justify-content:center;min-height:32px;padding:0 12px;border-radius:var(--radius-pill);border:1px solid var(--color-line);background:var(--color-surface);font-size:.78rem;font-weight:650;color:var(--color-muted);white-space:nowrap;align-self:start}
.pill.is-ok{color:var(--color-ok);border-color:color-mix(in oklab,var(--color-ok) 35%,var(--color-line));background:var(--color-ok-soft)}
.pill.is-err{color:var(--color-danger);border-color:color-mix(in oklab,var(--color-danger) 35%,var(--color-line));background:var(--color-danger-soft)}
.banner{padding:12px 14px;border-radius:var(--radius-md);border:1px solid color-mix(in oklab,var(--color-warn) 40%,var(--color-line));background:var(--color-warn-soft);color:var(--color-warn);font-size:.9rem;animation:fade-up var(--dur-mid) var(--ease)}
.banner[hidden]{display:none!important}
.toast{position:sticky;top:calc(8px + var(--safe-t, env(safe-area-inset-top, 0px)));z-index:40;padding:12px 14px;border-radius:var(--radius-md);background:var(--color-ink);color:var(--color-accent-ink);font-size:.9rem;box-shadow:0 10px 28px var(--color-shadow);transition:opacity var(--dur-mid) var(--ease),transform var(--dur-mid) var(--ease)}
.toast[hidden]{display:none!important}
.toast.is-ok{background:var(--color-ok)}.toast.is-err{background:var(--color-danger)}.toast.is-busy{background:var(--color-accent)}
.stage{background:var(--color-surface);border:1px solid var(--color-line);border-radius:var(--radius-lg);box-shadow:0 1px 0 oklch(28% .03 40 / .03),0 14px 36px var(--color-shadow);padding:var(--space-lg) var(--space-md);animation:fade-up var(--dur-mid) var(--ease)}
.stage-kicker{margin:0 0 8px;font-size:.78rem;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:var(--color-accent)}
.field-label{display:block;margin:0 0 8px;font-size:.9rem;font-weight:650}
.chips{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:12px}
.chip{min-height:var(--touch);padding:0 16px;border-radius:var(--radius-pill);border:1px solid var(--color-line);background:var(--color-chip);font-weight:650;font-size:.92rem;transition:transform var(--dur-fast) var(--ease),background var(--dur-fast) var(--ease),border-color var(--dur-fast) var(--ease),color var(--dur-fast) var(--ease)}
.chip:hover{border-color:var(--color-accent)}.chip:active{transform:translateY(1px)}
.chip.is-active{background:var(--color-accent);border-color:var(--color-accent);color:var(--color-accent-ink)}
.btn{display:inline-flex;align-items:center;justify-content:center;min-height:var(--touch);padding:0 18px;border-radius:var(--radius-md);font-weight:700;transition:transform var(--dur-fast) var(--ease),opacity var(--dur-fast) var(--ease),background var(--dur-fast) var(--ease)}
.btn:active{transform:translateY(1px)}.btn:disabled{opacity:.45;cursor:not-allowed}
.btn-primary{background:var(--color-accent);color:var(--color-accent-ink)}
.btn-ghost{background:transparent;border:1px solid var(--color-line);color:var(--color-ink)}
.btn-danger{background:var(--color-danger-soft);color:var(--color-danger);border:1px solid color-mix(in oklab,var(--color-danger) 30%,var(--color-line))}
.btn-row{display:flex;flex-wrap:wrap;gap:8px}.btn-row .btn{flex:1 1 100px}
.empty{margin:0;padding:20px 12px;text-align:center;color:var(--color-muted);font-size:.92rem}
.empty[hidden]{display:none!important}
@keyframes fade-up{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:translateY(0)}}
@media (prefers-reduced-motion:reduce){*,*::before,*::after{animation-duration:.01ms!important;transition-duration:.01ms!important}}
.sr-only{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);border:0}
.colophon{margin:0;text-align:center;color:var(--color-muted);font-size:.78rem}
.chat-stage { display: flex; flex-direction: column; gap: 12px; flex: 1; min-height: 0; }
.messages {
  display: flex; flex-direction: column; gap: 10px;
  min-height: 200px; max-height: min(42vh, 380px);
  overflow-y: auto; padding: 4px 2px;
}
.bubble {
  max-width: 92%; padding: 12px 14px; border-radius: 16px;
  font-size: 0.95rem; line-height: 1.45;
  animation: fade-up var(--dur-mid) var(--ease);
  white-space: pre-wrap; word-break: break-word;
}
.bubble.user {
  align-self: flex-end; background: var(--color-user);
  color: var(--color-accent-ink); border-bottom-right-radius: 6px;
}
.bubble.assistant {
  align-self: flex-start; background: var(--color-assistant);
  border: 1px solid var(--color-line); border-bottom-left-radius: 6px;
}
.bubble.is-pending { opacity: 0.7; }
.bubble-thumbs { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 8px; }
.bubble-thumbs img { width: 64px; height: 64px; object-fit: cover; border-radius: 8px; }
.composer { display: flex; flex-direction: column; gap: 10px; }
.composer textarea { min-height: 72px; }
.thumbs { display: flex; flex-wrap: wrap; gap: 8px; }
.thumbs[hidden]{display:none!important}
.thumb {
  position: relative; width: 72px; height: 72px;
  border-radius: 12px; overflow: hidden; border: 1px solid var(--color-line);
}
.thumb img { width: 100%; height: 100%; object-fit: cover; display: block; }
.thumb-x {
  position: absolute; top: 4px; right: 4px;
  min-width: 28px; min-height: 28px; padding: 0;
  border-radius: 999px; background: var(--color-ink); color: var(--color-accent-ink);
  font-size: 14px; font-weight: 700; line-height: 1;
}
.confirm-bar {
  padding: 14px; border-radius: var(--radius-md);
  border: 1px solid var(--color-line); background: var(--color-surface);
}
.confirm-bar[hidden]{display:none!important}
.confirm-bar p { margin: 0 0 10px; font-weight: 650; }
.provider-stage{display:flex;flex-direction:column;gap:8px}
.provider-kicker{margin:0;font-size:.78rem;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:var(--color-accent)}
.provider-row{display:flex;flex-wrap:wrap;gap:8px;align-items:start}
.provider-chip{min-height:var(--touch);padding:0 14px;border-radius:var(--radius-pill);border:1px solid var(--color-line);background:var(--color-chip);font-weight:650;font-size:.88rem}
.provider-chip.is-active{background:var(--color-accent);border-color:var(--color-accent);color:var(--color-accent-ink)}
.provider-chip.is-muted{opacity:.55}
.provider-hint{margin:0;font-size:.85rem;color:var(--color-warn)}
.provider-hint[hidden],#provider-row:empty{display:none!important}
`},requestedCapabilities:[{connectionId:`sepzok-llm`,capabilities:[`chat_completions`],description:`宿主对话接口 chat`}]},"demo-alert":{entry:`index.html`,files:{"index.html":`<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover, interactive-widget=resizes-content" />
  <meta name="color-scheme" content="light" />
  <title>全屏唤起</title>
  <link rel="stylesheet" href="./styles.css" />
</head>
<body>
  <div class="app" id="app">
    <header class="mast">
      <div class="mast-text">
        <p class="brand">全屏唤起</p>
        <p class="tagline">沉浸打断，把人拉回现场</p>
      </div>
      <span class="pill" id="cap-pill" aria-live="polite">能力检测</span>
    </header>
    <div class="banner" id="api-banner" hidden></div>
    <div class="toast" id="toast" role="status" aria-live="polite" hidden></div>
    <section class="stage" aria-labelledby="alert-title">
      <div class="pulse-bar" aria-hidden="true"></div>
      <p class="stage-kicker">唤起</p>
      <h1 id="alert-title" class="stage-title">立即或延后</h1>
      <p class="stage-lead">与托盘通知不同：全屏打断更强。调度前看 capabilities；只用 sepzok.alert。</p>
      <p class="field-label" id="dur-label">延后时长</p>
      <div class="dur-row" id="delay-chips" role="group" aria-labelledby="dur-label">
        <button type="button" class="chip" data-ms="10000">10 秒</button>
        <button type="button" class="chip is-active" data-ms="20000">20 秒</button>
        <button type="button" class="chip" data-ms="60000">1 分钟</button>
      </div>
      <label class="field-label" for="title">标题</label>
      <input id="title" class="field" value="回来开工" autocomplete="off" maxlength="80" />
      <label class="field-label" for="body">正文</label>
      <input id="body" class="field" value="全屏唤起：该回到当前任务了" autocomplete="off" maxlength="160" />
      <div class="btn-row spaced">
        <button type="button" class="btn btn-primary" id="btn-present">立即全屏</button>
        <button type="button" class="btn btn-ghost" id="btn-schedule">延后调度</button>
      </div>
      <button type="button" class="btn btn-danger btn-block spaced-top" id="btn-cancel">取消全部</button>
    </section>
    <section class="stage" aria-labelledby="log-title">
      <p class="stage-kicker">结果</p>
      <h2 id="log-title" class="stage-title stage-title-sm">操作记录</h2>
      <ul class="log" id="log"></ul>
      <p class="empty" id="log-empty" hidden>还没有操作记录。</p>
    </section>
    <footer class="colophon">全屏唤起 · sepzok.alert · 数据只在本机</footer>
  </div>
  <script src="./main.js"><\/script>
</body>
</html>
`,"main.js":`/**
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
`,"styles.css":`/* Hallmark · pre-emit critique: P5 H5 E5 S5 R4 V5
 * macrostructure: Mast + pulse stage + chips · tone: signal coral · genre: zhuanchang-craft
 * theme: Signal Coral · paper: blush-sand · display: rounded-sans · accent: coral
 * audience: people who need a strong interrupt · use: sepzok.alert product
 */
:root {
  --color-bg: oklch(97% 0.02 35);
  --color-bg-2: oklch(93% 0.035 30);
  --color-ink: oklch(26% 0.04 30);
  --color-muted: oklch(48% 0.03 30);
  --color-line: oklch(86% 0.025 35);
  --color-accent: oklch(55% 0.17 30);
  --color-accent-ink: oklch(99% 0.01 80);
  --color-accent-soft: oklch(94% 0.05 30);
  --color-surface: oklch(99.5% 0.008 40);
  --color-input: oklch(98% 0.012 40);
  --color-chip: oklch(95% 0.03 35);
  --color-warn: oklch(48% 0.1 70);
  --color-warn-soft: oklch(95% 0.04 85);
  --color-danger: oklch(48% 0.14 25);
  --color-danger-soft: oklch(95% 0.03 25);
  --color-ok: oklch(42% 0.09 160);
  --color-ok-soft: oklch(95% 0.03 160);
  --color-shadow: oklch(26% 0.04 30 / 0.1);

  --space-md: 16px; --space-lg: 24px;
  --radius-sm: 10px; --radius-md: 14px; --radius-lg: 22px; --radius-pill: 999px;
  --touch: 44px; --vvh: 100dvh; --vv-offset-top: 0px;
  --ease: cubic-bezier(0.22, 1, 0.36, 1); --dur-fast: 150ms; --dur-mid: 280ms;
  --font-display: "Avenir Next", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif;
  --font-body: "Avenir Next", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif;

  --font-display: "Plus Jakarta Sans", "Avenir Next", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif;
  --font-body: "Plus Jakarta Sans", "Avenir Next", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif;
}
html, body {
  background:
    radial-gradient(800px 380px at 100% 0%, var(--color-accent-soft), transparent 55%),
    linear-gradient(165deg, var(--color-bg), var(--color-bg-2));
}

*,*::before,*::after{box-sizing:border-box}
html,body{margin:0;min-height:100%;overflow-x:clip;color:var(--color-ink);font-family:var(--font-body);font-size:16px;line-height:1.5;-webkit-tap-highlight-color:transparent}
button,input,textarea{font:inherit;color:inherit;appearance:none;-webkit-appearance:none}
button{border:0;background:none;cursor:pointer;padding:0}
input,textarea{width:100%;border:1px solid var(--color-line);border-radius:var(--radius-sm);padding:10px 14px;background:var(--color-input);min-height:var(--touch)}
textarea{resize:vertical;line-height:1.45}
input:focus-visible,textarea:focus-visible,button:focus-visible{outline:2px solid var(--color-accent);outline-offset:2px}
.app{min-height:var(--vvh);max-width:440px;margin:0 auto;padding:calc(var(--space-md) + var(--safe-t, env(safe-area-inset-top, 0px))) var(--space-md) calc(var(--space-lg) + env(safe-area-inset-bottom,0px));display:flex;flex-direction:column;gap:var(--space-md)}
.mast{display:grid;grid-template-columns:1fr auto;gap:var(--space-sm);align-items:start}
.brand{margin:0;font-family:var(--font-display);font-weight:750;font-size:clamp(1.65rem,5vw,2.1rem);letter-spacing:-0.03em;line-height:1.15}
.tagline{margin:4px 0 0;color:var(--color-muted);font-size:.9rem}
.pill{display:inline-flex;align-items:center;justify-content:center;min-height:32px;padding:0 12px;border-radius:var(--radius-pill);border:1px solid var(--color-line);background:var(--color-surface);font-size:.78rem;font-weight:650;color:var(--color-muted);white-space:nowrap;align-self:start}
.pill.is-ok{color:var(--color-ok);border-color:color-mix(in oklab,var(--color-ok) 35%,var(--color-line));background:var(--color-ok-soft)}
.pill.is-err{color:var(--color-danger);border-color:color-mix(in oklab,var(--color-danger) 35%,var(--color-line));background:var(--color-danger-soft)}
.banner{padding:12px 14px;border-radius:var(--radius-md);border:1px solid color-mix(in oklab,var(--color-warn) 40%,var(--color-line));background:var(--color-warn-soft);color:var(--color-warn);font-size:.9rem;animation:fade-up var(--dur-mid) var(--ease)}
.banner[hidden]{display:none!important}
.toast{position:sticky;top:calc(8px + var(--safe-t, env(safe-area-inset-top, 0px)));z-index:40;padding:12px 14px;border-radius:var(--radius-md);background:var(--color-ink);color:var(--color-accent-ink);font-size:.9rem;box-shadow:0 10px 28px var(--color-shadow);transition:opacity var(--dur-mid) var(--ease),transform var(--dur-mid) var(--ease)}
.toast[hidden]{display:none!important}
.toast.is-ok{background:var(--color-ok)}.toast.is-err{background:var(--color-danger)}.toast.is-busy{background:var(--color-accent)}
.stage{background:var(--color-surface);border:1px solid var(--color-line);border-radius:var(--radius-lg);box-shadow:0 1px 0 oklch(28% .03 40 / .03),0 14px 36px var(--color-shadow);padding:var(--space-lg) var(--space-md);animation:fade-up var(--dur-mid) var(--ease)}
.stage-kicker{margin:0 0 8px;font-size:.78rem;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:var(--color-accent)}
.stage-title{margin:0;font-family:var(--font-display);font-weight:750;font-size:clamp(1.35rem,4vw,1.7rem);letter-spacing:-.02em}
.stage-lead{margin:8px 0 16px;color:var(--color-muted);font-size:.9rem}
.field-label{display:block;margin:0 0 8px;font-size:.9rem;font-weight:650}
.dur-row,.chips{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:16px}
.chip{min-height:var(--touch);padding:0 16px;border-radius:var(--radius-pill);border:1px solid var(--color-line);background:var(--color-chip);font-weight:650;font-size:.92rem;transition:transform var(--dur-fast) var(--ease),background var(--dur-fast) var(--ease),border-color var(--dur-fast) var(--ease),color var(--dur-fast) var(--ease)}
.chip:hover{border-color:var(--color-accent)}.chip:active{transform:translateY(1px)}
.chip.is-active{background:var(--color-accent);border-color:var(--color-accent);color:var(--color-accent-ink)}
.chip:disabled{opacity:.45;cursor:not-allowed}
.btn{display:inline-flex;align-items:center;justify-content:center;min-height:var(--touch);padding:0 18px;border-radius:var(--radius-md);font-weight:700;transition:transform var(--dur-fast) var(--ease),opacity var(--dur-fast) var(--ease),background var(--dur-fast) var(--ease)}
.btn:active{transform:translateY(1px)}.btn:disabled{opacity:.45;cursor:not-allowed}
.btn-primary{background:var(--color-accent);color:var(--color-accent-ink)}
.btn-ghost{background:transparent;border:1px solid var(--color-line);color:var(--color-ink)}
.btn-danger{background:var(--color-danger-soft);color:var(--color-danger);border:1px solid color-mix(in oklab,var(--color-danger) 30%,var(--color-line))}
.btn-quiet{background:transparent;color:var(--color-muted);min-height:40px;font-weight:600}
.btn-block{width:100%}.btn-row{display:flex;flex-wrap:wrap;gap:8px}.btn-row .btn{flex:1 1 120px}
.empty{margin:0;padding:20px 12px;text-align:center;color:var(--color-muted);font-size:.92rem}
.empty[hidden],.log[hidden]{display:none!important}
@keyframes fade-up{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:translateY(0)}}
@media (prefers-reduced-motion:reduce){*,*::before,*::after{animation-duration:.01ms!important;transition-duration:.01ms!important}}
.sr-only{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);border:0}
.colophon{margin:0;text-align:center;color:var(--color-muted);font-size:.78rem}
.field{margin-bottom:12px}

.pulse-bar {
  height: 4px; border-radius: var(--radius-pill); margin: 0 0 16px;
  background: linear-gradient(90deg, transparent, var(--color-accent), transparent);
  background-size: 200% 100%;
  animation: pulse-slide 1.8s var(--ease) infinite;
}
@keyframes pulse-slide {
  0% { background-position: 100% 0; opacity: 0.55; }
  50% { opacity: 1; }
  100% { background-position: -100% 0; opacity: 0.55; }
}
.log { list-style: none; margin: 12px 0 0; padding: 0; display: flex; flex-direction: column; gap: 8px; }
.log-item {
  display: grid; gap: 2px; padding: 12px 14px; border-radius: var(--radius-md);
  border: 1px solid var(--color-line); background: var(--color-input);
  animation: fade-up var(--dur-mid) var(--ease);
}
.log-item strong { font-size: 0.95rem; }
.log-item span { font-size: 0.82rem; color: var(--color-muted); }

.btn-row.spaced { margin-top: 16px; }
.spaced-top { margin-top: 8px; }
.stage-title-sm { font-size: 1.25rem; }
`}},"demo-app-theme":{entry:`index.html`,files:{"index.html":`<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover, interactive-widget=resizes-content" />
  <meta name="color-scheme" content="light" />
  <meta name="theme-color" content="#f4f6fa" />
  <title>应用内换色</title>
  <link rel="stylesheet" href="./styles.css" />
</head>
<body>
  <div class="app" id="app">
    <header class="mast">
      <div>
        <p class="brand">应用内换色</p>
        <p class="tagline">浅色、深色或跟随系统</p>
      </div>
      <span class="pill" id="cap-pill">浅色</span>
    </header>
    <div class="toast" id="toast" role="status" aria-live="polite" hidden></div>
    <section class="stage">
      <p class="stage-kicker">这一页</p>
      <h1 class="stage-title">换一种底</h1>
      <p class="stage-lead">设置里没有单独一项。整机浅色深色仍在设置 → 显示。这里只改这一页。</p>
      <div class="chips" id="modes" role="tablist" aria-label="颜色">
        <button type="button" class="chip" data-mode="light">浅色</button>
        <button type="button" class="chip" data-mode="dark">深色</button>
        <button type="button" class="chip" data-mode="system">跟随系统</button>
      </div>
      <p class="result" id="hint">—</p>
    </section>
    <footer class="colophon">应用内换色 · 数据只在本机</footer>
  </div>
  <script src="./main.js"><\/script>
</body>
</html>
`,"main.js":`/**
 * 应用内换色 — app-theme-switch
 * storage: sepzap-demo-app-theme-mode
 */
var THEME_KEY = 'pocket-demo-app-theme-mode'

function byId(id) { return document.getElementById(id) }
var toastTimer = null
function toast(msg) {
  var el = byId('toast')
  if (!el) return
  el.hidden = !msg
  el.textContent = msg || ''
  if (toastTimer) clearTimeout(toastTimer)
  if (msg) toastTimer = setTimeout(function () { el.hidden = true }, 1800)
}

function readMode() {
  try {
    var raw = localStorage.getItem(THEME_KEY)
    if (raw === 'light' || raw === 'dark' || raw === 'system') return raw
  } catch (e) {}
  return 'system'
}
function resolvedScheme(mode) {
  if (mode === 'light' || mode === 'dark') return mode
  return typeof matchMedia === 'function' && matchMedia('(prefers-color-scheme: dark)').matches
    ? 'dark'
    : 'light'
}
function applyTheme(mode) {
  var scheme = resolvedScheme(mode)
  document.documentElement.dataset.theme = scheme
  document.documentElement.style.colorScheme = scheme
  var meta = document.querySelector('meta[name="theme-color"]')
  var bg = scheme === 'dark' ? '#14201a' : '#f4f6fa'
  if (meta) meta.setAttribute('content', bg)
  var labels = { light: '浅色', dark: '深色', system: '跟随系统' }
  byId('cap-pill').textContent = labels[mode] || mode
  byId('hint').textContent = '当前按「' + labels[mode] + '」显示为' + (scheme === 'dark' ? '深色' : '浅色') + '。'
  document.querySelectorAll('#modes .chip').forEach(function (btn) {
    btn.classList.toggle('is-active', btn.getAttribute('data-mode') === mode)
  })
}

var mode = readMode()
applyTheme(mode)
byId('modes').addEventListener('click', function (e) {
  var btn = e.target.closest('.chip')
  if (!btn) return
  mode = btn.getAttribute('data-mode') || 'system'
  try { localStorage.setItem(THEME_KEY, mode) } catch (err) {}
  applyTheme(mode)
  toast('已换')
})
if (typeof matchMedia === 'function') {
  var mq = matchMedia('(prefers-color-scheme: dark)')
  var onChange = function () {
    if (readMode() === 'system') applyTheme('system')
  }
  if (mq.addEventListener) mq.addEventListener('change', onChange)
  else if (mq.addListener) mq.addListener(onChange)
}
`,"styles.css":`/* Hallmark · pre-emit critique: P4 H5 E4 S4 R5 V4
 * macrostructure: Swatch desk
 * theme: Cool gray / ink
 */
:root {
  --color-bg: #f4f6fa;
  --color-bg-2: #e8edf4;
  --color-ink: #1a2233;
  --color-muted: #5c677a;
  --color-line: #d8dee9;
  --color-accent: #2563eb;
  --color-accent-ink: #f8fafc;
  --color-surface: #ffffff;
  --color-chip: #e8edf4;
  --color-result: #f4f6fa;
  --color-shadow: rgb(26 34 51 / 0.1);
  --space-md: 16px; --space-lg: 24px;
  --radius-md: 14px; --radius-lg: 22px; --radius-pill: 999px;
  --touch: 44px; --vvh: 100dvh;
  --font-display: "PingFang SC", "Hiragino Sans GB", "Noto Sans SC", sans-serif;
  --font-body: "PingFang SC", "Hiragino Sans GB", sans-serif;
}
html[data-theme="dark"] {
  --color-bg: #14201a;
  --color-bg-2: #0e1612;
  --color-ink: #eef3ef;
  --color-muted: #9aa89f;
  --color-line: #2a3831;
  --color-accent: #6fbf9a;
  --color-accent-ink: #0e1612;
  --color-surface: #1b2721;
  --color-chip: #22302a;
  --color-result: #18241e;
  --color-shadow: rgb(0 0 0 / 0.35);
}
*,*::before,*::after{box-sizing:border-box}
html,body{margin:0;min-height:100%;overflow-x:clip;color:var(--color-ink);font-family:var(--font-body);font-size:16px;line-height:1.5;background:linear-gradient(180deg,var(--color-bg),var(--color-bg-2));-webkit-tap-highlight-color:transparent}
button{font:inherit;color:inherit;appearance:none;-webkit-appearance:none;border:0;background:none;cursor:pointer;padding:0}
button:focus-visible{outline:2px solid var(--color-accent);outline-offset:2px}
.app{min-height:var(--vvh);max-width:440px;margin:0 auto;padding:calc(var(--space-md) + var(--safe-t, env(safe-area-inset-top, 0px))) var(--space-md) calc(var(--space-lg) + env(safe-area-inset-bottom,0px));display:flex;flex-direction:column;gap:var(--space-md)}
.mast{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:12px;align-items:start}
.brand{margin:0;font-family:var(--font-display);font-weight:750;font-size:clamp(1.55rem,5vw,2rem);line-height:1.15;font-style:normal;overflow-wrap:anywhere;min-width:0}
.tagline{margin:4px 0 0;color:var(--color-muted);font-size:.9rem}
.pill{display:inline-flex;align-items:center;min-height:32px;padding:0 12px;border-radius:var(--radius-pill);border:1px solid var(--color-line);background:var(--color-surface);font-size:.78rem;font-weight:650;align-self:start}
.toast{position:sticky;top:calc(8px + var(--safe-t, env(safe-area-inset-top, 0px)));z-index:40;padding:12px 14px;border-radius:var(--radius-md);background:var(--color-ink);color:var(--color-accent-ink)}
.toast[hidden]{display:none!important}
.stage{background:var(--color-surface);border:1px solid var(--color-line);border-radius:var(--radius-lg);padding:var(--space-lg) var(--space-md);box-shadow:0 14px 36px var(--color-shadow)}
.stage-kicker{margin:0 0 8px;font-size:.78rem;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:var(--color-accent)}
.stage-title{margin:0;font-family:var(--font-display);font-weight:750;font-size:clamp(1.25rem,4vw,1.55rem);font-style:normal}
.stage-lead{margin:8px 0 16px;color:var(--color-muted);font-size:.9rem}
.chips{display:flex;flex-wrap:wrap;gap:8px;margin:0 0 16px}
.chip{min-height:var(--touch);padding:0 16px;border-radius:var(--radius-pill);border:1px solid var(--color-line);background:var(--color-chip);font-weight:650}
.chip.is-active{background:var(--color-accent);border-color:var(--color-accent);color:var(--color-accent-ink)}
.result{margin:0;padding:14px;border-radius:var(--radius-md);border:1px solid var(--color-line);background:var(--color-result)}
.colophon{margin:0;text-align:center;color:var(--color-muted);font-size:.78rem}
`}},"demo-camera-preview":{entry:`index.html`,files:{"index.html":`<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover, interactive-widget=resizes-content" />
  <meta name="color-scheme" content="light" />
  <title>实时开镜</title>
  <link rel="stylesheet" href="./styles.css" />
</head>
<body>
  <div class="app" id="app">
    <header class="mast">
      <div>
        <p class="brand">实时开镜</p>
        <p class="tagline">本机或其它我的设备</p>
      </div>
      <span class="pill" id="cap-pill">检测中</span>
    </header>
    <div class="banner" id="api-banner" hidden></div>
    <div class="toast" id="toast" role="status" aria-live="polite" hidden></div>

    <section class="stage">
      <p class="stage-kicker">预览</p>
      <h1 class="stage-title">看实时画面</h1>
      <p class="stage-lead">
        点「开始预览」。本机有相机就用本机；没有时会让你选一台已连上的我的设备，对面点允许后就能看到画面。
      </p>
      <figure class="well" id="well">
        <canvas id="preview" width="480" height="360" aria-label="相机预览"></canvas>
        <p class="well-empty" id="well-empty">还没有画面</p>
      </figure>
      <p class="meta" id="meta">未开镜</p>
      <div class="seg" role="group" aria-label="镜头">
        <button type="button" class="seg-btn is-on" id="btn-facing-user" data-facing="user">前置</button>
        <button type="button" class="seg-btn" id="btn-facing-env" data-facing="environment">后置</button>
      </div>
      <div class="btn-row">
        <button type="button" class="btn btn-primary" id="btn-start">开始预览</button>
        <button type="button" class="btn btn-ghost" id="btn-stop" disabled>结束预览</button>
      </div>
    </section>

    <footer class="colophon">实时开镜 · sepzok.camera · 数据只在本机或你已允许的设备之间</footer>
  </div>
  <script src="./main.js"><\/script>
</body>
</html>
`,"main.js":`/**
 * 实时开镜 — builtin demo: sepzok.camera
 * 本机有相机用本机；否则宿主可走「我的设备」同意后拉帧。
 * storage: sepzap-demo-camera-preview-（本演示不写画面）
 */
var PREFIX = 'sepzap-demo-camera-preview-'
var facing = 'user'
var live = false
var unsub = null

function byId(id) {
  return document.getElementById(id)
}

var toastTimer = null
function toast(msg) {
  var el = byId('toast')
  if (!el) return
  el.hidden = !msg
  el.textContent = msg || ''
  if (toastTimer) clearTimeout(toastTimer)
  if (msg) {
    toastTimer = setTimeout(function () {
      el.hidden = true
    }, 2800)
  }
}

function showBanner(msg) {
  var el = byId('api-banner')
  if (!el) return
  el.hidden = !msg
  el.textContent = msg || ''
}

function hasSepzokCamera() {
  return (
    typeof sepzok !== 'undefined' &&
    sepzok.camera &&
    typeof sepzok.camera.start === 'function' &&
    typeof sepzok.camera.subscribe === 'function' &&
    typeof sepzok.camera.stop === 'function'
  )
}

function setPill(kind, text) {
  var el = byId('cap-pill')
  if (!el) return
  el.classList.remove('is-on', 'is-off')
  if (kind === 'on') el.classList.add('is-on')
  if (kind === 'off') el.classList.add('is-off')
  el.textContent = text
}

function setMeta(text) {
  var el = byId('meta')
  if (el) el.textContent = text
}

function setLiveUi(on) {
  live = on
  var well = byId('well')
  var start = byId('btn-start')
  var stop = byId('btn-stop')
  if (well) well.classList.toggle('is-live', on)
  if (start) start.disabled = on
  if (stop) stop.disabled = !on
}

function syncFacingButtons() {
  ;['btn-facing-user', 'btn-facing-env'].forEach(function (id) {
    var btn = byId(id)
    if (!btn) return
    btn.classList.toggle('is-on', btn.getAttribute('data-facing') === facing)
  })
}

async function stopPreview() {
  if (typeof unsub === 'function') {
    try {
      unsub()
    } catch (e) {
      /* ignore */
    }
  }
  unsub = null
  if (hasSepzokCamera()) {
    try {
      await sepzok.camera.stop()
    } catch (e) {
      /* ignore */
    }
  }
  setLiveUi(false)
  setMeta('已结束预览')
  setPill('on', '已就绪')
}

async function startPreview() {
  if (!hasSepzokCamera()) {
    showBanner('当前没有实时开镜能力。请用安装版，或先连上已允许分享相机的我的设备。')
    setPill('off', '不可用')
    return
  }
  showBanner('')
  setPill('off', '开镜中')
  setMeta('正在开镜…')
  try {
    var started = await sepzok.camera.start({
      facing: facing,
      maxEdge: 720,
    })
    if (!started || started.ok === false) {
      var reason = (started && started.reason) || '无法开镜'
      setPill('off', '失败')
      setMeta(reason)
      toast(reason)
      return
    }
    var canvas = byId('preview')
    var ctx = canvas && canvas.getContext('2d')
    if (!ctx) {
      await stopPreview()
      toast('无法绘制预览')
      return
    }
    unsub = sepzok.camera.subscribe(function (frame) {
      var bitmap = frame && frame.bitmap
      if (!bitmap) return
      try {
        canvas.width = bitmap.width
        canvas.height = bitmap.height
        ctx.drawImage(bitmap, 0, 0)
      } finally {
        if (typeof bitmap.close === 'function') bitmap.close()
      }
    })
    setLiveUi(true)
    setPill('on', '预览中')
    setMeta(facing === 'environment' ? '后置画面' : '前置画面')
  } catch (err) {
    var msg = err instanceof Error ? err.message : String(err)
    setPill('off', '失败')
    setMeta(msg)
    toast(msg)
    await stopPreview()
  }
}

function boot() {
  syncFacingButtons()
  if (!hasSepzokCamera()) {
    setPill('off', '不可用')
    showBanner('当前没有实时开镜能力。请用安装版，或先连上已允许分享相机的我的设备。')
    setMeta('桥未注入')
  } else {
    setPill('on', '已就绪')
    setMeta('点「开始预览」')
  }
  byId('btn-start').addEventListener('click', function () {
    void startPreview()
  })
  byId('btn-stop').addEventListener('click', function () {
    void stopPreview()
  })
  ;['btn-facing-user', 'btn-facing-env'].forEach(function (id) {
    byId(id).addEventListener('click', function () {
      if (live) {
        toast('请先结束预览再切换镜头')
        return
      }
      facing = byId(id).getAttribute('data-facing') || 'user'
      syncFacingButtons()
    })
  })
  window.addEventListener('pagehide', function () {
    void stopPreview()
  })
}

boot()
`,"styles.css":`:root {
  --color-bg: #f4f6f8;
  --color-bg-2: #e8eef4;
  --color-ink: #1a2330;
  --color-muted: #5a6a7a;
  --color-line: #d0dae4;
  --color-accent: #2563a8;
  --color-accent-ink: #fff;
  --color-accent-soft: #dbeafe;
  --color-surface: #fff;
  --color-warn: #9a5b12;
  --color-warn-soft: #fff4e5;
  --color-danger: #b42318;
  --color-ok: #0f7a4d;
  --space-md: 16px;
  --space-lg: 24px;
  --radius-sm: 10px;
  --radius-md: 14px;
  --radius-pill: 999px;
  --touch: 44px;
  --vvh: 100dvh;
  --font: "Avenir Next", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif;
}
*, *::before, *::after { box-sizing: border-box; }
html, body {
  margin: 0;
  min-height: 100%;
  color: var(--color-ink);
  font-family: var(--font);
  font-size: 16px;
  line-height: 1.5;
  background: linear-gradient(170deg, var(--color-bg), var(--color-bg-2));
  -webkit-tap-highlight-color: transparent;
}
button {
  font: inherit;
  color: inherit;
  appearance: none;
  -webkit-appearance: none;
  border: 0;
  background: none;
  cursor: pointer;
  padding: 0;
}
button:focus-visible {
  outline: 2px solid var(--color-accent);
  outline-offset: 2px;
}
.app {
  min-height: var(--vvh);
  max-width: 440px;
  margin: 0 auto;
  padding: calc(var(--space-md) + var(--safe-t, env(safe-area-inset-top, 0px))) var(--space-md)
    calc(var(--space-lg) + env(safe-area-inset-bottom, 0px));
  display: flex;
  flex-direction: column;
  gap: var(--space-md);
}
.mast {
  display: grid;
  grid-template-columns: 1fr auto;
  gap: 12px;
  align-items: start;
}
.brand {
  margin: 0;
  font-weight: 750;
  font-size: clamp(1.55rem, 5vw, 2rem);
  letter-spacing: -0.03em;
}
.tagline { margin: 4px 0 0; color: var(--color-muted); font-size: 0.95rem; }
.pill {
  align-self: start;
  padding: 6px 12px;
  border-radius: var(--radius-pill);
  background: var(--color-accent-soft);
  color: var(--color-accent);
  font-size: 0.8rem;
  font-weight: 600;
}
.pill.is-on { background: #d1fae5; color: var(--color-ok); }
.pill.is-off { background: var(--color-warn-soft); color: var(--color-warn); }
.banner {
  padding: 12px 14px;
  border-radius: var(--radius-md);
  background: var(--color-warn-soft);
  color: var(--color-warn);
  font-size: 0.92rem;
}
.toast {
  position: fixed;
  left: 50%;
  bottom: calc(24px + env(safe-area-inset-bottom, 0px));
  transform: translateX(-50%);
  z-index: 20;
  max-width: min(92vw, 360px);
  padding: 10px 14px;
  border-radius: var(--radius-pill);
  background: var(--color-ink);
  color: #fff;
  font-size: 0.9rem;
}
.stage {
  background: var(--color-surface);
  border: 1px solid var(--color-line);
  border-radius: var(--radius-md);
  padding: var(--space-md);
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.stage-kicker {
  margin: 0;
  font-size: 0.75rem;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  color: var(--color-muted);
  font-weight: 650;
}
.stage-title { margin: 0; font-size: 1.25rem; letter-spacing: -0.02em; }
.stage-lead { margin: 0; color: var(--color-muted); font-size: 0.95rem; }
.well {
  margin: 0;
  position: relative;
  aspect-ratio: 4 / 3;
  border-radius: var(--radius-sm);
  overflow: hidden;
  background: #0b1220;
  border: 1px solid var(--color-line);
}
.well canvas {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: contain;
  background: #0b1220;
}
.well-empty {
  position: absolute;
  inset: 0;
  margin: 0;
  display: grid;
  place-items: center;
  color: #9aadc2;
  font-size: 0.95rem;
  pointer-events: none;
}
.well.is-live .well-empty { display: none; }
.meta { margin: 0; color: var(--color-muted); font-size: 0.88rem; }
.seg {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
  padding: 4px;
  border-radius: var(--radius-pill);
  background: var(--color-bg);
}
.seg-btn {
  min-height: var(--touch);
  border-radius: var(--radius-pill);
  font-weight: 600;
  color: var(--color-muted);
}
.seg-btn.is-on {
  background: var(--color-surface);
  color: var(--color-ink);
  box-shadow: 0 1px 2px rgb(26 35 48 / 0.08);
}
.btn-row {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 10px;
}
.btn {
  min-height: var(--touch);
  min-width: 7.5rem;
  padding: 0 16px;
  border-radius: var(--radius-pill);
  font-weight: 650;
}
.btn:disabled { opacity: 0.45; cursor: not-allowed; }
.btn-primary {
  background: var(--color-accent);
  color: var(--color-accent-ink);
}
.btn-ghost {
  background: var(--color-bg);
  color: var(--color-ink);
  border: 1px solid var(--color-line);
}
.colophon {
  margin-top: auto;
  text-align: center;
  color: var(--color-muted);
  font-size: 0.78rem;
}
`},requestedCapabilities:[{connectionId:`sepzok-camera`,capabilities:[`camera_preview`],description:`实时开镜`}]},"demo-canvas-2d":{entry:`index.html`,files:{"index.html":`<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover, interactive-widget=resizes-content" />
  <meta name="color-scheme" content="light" />
  <title>平面小游戏</title>
  <link rel="stylesheet" href="./styles.css" />
</head>
<body>
  <div class="app" id="app">
    <header class="mast">
      <div>
        <p class="brand">平面小游戏</p>
        <p class="tagline">左右点来接金币</p>
      </div>
      <span class="pill" id="score-pill">分 0</span>
    </header>
    <p class="lead">设置里没有单独一项。可以说「做一个左右点来接金币的」。要 3D 再去「做游戏」。</p>
    <div class="stage" id="stage"></div>
    <footer class="colophon">平面小游戏 · 最高分只在本机</footer>
  </div>
  <script src="./main.js"><\/script>
</body>
</html>
`,"main.js":`/**
 * 平面小游戏 — canvas-2d-game
 * storage: sepzap-demo-canvas-2d-best
 */
var KEY = 'pocket-demo-canvas-2d-best'

function loadBest() {
  try {
    var n = parseInt(localStorage.getItem(KEY) || '0', 10)
    return Number.isFinite(n) && n > 0 ? n : 0
  } catch (e) { return 0 }
}
function aabb(a, b) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y
}

var root = document.getElementById('stage')
var pill = document.getElementById('score-pill')
var canvas = document.createElement('canvas')
var ctx = canvas.getContext('2d')
if (!ctx) {
  root.textContent = '当前环境无法创建 Canvas 2D'
} else {
  canvas.setAttribute('aria-label', '2D 游戏舞台')
  root.appendChild(canvas)
  var p = { x: 40, y: 80, w: 24, h: 24, vx: 0 }
  var coin = { x: 180, y: 70, w: 16, h: 16 }
  var score = 0
  var best = loadBest()
  var run = true
  var last = performance.now()
  function size() {
    canvas.width = root.clientWidth || 320
    canvas.height = Math.max(180, Math.round((canvas.width * 9) / 16))
    p.y = Math.round(canvas.height * 0.55)
    coin.y = Math.round(canvas.height * 0.48)
  }
  size()
  window.addEventListener('resize', size)
  canvas.addEventListener('pointerdown', function (ev) {
    p.vx = ev.clientX - canvas.getBoundingClientRect().left < canvas.width / 2 ? -140 : 140
  })
  document.addEventListener('visibilitychange', function () {
    run = document.visibilityState === 'visible'
  })
  function paintScore() {
    pill.textContent = '分 ' + score + ' · 最高 ' + best
  }
  paintScore()
  function frame(now) {
    var dt = Math.min(0.05, (now - last) / 1000)
    last = now
    if (run) {
      p.x = Math.max(0, Math.min(canvas.width - p.w, p.x + p.vx * dt))
      if (aabb(p, coin)) {
        score += 1
        if (score > best) {
          best = score
          try { localStorage.setItem(KEY, String(best)) } catch (e) {}
        }
        coin.x = 24 + Math.random() * Math.max(8, canvas.width - 48)
        paintScore()
      }
    }
    ctx.fillStyle = '#e8eef4'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.fillStyle = '#2b6cb0'
    ctx.fillRect(p.x, p.y, p.w, p.h)
    ctx.fillStyle = '#c9a227'
    ctx.fillRect(coin.x, coin.y, coin.w, coin.h)
    requestAnimationFrame(frame)
  }
  requestAnimationFrame(frame)
}
`,"styles.css":`/* Hallmark · pre-emit critique: P4 H5 E4 S4 R4 V4
 * macrostructure: Playfield card
 * theme: Recess blue
 */
:root {
  --color-bg: oklch(96% 0.025 230);
  --color-bg-2: oklch(91% 0.04 225);
  --color-ink: oklch(24% 0.04 240);
  --color-muted: oklch(45% 0.03 230);
  --color-line: oklch(84% 0.03 230);
  --color-accent: oklch(45% 0.12 250);
  --color-accent-ink: oklch(99% 0.01 230);
  --color-surface: oklch(99% 0.01 230);
  --color-shadow: oklch(24% 0.04 240 / 0.12);
  --space-md: 16px; --space-lg: 24px;
  --radius-lg: 18px; --radius-pill: 999px;
  --vvh: 100dvh;
  --font-display: "Avenir Next Condensed", "PingFang SC", sans-serif;
  --font-body: "Avenir Next", "PingFang SC", sans-serif;
}
*,*::before,*::after{box-sizing:border-box}
html,body{margin:0;min-height:100%;overflow-x:clip;color:var(--color-ink);font-family:var(--font-body);font-size:16px;line-height:1.5;background:linear-gradient(180deg,var(--color-bg),var(--color-bg-2));-webkit-tap-highlight-color:transparent}
.app{min-height:var(--vvh);max-width:440px;margin:0 auto;padding:calc(var(--space-md) + var(--safe-t, env(safe-area-inset-top, 0px))) var(--space-md) calc(var(--space-lg) + env(safe-area-inset-bottom,0px));display:flex;flex-direction:column;gap:12px}
.mast{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:12px;align-items:start}
.brand{margin:0;font-family:var(--font-display);font-weight:750;font-size:clamp(1.55rem,5vw,2rem);letter-spacing:-.03em;line-height:1.15;font-style:normal;overflow-wrap:anywhere;min-width:0}
.tagline{margin:4px 0 0;color:var(--color-muted);font-size:.9rem}
.pill{display:inline-flex;align-items:center;min-height:32px;padding:0 12px;border-radius:var(--radius-pill);border:1px solid var(--color-line);background:var(--color-surface);font-size:.78rem;font-weight:650;align-self:start}
.lead{margin:0;color:var(--color-muted);font-size:.9rem}
.stage{border-radius:var(--radius-lg);overflow:hidden;border:2px solid var(--color-ink);background:var(--color-surface);box-shadow:0 12px 0 oklch(78% 0.04 230);min-height:180px}
.stage canvas{display:block;width:100%;height:auto;touch-action:none}
.colophon{margin:0;text-align:center;color:var(--color-muted);font-size:.78rem}
`}},"demo-capability":{entry:`index.html`,files:{"index.html":`<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover, interactive-widget=resizes-content" />
  <meta name="color-scheme" content="dark" />
  <title>能力调用</title>
  <link rel="stylesheet" href="./styles.css" />
</head>
<body>
  <div class="app" id="app">
    <header class="mast">
      <div>
        <p class="brand">能力调用</p>
        <p class="tagline">列出授权连接并尝试 invoke</p>
      </div>
      <span class="pill" id="cap-pill">检测中</span>
    </header>
    <div class="banner" id="api-banner" hidden></div>
    <div class="toast" id="toast" role="status" aria-live="polite" hidden></div>
    <section class="stage">
      <div class="pulse-bar" aria-hidden="true"></div>
      <p class="stage-kicker">网关</p>
      <h1 class="stage-title">连接状态</h1>
      <p class="stage-lead">未配对时诚实报错。勿硬编码密钥；示例调用 pocket-llm / chat_completions。</p>
      <div class="conn"><span class="conn-dot" id="conn-dot"></span><span id="conn-text">检测中…</span></div>
      <div class="btn-row">
        <button type="button" class="btn btn-primary" id="btn-list">列出能力</button>
        <button type="button" class="btn btn-ghost" id="btn-ping">invoke 示例</button>
      </div>
    </section>
    <section class="stage">
      <p class="stage-kicker">结果</p>
      <h2 class="stage-title" style="font-size:1.2rem">返回与记录</h2>
      <pre class="result" id="out" style="margin-top:12px">尚未调用</pre>
      <ul class="log" id="log"></ul>
      <p class="empty" id="log-empty" hidden>还没有调用记录。</p>
    </section>
    <footer class="colophon">能力调用 · sepzok.capability · 数据只在本机</footer>
  </div>
  <script src="./main.js"><\/script>
</body>
</html>
`,"main.js":`/** 能力调用 — commercial: sepzok.capability */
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
`,"styles.css":`/* Hallmark · pre-emit critique: P5 H5 E5 S5 R5 V5
 * macrostructure: Gateway console · theme: Night Indigo · accent: signal-cyan
 */
:root {
  --color-bg: oklch(18% 0.03 260);
  --color-bg-2: oklch(14% 0.035 255);
  --color-ink: oklch(95% 0.02 240);
  --color-muted: oklch(72% 0.03 250);
  --color-line: oklch(32% 0.03 255);
  --color-accent: oklch(72% 0.12 210);
  --color-accent-ink: oklch(16% 0.03 250);
  --color-accent-soft: oklch(28% 0.05 220);
  --color-surface: oklch(22% 0.03 255);
  --color-input: oklch(20% 0.025 255);
  --color-chip: oklch(26% 0.03 250);
  --color-result: oklch(17% 0.025 250);
  --color-warn: oklch(78% 0.12 80);
  --color-warn-soft: oklch(28% 0.05 80);
  --color-danger: oklch(70% 0.16 25);
  --color-danger-soft: oklch(28% 0.05 25);
  --color-ok: oklch(75% 0.12 160);
  --color-ok-soft: oklch(28% 0.05 160);
  --color-shadow: oklch(0% 0 0 / 0.35);
  --space-md: 16px; --space-lg: 24px;
  --radius-sm: 10px; --radius-md: 14px; --radius-lg: 22px; --radius-pill: 999px;
  --touch: 44px; --vvh: 100dvh; --vv-offset-top: 0px;
  --ease: cubic-bezier(0.22, 1, 0.36, 1); --dur-fast: 150ms; --dur-mid: 280ms;
  --font-display: "Avenir Next", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif;
  --font-body: "Avenir Next", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif;
  --font-mono: "SF Mono", "Menlo", "Consolas", "PingFang SC", monospace;
}
*,*::before,*::after{box-sizing:border-box}
html,body{margin:0;min-height:100%;overflow-x:clip;color:var(--color-ink);font-family:var(--font-body);font-size:16px;line-height:1.5;-webkit-tap-highlight-color:transparent;
background:radial-gradient(800px 380px at 100% 0%,var(--color-accent-soft),transparent 55%),linear-gradient(165deg,var(--color-bg),var(--color-bg-2))}
button,input,textarea{font:inherit;color:inherit;appearance:none;-webkit-appearance:none}
button{border:0;background:none;cursor:pointer;padding:0}
input,textarea{width:100%;border:1px solid var(--color-line);border-radius:var(--radius-sm);padding:10px 14px;background:var(--color-input);min-height:var(--touch)}
textarea{resize:vertical;line-height:1.45}
input:focus-visible,textarea:focus-visible,button:focus-visible{outline:2px solid var(--color-accent);outline-offset:2px}
.app{min-height:var(--vvh);max-width:440px;margin:0 auto;padding:calc(var(--space-md) + var(--safe-t, env(safe-area-inset-top, 0px))) var(--space-md) calc(var(--space-lg) + env(safe-area-inset-bottom,0px));display:flex;flex-direction:column;gap:var(--space-md)}
.mast{display:grid;grid-template-columns:1fr auto;gap:12px;align-items:start}
.brand{margin:0;font-family:var(--font-display);font-weight:750;font-size:clamp(1.55rem,5vw,2rem);letter-spacing:-.03em;line-height:1.15;font-style:normal;overflow-wrap:anywhere;min-width:0}
.tagline{margin:4px 0 0;color:var(--color-muted);font-size:.9rem}
.pill{display:inline-flex;align-items:center;justify-content:center;min-height:32px;padding:0 12px;border-radius:var(--radius-pill);border:1px solid var(--color-line);background:var(--color-surface);font-size:.78rem;font-weight:650;color:var(--color-muted);white-space:nowrap;align-self:start}
.pill.is-ok{color:var(--color-ok);border-color:color-mix(in oklab,var(--color-ok) 35%,var(--color-line));background:var(--color-ok-soft)}
.pill.is-err{color:var(--color-danger);border-color:color-mix(in oklab,var(--color-danger) 35%,var(--color-line));background:var(--color-danger-soft)}
.banner{padding:12px 14px;border-radius:var(--radius-md);border:1px solid color-mix(in oklab,var(--color-warn) 40%,var(--color-line));background:var(--color-warn-soft);color:var(--color-warn);font-size:.9rem;animation:fade-up var(--dur-mid) var(--ease)}
.banner[hidden]{display:none!important}
.toast{position:sticky;top:calc(8px + var(--safe-t, env(safe-area-inset-top, 0px)));z-index:40;padding:12px 14px;border-radius:var(--radius-md);background:var(--color-ink);color:var(--color-accent-ink);font-size:.9rem;box-shadow:0 10px 28px var(--color-shadow);transition:opacity var(--dur-mid) var(--ease),transform var(--dur-mid) var(--ease)}
.toast[hidden]{display:none!important}
.toast.is-ok{background:var(--color-ok)}.toast.is-err{background:var(--color-danger)}.toast.is-busy{background:var(--color-accent)}
.stage{background:var(--color-surface);border:1px solid var(--color-line);border-radius:var(--radius-lg);box-shadow:0 1px 0 oklch(28% .03 40 / .03),0 14px 36px var(--color-shadow);padding:var(--space-lg) var(--space-md);animation:fade-up var(--dur-mid) var(--ease)}
.stage-kicker{margin:0 0 8px;font-size:.78rem;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:var(--color-accent)}
.stage-title{margin:0;font-family:var(--font-display);font-weight:750;font-size:clamp(1.25rem,4vw,1.55rem);letter-spacing:-.02em;font-style:normal}
.stage-lead{margin:8px 0 16px;color:var(--color-muted);font-size:.9rem}
.field-label{display:block;margin:0 0 8px;font-size:.9rem;font-weight:650}
.field{margin-bottom:12px}
.btn{display:inline-flex;align-items:center;justify-content:center;min-height:var(--touch);padding:0 18px;border-radius:var(--radius-md);font-weight:700;transition:transform var(--dur-fast) var(--ease),opacity var(--dur-fast) var(--ease)}
.btn:active{transform:translateY(1px)}.btn:disabled{opacity:.45;cursor:not-allowed}
.btn-primary{background:var(--color-accent);color:var(--color-accent-ink)}
.btn-ghost{background:transparent;border:1px solid var(--color-line);color:var(--color-ink)}
.btn-danger{background:var(--color-danger-soft);color:var(--color-danger);border:1px solid color-mix(in oklab,var(--color-danger) 30%,var(--color-line))}
.btn-quiet{background:transparent;color:var(--color-muted);min-height:40px;font-weight:600}
.btn-block{width:100%}.btn-row{display:flex;flex-wrap:wrap;gap:8px}.btn-row .btn{flex:1 1 120px}
.empty{margin:0;padding:20px 12px;text-align:center;color:var(--color-muted);font-size:.92rem}
.result{margin:0;padding:12px 14px;border-radius:var(--radius-md);border:1px solid var(--color-line);background:var(--color-result);font-family:var(--font-mono);font-size:.8rem;line-height:1.45;white-space:pre-wrap;word-break:break-word;max-height:40vh;overflow:auto}
.log{list-style:none;margin:12px 0 0;padding:0;display:flex;flex-direction:column;gap:8px}
.log-item{display:grid;gap:2px;padding:12px 14px;border-radius:var(--radius-md);border:1px solid var(--color-line);background:var(--color-input);animation:fade-up var(--dur-mid) var(--ease)}
.log-item strong{font-size:.95rem}.log-item span{font-size:.82rem;color:var(--color-muted)}
.meta-row{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:12px}
.tag{display:inline-flex;align-items:center;min-height:28px;padding:0 10px;border-radius:var(--radius-pill);border:1px solid var(--color-line);background:var(--color-chip);font-size:.75rem;font-weight:700;color:var(--color-muted)}
.conn{display:flex;align-items:center;gap:10px;margin:0 0 12px}
.conn-dot{width:10px;height:10px;border-radius:50%;background:var(--color-muted);flex-shrink:0}
.conn-dot.on{background:var(--color-ok);box-shadow:0 0 0 4px color-mix(in oklab,var(--color-ok) 20%,transparent)}
.conn-dot.off{background:var(--color-danger)}
.pulse-bar{height:4px;border-radius:var(--radius-pill);margin:0 0 16px;background:linear-gradient(90deg,transparent,var(--color-accent),transparent);background-size:200% 100%;animation:pulse-slide 1.8s var(--ease) infinite}
@keyframes pulse-slide{0%{background-position:100% 0;opacity:.55}50%{opacity:1}100%{background-position:-100% 0;opacity:.55}}
@keyframes fade-up{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:translateY(0)}}
@media (prefers-reduced-motion:reduce){*,*::before,*::after{animation-duration:.01ms!important;transition-duration:.01ms!important}}
.colophon{margin:0;text-align:center;color:var(--color-muted);font-size:.78rem}
.stage-visual{min-height:140px;border-radius:var(--radius-md);border:1px dashed var(--color-line);display:grid;place-items:center;margin-bottom:14px;background:linear-gradient(135deg,var(--color-accent-soft),var(--color-surface));color:var(--color-muted);font-size:.9rem;text-align:center;padding:16px}
.swatches{display:flex;flex-wrap:wrap;gap:10px;margin:12px 0}
.swatch{width:44px;height:44px;border-radius:50%;border:2px solid transparent;box-shadow:inset 0 0 0 1px oklch(0% 0 0 / .15)}
.swatch.is-on{border-color:var(--color-ink);transform:scale(1.06)}
.phone-bar{height:28px;border-radius:var(--radius-sm) var(--radius-sm) 0 0;background:var(--preview-bar, var(--color-accent));color:var(--preview-ink, #fff);display:flex;align-items:center;justify-content:center;font-size:.72rem;font-weight:700;letter-spacing:.08em}
.preview-body{padding:14px;border:1px solid var(--color-line);border-top:0;border-radius:0 0 var(--radius-md) var(--radius-md);background:var(--color-input);margin-bottom:12px}
.safe-demo{border:1px solid var(--color-line);border-radius:var(--radius-lg);overflow:hidden;background:var(--color-surface)}
.safe-band{padding:10px 12px;font-size:.78rem;font-weight:700;color:var(--color-accent-ink);background:var(--color-accent);text-align:center}
.safe-band.bottom{background:color-mix(in oklab,var(--color-accent) 75%,var(--color-ink))}
.safe-body{padding:14px}
.metrics{margin:0 0 12px;padding:10px 12px;border-radius:var(--radius-sm);background:var(--color-chip);font-family:var(--font-mono);font-size:.78rem;line-height:1.45}
.composer-fixed{position:sticky;bottom:0;padding-top:8px;background:linear-gradient(180deg,transparent,var(--color-bg-2) 30%)}
.port-jack{width:48px;height:48px;border-radius:50%;border:3px solid var(--color-accent);margin:0 auto 12px;box-shadow:inset 0 0 0 8px var(--color-accent-soft);animation:pulse-slide 2.4s var(--ease) infinite}
.signal{height:6px;border-radius:999px;margin:0 0 14px;background:repeating-linear-gradient(90deg,var(--color-accent) 0 12px,transparent 12px 18px);animation:pulse-slide 1.6s var(--ease) infinite}
.archive-box{border:1px solid var(--color-line);border-radius:var(--radius-md);padding:16px;margin-bottom:14px;background:linear-gradient(180deg,var(--color-accent-soft),var(--color-surface))}
.archive-box .lid{font-weight:750;margin-bottom:6px}
.app.is-wide{max-width:720px}
.stage-panel{min-height:180px;border-radius:var(--radius-lg);border:1px solid var(--color-line);background:linear-gradient(120deg,var(--color-accent-soft),var(--color-surface));display:flex;align-items:flex-end;padding:16px;box-shadow:0 14px 36px var(--color-shadow)}
.hud{font-family:var(--font-mono);font-size:.82rem;white-space:pre-wrap;color:var(--color-ink)}
`},requestedCapabilities:[{connectionId:`sepzok-llm`,capabilities:[`chat_completions`],description:`宿主对话模型兼容 chat`}]},"demo-clipboard":{entry:`index.html`,files:{"index.html":`<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover, interactive-widget=resizes-content" />
  <meta name="color-scheme" content="light" />
  <title>剪贴板</title>
  <link rel="stylesheet" href="./styles.css" />
</head>
<body>
  <div class="app" id="app">
    <header class="mast">
      <div>
        <p class="brand">剪贴板</p>
        <p class="tagline">点一下才复制或粘贴</p>
      </div>
      <span class="pill" id="cap-pill">检测中</span>
    </header>
    <div class="banner" id="api-banner" hidden></div>
    <div class="toast" id="toast" role="status" aria-live="polite" hidden></div>
    <section class="stage">
      <p class="stage-kicker">写出</p>
      <h1 class="stage-title">复制这段</h1>
      <p class="stage-lead">设置里没有单独一项。点复制，或点读取把内容贴进来。</p>
      <label class="field-label" for="src">内容</label>
      <textarea id="src" rows="3" maxlength="800" autocomplete="off">把这句复制走。</textarea>
      <button type="button" class="btn btn-primary btn-block" id="btn-copy">复制</button>
    </section>
    <section class="stage">
      <p class="stage-kicker">读入</p>
      <h2 class="stage-title">贴进来</h2>
      <button type="button" class="btn btn-ghost btn-block" id="btn-paste">读取剪贴板</button>
      <p class="result" id="out">还没有读取。</p>
    </section>
    <footer class="colophon">剪贴板 · 数据只在本机</footer>
  </div>
  <script src="./main.js"><\/script>
</body>
</html>
`,"main.js":`/**
 * 剪贴板 — sepzok.clipboard.write / read
 * storage: sepzap-demo-clipboard-
 */
var PREFIX = 'sepzap-demo-clipboard-'
var KEYS = { draft: PREFIX + 'draft' }

function byId(id) { return document.getElementById(id) }
function loadJSON(key, fallback) {
  try {
    var raw = localStorage.getItem(key)
    if (raw == null) return fallback
    return JSON.parse(raw)
  } catch (e) { return fallback }
}
function saveJSON(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
    return true
  } catch (e) {
    toast('本地保存失败', 'error')
    return false
  }
}
var toastTimer = null
function toast(msg, kind) {
  var el = byId('toast')
  if (!el) return
  el.hidden = !msg
  el.textContent = msg || ''
  el.classList.remove('is-ok', 'is-err', 'is-busy')
  if (kind === 'ok') el.classList.add('is-ok')
  else if (kind === 'error') el.classList.add('is-err')
  else if (kind === 'busy') el.classList.add('is-busy')
  if (toastTimer) clearTimeout(toastTimer)
  if (msg) toastTimer = setTimeout(function () { el.hidden = true }, 2800)
}
function showBanner(msg) {
  var el = byId('api-banner')
  if (!el) return
  el.hidden = !msg
  el.textContent = msg || ''
}
function hasWrite() {
  return typeof sepzok !== 'undefined' && sepzok.clipboard && typeof sepzok.clipboard.write === 'function'
}
function hasRead() {
  return typeof sepzok !== 'undefined' && sepzok.clipboard && typeof sepzok.clipboard.read === 'function'
}

var src = byId('src')
src.value = loadJSON(KEYS.draft, src.value) || src.value
src.addEventListener('input', function () { saveJSON(KEYS.draft, src.value) })

var pill = byId('cap-pill')
if (!hasWrite() && !hasRead()) {
  showBanner('当前无法读取剪贴板。用安装版打开再试。')
  pill.textContent = '未就绪'
  pill.classList.add('is-err')
} else {
  pill.textContent = '可读写'
  pill.classList.add('is-ok')
}

byId('btn-copy').addEventListener('click', function () {
  var text = src.value
  saveJSON(KEYS.draft, text)
  var run = hasWrite()
    ? sepzok.clipboard.write({ text: text })
    : navigator.clipboard && navigator.clipboard.writeText
      ? navigator.clipboard.writeText(text)
      : Promise.reject(new Error('当前环境无法复制'))
  run.then(function () {
    toast('已复制', 'ok')
  }).catch(function (err) {
    toast((err && err.message) || '复制失败', 'error')
  })
})

byId('btn-paste').addEventListener('click', function () {
  var run = hasRead()
    ? sepzok.clipboard.read().then(function (result) {
      return result && typeof result.text === 'string' ? result.text : ''
    })
    : navigator.clipboard && navigator.clipboard.readText
      ? navigator.clipboard.readText()
      : Promise.reject(new Error('当前环境无法读取剪贴板'))
  run.then(function (text) {
    byId('out').textContent = text || '剪贴板是空的。'
    toast(text ? '已读到' : '剪贴板是空的', text ? 'ok' : 'busy')
  }).catch(function (err) {
    toast((err && err.message) || '读取失败', 'error')
  })
})
`,"styles.css":`/* Hallmark · pre-emit critique: P4 H5 E4 S4 R4 V4
 * macrostructure: Slip + paste tray
 * theme: Manila Ticket · accent: brass
 */
:root {
  --color-bg: oklch(95.5% 0.03 95);
  --color-bg-2: oklch(91% 0.04 88);
  --color-ink: oklch(26% 0.04 70);
  --color-muted: oklch(45% 0.03 75);
  --color-line: oklch(82% 0.04 85);
  --color-accent: oklch(50% 0.1 80);
  --color-accent-ink: oklch(99% 0.01 95);
  --color-accent-soft: oklch(93% 0.05 90);
  --color-surface: oklch(99% 0.01 95);
  --color-input: oklch(98% 0.015 90);
  --color-result: oklch(96% 0.02 90);
  --color-warn: oklch(48% 0.1 70);
  --color-warn-soft: oklch(95% 0.04 85);
  --color-danger: oklch(48% 0.14 25);
  --color-danger-soft: oklch(95% 0.03 25);
  --color-ok: oklch(40% 0.08 155);
  --color-ok-soft: oklch(95% 0.03 155);
  --color-shadow: oklch(26% 0.04 70 / 0.12);
  --space-md: 16px; --space-lg: 24px;
  --radius-sm: 6px; --radius-md: 10px; --radius-lg: 4px; --radius-pill: 999px;
  --touch: 44px; --vvh: 100dvh;
  --font-display: "Avenir Next Condensed", "DIN Alternate", "PingFang SC", sans-serif;
  --font-body: "Avenir Next", "PingFang SC", "Hiragino Sans GB", sans-serif;
}
*,*::before,*::after{box-sizing:border-box}
html,body{margin:0;min-height:100%;overflow-x:clip;color:var(--color-ink);font-family:var(--font-body);font-size:16px;line-height:1.5;-webkit-tap-highlight-color:transparent;
background:repeating-linear-gradient(0deg,transparent,transparent 27px,color-mix(in oklab,var(--color-line) 45%,transparent) 27px,color-mix(in oklab,var(--color-line) 45%,transparent) 28px),linear-gradient(180deg,var(--color-bg),var(--color-bg-2))}
button,textarea{font:inherit;color:inherit;appearance:none;-webkit-appearance:none}
button{border:0;background:none;cursor:pointer;padding:0}
textarea{width:100%;border:1px solid var(--color-line);border-radius:var(--radius-sm);padding:10px 14px;background:var(--color-input);min-height:var(--touch);resize:vertical}
textarea:focus-visible,button:focus-visible{outline:2px solid var(--color-accent);outline-offset:2px}
.app{min-height:var(--vvh);max-width:440px;margin:0 auto;padding:calc(var(--space-md) + var(--safe-t, env(safe-area-inset-top, 0px))) var(--space-md) calc(var(--space-lg) + env(safe-area-inset-bottom,0px));display:flex;flex-direction:column;gap:var(--space-md)}
.mast{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:12px;align-items:start}
.brand{margin:0;font-family:var(--font-display);font-weight:750;font-size:clamp(1.55rem,5vw,2rem);letter-spacing:-.03em;line-height:1.15;font-style:normal;overflow-wrap:anywhere;min-width:0}
.tagline{margin:4px 0 0;color:var(--color-muted);font-size:.9rem}
.pill{display:inline-flex;align-items:center;justify-content:center;min-height:32px;padding:0 12px;border-radius:var(--radius-pill);border:1px solid var(--color-line);background:var(--color-surface);font-size:.78rem;font-weight:650;color:var(--color-muted);white-space:nowrap;align-self:start}
.pill.is-ok{color:var(--color-ok);border-color:color-mix(in oklab,var(--color-ok) 35%,var(--color-line));background:var(--color-ok-soft)}
.pill.is-err{color:var(--color-danger);border-color:color-mix(in oklab,var(--color-danger) 35%,var(--color-line));background:var(--color-danger-soft)}
.banner{padding:12px 14px;border-radius:var(--radius-md);border:1px solid color-mix(in oklab,var(--color-warn) 40%,var(--color-line));background:var(--color-warn-soft);color:var(--color-warn);font-size:.9rem}
.banner[hidden],.toast[hidden]{display:none!important}
.toast{position:sticky;top:calc(8px + var(--safe-t, env(safe-area-inset-top, 0px)));z-index:40;padding:12px 14px;border-radius:var(--radius-md);background:var(--color-ink);color:var(--color-accent-ink);font-size:.9rem}
.toast.is-ok{background:var(--color-ok)}.toast.is-err{background:var(--color-danger)}.toast.is-busy{background:var(--color-accent)}
.stage{background:var(--color-surface);border:1px dashed var(--color-line);border-radius:var(--radius-lg);padding:var(--space-lg) var(--space-md)}
.stage-kicker{margin:0 0 8px;font-size:.78rem;font-weight:700;letter-spacing:.1em;text-transform:uppercase;color:var(--color-accent)}
.stage-title{margin:0;font-family:var(--font-display);font-weight:750;font-size:clamp(1.25rem,4vw,1.55rem);letter-spacing:-.02em;font-style:normal}
.stage-lead{margin:8px 0 16px;color:var(--color-muted);font-size:.9rem}
.field-label{display:block;margin:0 0 8px;font-size:.9rem;font-weight:650}
.btn{display:inline-flex;align-items:center;justify-content:center;min-height:var(--touch);padding:0 18px;border-radius:var(--radius-md);font-weight:700}
.btn:disabled{opacity:.45;cursor:not-allowed}
.btn-primary{background:var(--color-accent);color:var(--color-accent-ink);margin-top:14px}
.btn-ghost{background:transparent;border:1px solid var(--color-line);color:var(--color-ink);margin:12px 0}
.btn-block{width:100%}
.result{margin:0;padding:14px;border-radius:var(--radius-md);border:1px solid var(--color-line);background:var(--color-result);min-height:64px;white-space:pre-wrap;overflow-wrap:anywhere}
.colophon{margin:0;text-align:center;color:var(--color-muted);font-size:.78rem}
`}},"demo-connections":{entry:`index.html`,files:{"index.html":`<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover, interactive-widget=resizes-content" />
  <meta name="color-scheme" content="light" />
  <title>已配对连接</title>
  <link rel="stylesheet" href="./styles.css" />
</head>
<body>
  <div class="app" id="app">
    <header class="mast">
      <div>
        <p class="brand">已配对连接</p>
        <p class="tagline">口信扫过的，这里接着用</p>
      </div>
      <span class="pill" id="cap-pill">检测中</span>
    </header>
    <div class="banner" id="api-banner" hidden></div>
    <div class="toast" id="toast" role="status" aria-live="polite" hidden></div>
    <section class="stage">
      <p class="stage-kicker">接着用</p>
      <h1 class="stage-title">已经扫过的连接</h1>
      <p class="stage-lead">设置里没有单独一项。没有连接时，到「口信」扫一次登录码。对面不用装随造，也能从链接回你。</p>
      <button type="button" class="btn btn-primary btn-block" id="btn-list">查看已配对</button>
      <p class="result" id="out">还没有查看。</p>
    </section>
    <footer class="colophon">已配对连接 · 先登录</footer>
  </div>
  <script src="./main.js"><\/script>
</body>
</html>
`,"main.js":`/**
 * 已配对连接 — sepzok.connections.list
 * storage: sepzap-demo-connections-
 */
var PREFIX = 'sepzap-demo-connections-'
var KEYS = { last: PREFIX + 'last' }

function byId(id) { return document.getElementById(id) }
function saveJSON(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
    return true
  } catch (e) { return false }
}
var toastTimer = null
function toast(msg, kind) {
  var el = byId('toast')
  if (!el) return
  el.hidden = !msg
  el.textContent = msg || ''
  el.classList.remove('is-ok', 'is-err', 'is-busy')
  if (kind === 'ok') el.classList.add('is-ok')
  else if (kind === 'error') el.classList.add('is-err')
  else if (kind === 'busy') el.classList.add('is-busy')
  if (toastTimer) clearTimeout(toastTimer)
  if (msg) toastTimer = setTimeout(function () { el.hidden = true }, 2800)
}
function showBanner(msg) {
  var el = byId('api-banner')
  if (!el) return
  el.hidden = !msg
  el.textContent = msg || ''
}
function hasConnections() {
  return typeof sepzok !== 'undefined' && sepzok.connections && typeof sepzok.connections.list === 'function'
}

var pill = byId('cap-pill')
if (!hasConnections()) {
  showBanner('当前看不到已配对的连接。用安装版打开，并先登录。')
  pill.textContent = '未就绪'
  pill.classList.add('is-err')
} else {
  showBanner('')
  pill.textContent = '可查看'
  pill.classList.add('is-ok')
}

function emptyText() {
  return '还没有可接着用的连接。到「口信」扫一次登录码。'
}

function lineOf(item) {
  var label = (item && (item.label || item.id)) || '未命名'
  var kind = item && item.kind ? String(item.kind) : ''
  return kind ? label + ' · ' + kind : label
}

byId('btn-list').addEventListener('click', function () {
  var out = byId('out')
  if (!hasConnections()) {
    out.textContent = '当前看不到已配对的连接。用安装版打开，并先登录。'
    toast('看不到连接', 'error')
    return
  }
  sepzok.connections.list().then(function (listed) {
    var items = (listed && listed.items) || []
    if (!items.length) {
      out.textContent = emptyText()
      saveJSON(KEYS.last, { count: 0, at: Date.now() })
      toast('还没有连接', 'busy')
      return
    }
    var lines = items.map(lineOf)
    out.textContent = '已配对 ' + lines.length + ' 条：\\n' + lines.join('\\n')
    saveJSON(KEYS.last, { count: lines.length, at: Date.now() })
    toast('已列出', 'ok')
  }).catch(function (err) {
    out.textContent = (err && err.message) || emptyText()
    toast('列举失败', 'error')
  })
})
`,"styles.css":`/* Hallmark · pre-emit critique: P4 H5 E4 S4 R4 V4
 * macrostructure: Pair ticket
 * theme: Indigo Stub · accent: ink violet
 */
:root {
  --color-bg: oklch(96% 0.02 280);
  --color-bg-2: oklch(92% 0.03 275);
  --color-ink: oklch(24% 0.05 280);
  --color-muted: oklch(44% 0.03 275);
  --color-line: oklch(82% 0.03 275);
  --color-accent: oklch(42% 0.12 285);
  --color-accent-ink: oklch(99% 0.01 280);
  --color-surface: oklch(99% 0.008 280);
  --color-result: oklch(96% 0.015 280);
  --color-warn: oklch(46% 0.08 70);
  --color-warn-soft: oklch(96% 0.03 85);
  --color-danger: oklch(48% 0.14 25);
  --color-danger-soft: oklch(95% 0.03 25);
  --color-ok: oklch(40% 0.08 155);
  --color-ok-soft: oklch(95% 0.03 155);
  --space-md: 16px; --space-lg: 24px;
  --radius-sm: 6px; --radius-md: 10px; --radius-lg: 6px; --radius-pill: 999px;
  --touch: 44px; --vvh: 100dvh;
  --font-display: "Avenir Next Condensed", "DIN Alternate", "PingFang SC", sans-serif;
  --font-body: "Avenir Next", "PingFang SC", "Hiragino Sans GB", sans-serif;
}
*,*::before,*::after{box-sizing:border-box}
html,body{margin:0;min-height:100%;overflow-x:clip;color:var(--color-ink);font-family:var(--font-body);font-size:16px;line-height:1.5;-webkit-tap-highlight-color:transparent;background:linear-gradient(180deg,var(--color-bg),var(--color-bg-2))}
button{font:inherit;color:inherit;appearance:none;-webkit-appearance:none;border:0;background:none;cursor:pointer;padding:0}
button:focus-visible{outline:2px solid var(--color-accent);outline-offset:2px}
.app{min-height:var(--vvh);max-width:440px;margin:0 auto;padding:calc(var(--space-md) + var(--safe-t, env(safe-area-inset-top, 0px))) var(--space-md) calc(var(--space-lg) + env(safe-area-inset-bottom,0px));display:flex;flex-direction:column;gap:var(--space-md)}
.mast{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:12px;align-items:start}
.brand{margin:0;font-family:var(--font-display);font-weight:750;font-size:clamp(1.55rem,5vw,2rem);letter-spacing:-.03em;line-height:1.15;font-style:normal;overflow-wrap:anywhere;min-width:0}
.tagline{margin:4px 0 0;color:var(--color-muted);font-size:.9rem}
.pill{display:inline-flex;align-items:center;justify-content:center;min-height:32px;padding:0 12px;border-radius:var(--radius-pill);border:1px solid var(--color-line);background:var(--color-surface);font-size:.78rem;font-weight:650;color:var(--color-muted);white-space:nowrap;align-self:start}
.pill.is-ok{color:var(--color-ok);border-color:color-mix(in oklab,var(--color-ok) 35%,var(--color-line));background:var(--color-ok-soft)}
.pill.is-err{color:var(--color-danger);border-color:color-mix(in oklab,var(--color-danger) 35%,var(--color-line));background:var(--color-danger-soft)}
.banner{padding:12px 14px;border-radius:var(--radius-md);border:1px solid color-mix(in oklab,var(--color-warn) 40%,var(--color-line));background:var(--color-warn-soft);color:var(--color-warn);font-size:.9rem}
.banner[hidden],.toast[hidden]{display:none!important}
.toast{position:sticky;top:calc(8px + var(--safe-t, env(safe-area-inset-top, 0px)));z-index:40;padding:12px 14px;border-radius:var(--radius-md);background:var(--color-ink);color:var(--color-accent-ink);font-size:.9rem}
.toast.is-ok{background:var(--color-ok)}.toast.is-err{background:var(--color-danger)}.toast.is-busy{background:var(--color-accent)}
.stage{background:var(--color-surface);border:1px solid var(--color-line);border-radius:var(--radius-lg);padding:var(--space-lg) var(--space-md);background-image:repeating-linear-gradient(90deg,transparent,transparent 10px,color-mix(in oklab,var(--color-line) 35%,transparent) 10px,color-mix(in oklab,var(--color-line) 35%,transparent) 11px);background-size:100% 8px;background-repeat:no-repeat;background-position:top}
.stage-kicker{margin:0 0 8px;font-size:.78rem;font-weight:700;letter-spacing:.1em;text-transform:uppercase;color:var(--color-accent)}
.stage-title{margin:0;font-family:var(--font-display);font-weight:750;font-size:clamp(1.25rem,4vw,1.55rem);letter-spacing:-.02em;font-style:normal}
.stage-lead{margin:8px 0 16px;color:var(--color-muted);font-size:.9rem}
.btn{display:inline-flex;align-items:center;justify-content:center;min-height:var(--touch);padding:0 18px;border-radius:var(--radius-md);font-weight:700}
.btn-primary{background:var(--color-accent);color:var(--color-accent-ink)}
.btn-block{width:100%}
.result{margin:14px 0 0;padding:14px;border-radius:var(--radius-md);border:1px solid var(--color-line);background:var(--color-result);min-height:64px;white-space:pre-wrap;overflow-wrap:anywhere}
.colophon{margin:0;text-align:center;color:var(--color-muted);font-size:.78rem}
`}},"demo-decision":{entry:`index.html`,files:{"index.html":`<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover, interactive-widget=resizes-content" />
  <meta name="color-scheme" content="light" />
  <title>本机决策</title>
  <link rel="stylesheet" href="./styles.css" />
</head>
<body>
  <div class="app" id="app">
    <header class="mast">
      <div>
        <p class="brand">本机决策</p>
        <p class="tagline">选择题、打分、是否</p>
      </div>
      <span class="pill" id="cap-pill">检测中</span>
    </header>
    <div class="banner" id="api-banner" hidden></div>
    <div class="toast" id="toast" role="status" aria-live="polite" hidden></div>
    <section class="stage">
      <p class="stage-kicker">题型</p>
      <h1 class="stage-title">问这一题</h1>
      <p class="stage-lead">写清情境，选一种题型，点判断。模型未下载时会说明，不会假装已经答好。</p>
      <div class="chips" id="mode-row" role="tablist" aria-label="题型">
        <button type="button" class="chip is-active" data-mode="choice">选择题</button>
        <button type="button" class="chip" data-mode="score">打分</button>
        <button type="button" class="chip" data-mode="noul">是否</button>
      </div>
      <label class="field-label" for="state">情境</label>
      <textarea id="state" rows="3" maxlength="400" autocomplete="off">用户在找附近晚饭：预算一般，想吃清淡，步行十分钟内。</textarea>
      <label class="field-label" for="ask" id="ask-label">问题</label>
      <textarea id="ask" rows="2" maxlength="240" autocomplete="off">更合适的是哪一家？</textarea>
      <div class="criteria" id="criteria-box" hidden>
        <p class="field-label" id="criteria-label">选项</p>
        <div class="criteria-list" id="criteria-list"></div>
      </div>
      <button type="button" class="btn btn-primary btn-block" id="btn-go">判断</button>
    </section>
    <section class="stage">
      <p class="stage-kicker">结果</p>
      <p class="result" id="out">还没有判断。</p>
    </section>
    <footer class="colophon">本机决策 · 数据只在本机</footer>
  </div>
  <script src="./main.js"><\/script>
</body>
</html>
`,"main.js":`/**
 * 本机决策 — sepzok.decision.systemOne
 * storage: sepzap-demo-decision-
 */
var PREFIX = 'sepzap-demo-decision-'
var KEYS = {
  mode: PREFIX + 'mode',
  state: PREFIX + 'state',
  ask: PREFIX + 'ask',
  criteria: PREFIX + 'criteria',
}

var MODE_DEFAULTS = {
  choice: {
    ask: '更合适的是哪一家？',
    criteria: {
      A: '清汤面馆，步行八分钟',
      B: '重油火锅，步行三分钟',
      C: '西餐厅，步行二十五分钟',
    },
  },
  score: {
    ask: '这件事有多紧急？（1 最低，5 最高）',
    criteria: {
      '1': '可以改天再办',
      '2': '这周内办完即可',
      '3': '今天最好办掉',
      '4': '接下来一两小时内',
      '5': '马上就要处理',
    },
  },
  noul: {
    ask: '用户现在就该出门吃饭。',
    criteria: {},
  },
}

function byId(id) { return document.getElementById(id) }
function loadJSON(key, fallback) {
  try {
    var raw = localStorage.getItem(key)
    if (raw == null) return fallback
    return JSON.parse(raw)
  } catch (e) { return fallback }
}
function saveJSON(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
    return true
  } catch (e) {
    toast('本地保存失败', 'error')
    return false
  }
}
var toastTimer = null
function toast(msg, kind) {
  var el = byId('toast')
  if (!el) return
  el.hidden = !msg
  el.textContent = msg || ''
  el.classList.remove('is-ok', 'is-err', 'is-busy')
  if (kind === 'ok') el.classList.add('is-ok')
  else if (kind === 'error') el.classList.add('is-err')
  else if (kind === 'busy') el.classList.add('is-busy')
  if (toastTimer) clearTimeout(toastTimer)
  if (msg) toastTimer = setTimeout(function () { el.hidden = true }, 2800)
}
function showBanner(msg) {
  var el = byId('api-banner')
  if (!el) return
  el.hidden = !msg
  el.textContent = msg || ''
}
function hasDecision() {
  return (
    typeof sepzok !== 'undefined' &&
    sepzok.decision &&
    typeof sepzok.decision.systemOne === 'function'
  )
}

var mode = loadJSON(KEYS.mode, 'choice')
if (mode !== 'choice' && mode !== 'score' && mode !== 'noul') mode = 'choice'
var stateEl = byId('state')
var askEl = byId('ask')
stateEl.value = loadJSON(KEYS.state, stateEl.value) || stateEl.value
askEl.value = loadJSON(KEYS.ask, MODE_DEFAULTS[mode].ask) || MODE_DEFAULTS[mode].ask

function criteriaEntries(obj) {
  var out = []
  if (!obj || typeof obj !== 'object') return out
  Object.keys(obj).forEach(function (k) {
    out.push({ key: k, label: String(obj[k] || '') })
  })
  return out
}

function readCriteriaFromDom() {
  var rows = document.querySelectorAll('#criteria-list .criteria-row')
  var out = {}
  rows.forEach(function (row) {
    var key = row.getAttribute('data-key') || ''
    var input = row.querySelector('input')
    if (!key || !input) return
    var label = String(input.value || '').trim()
    if (label) out[key] = label
  })
  return out
}

function renderCriteria() {
  var box = byId('criteria-box')
  var list = byId('criteria-list')
  var label = byId('criteria-label')
  var askLabel = byId('ask-label')
  list.textContent = ''
  if (mode === 'noul') {
    box.hidden = true
    askLabel.textContent = '陈述'
    return
  }
  box.hidden = false
  askLabel.textContent = '问题'
  label.textContent = mode === 'score' ? '分数档' : '选项'
  var saved = loadJSON(KEYS.criteria, null)
  var source =
    saved && saved.mode === mode && saved.values
      ? saved.values
      : MODE_DEFAULTS[mode].criteria
  criteriaEntries(source).forEach(function (row) {
    var wrap = document.createElement('div')
    wrap.className = 'criteria-row'
    wrap.setAttribute('data-key', row.key)
    var keyEl = document.createElement('span')
    keyEl.className = 'criteria-key'
    keyEl.textContent = row.key
    var input = document.createElement('input')
    input.type = 'text'
    input.maxLength = 80
    input.value = row.label
    input.setAttribute('aria-label', '选项 ' + row.key)
    input.addEventListener('input', persistDraft)
    wrap.appendChild(keyEl)
    wrap.appendChild(input)
    list.appendChild(wrap)
  })
}

function persistDraft() {
  saveJSON(KEYS.mode, mode)
  saveJSON(KEYS.state, stateEl.value)
  saveJSON(KEYS.ask, askEl.value)
  if (mode !== 'noul') {
    saveJSON(KEYS.criteria, { mode: mode, values: readCriteriaFromDom() })
  }
}

function setMode(next) {
  if (next !== 'choice' && next !== 'score' && next !== 'noul') return
  mode = next
  document.querySelectorAll('#mode-row .chip').forEach(function (c) {
    c.classList.toggle('is-active', c.getAttribute('data-mode') === mode)
  })
  var savedAsk = loadJSON(KEYS.ask, null)
  if (!savedAsk || !String(savedAsk).trim()) {
    askEl.value = MODE_DEFAULTS[mode].ask
  }
  renderCriteria()
  persistDraft()
}

function formatAnswer(answer) {
  if (!answer || typeof answer !== 'object') return '没有返回答案。'
  var lines = []
  if (typeof answer.choice === 'string' && answer.choice) {
    lines.push('选择：' + answer.choice)
  }
  if (typeof answer.score === 'number') {
    lines.push('分数：' + answer.score)
  }
  if (typeof answer.noul === 'number') {
    lines.push(answer.noul >= 0.5 ? '判断：是' : '判断：否')
    lines.push('倾向：' + (Math.round(answer.noul * 100) / 100))
  }
  if (typeof answer.confidence === 'number') {
    lines.push('把握：' + Math.round(answer.confidence * 100) + '%')
  }
  if (answer.probabilities && typeof answer.probabilities === 'object') {
    var parts = []
    Object.keys(answer.probabilities).forEach(function (k) {
      var p = answer.probabilities[k]
      if (typeof p === 'number') {
        parts.push(k + ' ' + Math.round(p * 100) + '%')
      }
    })
    if (parts.length) lines.push('分布：' + parts.join(' · '))
  }
  return lines.length ? lines.join('\\n') : '没有返回答案。'
}

function unwrapResult(result) {
  var data = (result && result.result) || result
  var answers = (data && data.answers) || {}
  return answers.q1 || null
}

var pill = byId('cap-pill')
if (!hasDecision()) {
  showBanner('当前还不能做本机决策。请到设置 → 语音与模型，装好多语言决策后再试。')
  pill.textContent = '未就绪'
  pill.classList.add('is-err')
} else {
  pill.textContent = '可判断'
  pill.classList.add('is-ok')
}

document.querySelectorAll('#mode-row .chip').forEach(function (btn) {
  btn.classList.toggle('is-active', btn.getAttribute('data-mode') === mode)
})
byId('mode-row').addEventListener('click', function (e) {
  var btn = e.target.closest('.chip')
  if (!btn) return
  setMode(btn.getAttribute('data-mode') || 'choice')
})
stateEl.addEventListener('input', persistDraft)
askEl.addEventListener('input', persistDraft)
renderCriteria()

byId('btn-go').addEventListener('click', function () {
  var state = stateEl.value.trim()
  var ask = askEl.value.trim()
  persistDraft()
  if (!state) { toast('先写情境', 'error'); return }
  if (!ask) { toast(mode === 'noul' ? '先写陈述' : '先写问题', 'error'); return }
  if (!hasDecision()) {
    toast('当前环境还不能做本机决策', 'error')
    return
  }
  var criteria = mode === 'noul' ? {} : readCriteriaFromDom()
  if (mode !== 'noul' && Object.keys(criteria).length < 2) {
    toast(mode === 'score' ? '至少保留两档分数' : '至少写两个选项', 'error')
    return
  }
  var btn = byId('btn-go')
  btn.disabled = true
  toast('正在判断…', 'busy')
  sepzok.decision.systemOne({
    state: state,
    questions: {
      q1: {
        type: mode,
        instructions: ask,
        criteria: criteria,
      },
    },
  }).then(function (result) {
    var answer = unwrapResult(result)
    if (!answer) throw new Error('判断失败，请再试一次。')
    byId('out').textContent = formatAnswer(answer)
    toast('已判断', 'ok')
  }).catch(function (err) {
    byId('out').textContent = '判断失败。'
    toast((err && err.message) || '判断失败，请再试一次。', 'error')
  }).then(function () {
    btn.disabled = false
  })
})
`,"styles.css":`/* Hallmark · pre-emit critique: P4 H5 E4 S4 R4 V4
 * macrostructure: Brief card + slip result
 * theme: Decision Slate · accent: indigo
 */
:root {
  --color-bg: oklch(96.5% 0.012 250);
  --color-bg-2: oklch(93% 0.02 255);
  --color-ink: oklch(22% 0.035 255);
  --color-muted: oklch(45% 0.03 255);
  --color-line: oklch(84% 0.02 255);
  --color-accent: oklch(42% 0.12 275);
  --color-accent-ink: oklch(99% 0.01 255);
  --color-accent-soft: oklch(94% 0.03 275);
  --color-surface: oklch(99% 0.006 255);
  --color-input: oklch(98% 0.01 255);
  --color-chip: oklch(95% 0.02 255);
  --color-result: oklch(97% 0.012 255);
  --color-warn: oklch(46% 0.1 70);
  --color-warn-soft: oklch(95% 0.04 85);
  --color-danger: oklch(48% 0.14 25);
  --color-danger-soft: oklch(95% 0.03 25);
  --color-ok: oklch(40% 0.08 155);
  --color-ok-soft: oklch(95% 0.03 155);
  --color-shadow: oklch(22% 0.035 255 / 0.1);
  --space-md: 16px; --space-lg: 24px;
  --radius-sm: 10px; --radius-md: 14px; --radius-lg: 8px; --radius-pill: 999px;
  --touch: 44px; --vvh: 100dvh;
  --font-display: "Avenir Next Condensed", "DIN Alternate", "PingFang SC", sans-serif;
  --font-body: "Avenir Next", "PingFang SC", "Hiragino Sans GB", "Segoe UI", sans-serif;
}
*,*::before,*::after{box-sizing:border-box}
html,body{margin:0;min-height:100%;overflow-x:clip;color:var(--color-ink);font-family:var(--font-body);font-size:16px;line-height:1.5;-webkit-tap-highlight-color:transparent;
background:linear-gradient(180deg,var(--color-bg),var(--color-bg-2))}
button,textarea{font:inherit;color:inherit;appearance:none;-webkit-appearance:none}
button{border:0;background:none;cursor:pointer;padding:0}
textarea{width:100%;border:1px solid var(--color-line);border-radius:var(--radius-sm);padding:10px 14px;background:var(--color-input);min-height:var(--touch);resize:vertical}
textarea:focus-visible,button:focus-visible{outline:2px solid var(--color-accent);outline-offset:2px}
.app{min-height:var(--vvh);max-width:440px;margin:0 auto;padding:calc(var(--space-md) + var(--safe-t, env(safe-area-inset-top, 0px))) var(--space-md) calc(var(--space-lg) + env(safe-area-inset-bottom,0px));display:flex;flex-direction:column;gap:var(--space-md)}
.mast{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:12px;align-items:start}
.brand{margin:0;font-family:var(--font-display);font-weight:750;font-size:clamp(1.55rem,5vw,2rem);letter-spacing:-.02em;line-height:1.15;font-style:normal;overflow-wrap:anywhere;min-width:0}
.tagline{margin:4px 0 0;color:var(--color-muted);font-size:.9rem}
.pill{display:inline-flex;align-items:center;justify-content:center;min-height:32px;padding:0 12px;border-radius:var(--radius-pill);border:1px solid var(--color-line);background:var(--color-surface);font-size:.78rem;font-weight:650;color:var(--color-muted);white-space:nowrap;align-self:start}
.pill.is-ok{color:var(--color-ok);border-color:color-mix(in oklab,var(--color-ok) 35%,var(--color-line));background:var(--color-ok-soft)}
.pill.is-err{color:var(--color-danger);border-color:color-mix(in oklab,var(--color-danger) 35%,var(--color-line));background:var(--color-danger-soft)}
.banner{padding:12px 14px;border-radius:var(--radius-md);border:1px solid color-mix(in oklab,var(--color-warn) 40%,var(--color-line));background:var(--color-warn-soft);color:var(--color-warn);font-size:.9rem}
.banner[hidden],.toast[hidden],.criteria[hidden]{display:none!important}
.toast{position:sticky;top:calc(8px + var(--safe-t, env(safe-area-inset-top, 0px)));z-index:40;padding:12px 14px;border-radius:var(--radius-md);background:var(--color-ink);color:var(--color-accent-ink);font-size:.9rem;box-shadow:0 10px 28px var(--color-shadow)}
.toast.is-ok{background:var(--color-ok)}.toast.is-err{background:var(--color-danger)}.toast.is-busy{background:var(--color-accent)}
.stage{background:var(--color-surface);border:1px solid var(--color-line);border-radius:var(--radius-lg);box-shadow:0 14px 36px var(--color-shadow);padding:var(--space-lg) var(--space-md)}
.stage-kicker{margin:0 0 8px;font-size:.78rem;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:var(--color-accent)}
.stage-title{margin:0;font-family:var(--font-display);font-weight:750;font-size:clamp(1.25rem,4vw,1.55rem);letter-spacing:-.02em;font-style:normal}
.stage-lead{margin:8px 0 16px;color:var(--color-muted);font-size:.9rem}
.field-label{display:block;margin:0 0 8px;font-size:.9rem;font-weight:650}
.chips{display:flex;flex-wrap:wrap;gap:8px;margin:0 0 16px}
.chip{min-height:var(--touch);padding:0 16px;border-radius:var(--radius-pill);border:1px solid var(--color-line);background:var(--color-chip);font-weight:650}
.chip.is-active{background:var(--color-accent);border-color:var(--color-accent);color:var(--color-accent-ink)}
.criteria{margin:0 0 4px}
.criteria-list{display:flex;flex-direction:column;gap:8px;margin:0 0 12px}
.criteria-row{display:grid;grid-template-columns:auto minmax(0,1fr);gap:8px;align-items:center}
.criteria-key{min-width:28px;height:28px;border-radius:var(--radius-pill);border:1px solid var(--color-line);display:inline-flex;align-items:center;justify-content:center;font-size:.78rem;font-weight:700;color:var(--color-accent);background:var(--color-accent-soft)}
.criteria-row input{width:100%;min-height:var(--touch);border:1px solid var(--color-line);border-radius:var(--radius-sm);padding:8px 12px;background:var(--color-input)}
.criteria-row input:focus-visible{outline:2px solid var(--color-accent);outline-offset:2px}
.btn{display:inline-flex;align-items:center;justify-content:center;min-height:var(--touch);padding:0 18px;border-radius:var(--radius-md);font-weight:700}
.btn:disabled{opacity:.45;cursor:not-allowed}
.btn-primary{background:var(--color-accent);color:var(--color-accent-ink);margin-top:14px}
.btn-block{width:100%}
.result{margin:0;padding:14px;border-radius:var(--radius-md);border:1px solid var(--color-line);background:var(--color-result);min-height:72px;white-space:pre-wrap;overflow-wrap:anywhere}
.colophon{margin:0;text-align:center;color:var(--color-muted);font-size:.78rem}
@media (prefers-reduced-motion:reduce){*,*::before,*::after{animation-duration:.01ms!important;transition-duration:.01ms!important}}
`},requestedCapabilities:[{connectionId:`sepzok-decision`,capabilities:[`systemOne`],description:`本机决策`}]},"demo-device-wake":{entry:`index.html`,files:{"index.html":`<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover, interactive-widget=resizes-content" />
  <meta name="color-scheme" content="light" />
  <title>常亮和震动</title>
  <link rel="stylesheet" href="./styles.css" />
</head>
<body>
  <div class="app" id="app">
    <header class="mast">
      <div>
        <p class="brand">常亮和震动</p>
        <p class="tagline">这一局别熄屏</p>
      </div>
      <span class="pill" id="cap-pill">检测中</span>
    </header>
    <div class="banner" id="api-banner" hidden></div>
    <div class="toast" id="toast" role="status" aria-live="polite" hidden></div>
    <section class="stage">
      <p class="stage-kicker">这一局</p>
      <h1 class="stage-title">点一下再开始</h1>
      <p class="stage-lead">设置里没有单独一项。网页上看不到常亮和震动，用安装版才能试。</p>
      <button type="button" class="btn btn-primary btn-block" id="btn-start">开始这一局</button>
      <button type="button" class="btn btn-ghost btn-block" id="btn-hit">撞一下</button>
      <button type="button" class="btn btn-ghost btn-block" id="btn-end">结束这一局</button>
      <p class="result" id="out">还没有开始。</p>
    </section>
    <footer class="colophon">常亮和震动 · 用安装版打开</footer>
  </div>
  <script src="./main.js"><\/script>
</body>
</html>
`,"main.js":`/**
 * 常亮和震动 — sepzok.device.keepAwake / vibrate
 * storage: sepzap-demo-device-wake-
 */
var PREFIX = 'sepzap-demo-device-wake-'
var KEYS = { last: PREFIX + 'last' }

function byId(id) { return document.getElementById(id) }
function saveJSON(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
    return true
  } catch (e) { return false }
}
var toastTimer = null
function toast(msg, kind) {
  var el = byId('toast')
  if (!el) return
  el.hidden = !msg
  el.textContent = msg || ''
  el.classList.remove('is-ok', 'is-err', 'is-busy')
  if (kind === 'ok') el.classList.add('is-ok')
  else if (kind === 'error') el.classList.add('is-err')
  else if (kind === 'busy') el.classList.add('is-busy')
  if (toastTimer) clearTimeout(toastTimer)
  if (msg) toastTimer = setTimeout(function () { el.hidden = true }, 2800)
}
function showBanner(msg) {
  var el = byId('api-banner')
  if (!el) return
  el.hidden = !msg
  el.textContent = msg || ''
}
function hasDevice() {
  return (
    typeof sepzok !== 'undefined' &&
    sepzok.device &&
    typeof sepzok.device.getCapabilities === 'function'
  )
}

var pill = byId('cap-pill')
var awake = false

if (!hasDevice()) {
  showBanner('网页上看不到常亮和震动，用安装版打开。')
  pill.textContent = '未就绪'
  pill.classList.add('is-err')
} else {
  sepzok.device.getCapabilities().then(function (caps) {
    if (!caps || (!caps.wakeLock && !caps.vibrate)) {
      showBanner('网页上看不到常亮和震动，用安装版打开。')
      pill.textContent = '网页不可用'
      pill.classList.add('is-err')
      return
    }
    showBanner('')
    pill.textContent = '可试'
    pill.classList.add('is-ok')
  }).catch(function () {
    showBanner('网页上看不到常亮和震动，用安装版打开。')
    pill.textContent = '未就绪'
    pill.classList.add('is-err')
  })
}

function writeOut(text) {
  byId('out').textContent = text
  saveJSON(KEYS.last, { text: text, at: Date.now() })
}

byId('btn-start').addEventListener('click', function () {
  if (!hasDevice()) {
    writeOut('网页上看不到常亮和震动，用安装版打开。')
    toast('当前不可用', 'error')
    return
  }
  sepzok.device.getCapabilities().then(function (caps) {
    var jobs = []
    if (caps && caps.vibrate) jobs.push(sepzok.device.vibrate(12))
    if (caps && caps.wakeLock) jobs.push(sepzok.device.keepAwake())
    if (!jobs.length) {
      writeOut('网页上看不到常亮和震动，用安装版打开。')
      toast('当前不可用', 'error')
      return
    }
    return Promise.all(jobs).then(function () {
      awake = Boolean(caps.wakeLock)
      writeOut(awake ? '这一局已开始，屏幕会保持亮着。' : '已震一下。这台设备不能常亮。')
      toast(awake ? '已开始' : '已震一下', 'ok')
    })
  }).catch(function (err) {
    writeOut((err && err.message) || '这一局开启失败')
    toast('开启失败', 'error')
  })
})

byId('btn-hit').addEventListener('click', function () {
  if (!hasDevice()) {
    toast('当前无法震动', 'error')
    return
  }
  sepzok.device.vibrate([10, 30, 18]).then(function (result) {
    if (result && result.ok === false) {
      writeOut('网页上看不到震动，用安装版打开。')
      toast('无法震动', 'error')
      return
    }
    writeOut('撞了一下。')
    toast('已震动', 'ok')
  }).catch(function (err) {
    toast((err && err.message) || '震动失败', 'error')
  })
})

byId('btn-end').addEventListener('click', function () {
  if (!hasDevice() || typeof sepzok.device.releaseAwake !== 'function') {
    toast('当前无法关闭常亮', 'error')
    return
  }
  sepzok.device.releaseAwake().then(function () {
    awake = false
    writeOut('这一局结束，屏幕可以熄了。')
    toast('已结束', 'ok')
  }).catch(function (err) {
    toast((err && err.message) || '停止失败', 'error')
  })
})
`,"styles.css":`/* Hallmark · pre-emit critique: P4 H5 E4 S4 R4 V4
 * macrostructure: Night-shift board
 * theme: Amber Lamp · accent: brass
 */
:root {
  --color-bg: oklch(96% 0.035 80);
  --color-bg-2: oklch(91% 0.045 75);
  --color-ink: oklch(26% 0.05 70);
  --color-muted: oklch(44% 0.04 70);
  --color-line: oklch(82% 0.05 75);
  --color-accent: oklch(50% 0.13 70);
  --color-accent-ink: oklch(99% 0.01 90);
  --color-surface: oklch(99% 0.012 85);
  --color-result: oklch(96% 0.025 80);
  --color-warn: oklch(48% 0.1 70);
  --color-warn-soft: oklch(96% 0.04 85);
  --color-danger: oklch(48% 0.14 25);
  --color-danger-soft: oklch(95% 0.03 25);
  --color-ok: oklch(40% 0.08 155);
  --color-ok-soft: oklch(95% 0.03 155);
  --space-md: 16px; --space-lg: 24px;
  --radius-sm: 6px; --radius-md: 10px; --radius-lg: 4px; --radius-pill: 999px;
  --touch: 44px; --vvh: 100dvh;
  --font-display: "DIN Alternate", "Avenir Next Condensed", "PingFang SC", sans-serif;
  --font-body: "Avenir Next", "PingFang SC", "Hiragino Sans GB", sans-serif;
}
*,*::before,*::after{box-sizing:border-box}
html,body{margin:0;min-height:100%;overflow-x:clip;color:var(--color-ink);font-family:var(--font-body);font-size:16px;line-height:1.5;-webkit-tap-highlight-color:transparent;background:radial-gradient(90% 50% at 80% 0%,oklch(97% 0.06 85),transparent 60%),linear-gradient(180deg,var(--color-bg),var(--color-bg-2))}
button{font:inherit;color:inherit;appearance:none;-webkit-appearance:none;border:0;background:none;cursor:pointer;padding:0}
button:focus-visible{outline:2px solid var(--color-accent);outline-offset:2px}
.app{min-height:var(--vvh);max-width:440px;margin:0 auto;padding:calc(var(--space-md) + var(--safe-t, env(safe-area-inset-top, 0px))) var(--space-md) calc(var(--space-lg) + env(safe-area-inset-bottom,0px));display:flex;flex-direction:column;gap:var(--space-md)}
.mast{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:12px;align-items:start}
.brand{margin:0;font-family:var(--font-display);font-weight:750;font-size:clamp(1.55rem,5vw,2rem);letter-spacing:-.03em;line-height:1.15;font-style:normal;overflow-wrap:anywhere;min-width:0}
.tagline{margin:4px 0 0;color:var(--color-muted);font-size:.9rem}
.pill{display:inline-flex;align-items:center;justify-content:center;min-height:32px;padding:0 12px;border-radius:var(--radius-pill);border:1px solid var(--color-line);background:var(--color-surface);font-size:.78rem;font-weight:650;color:var(--color-muted);white-space:nowrap;align-self:start}
.pill.is-ok{color:var(--color-ok);border-color:color-mix(in oklab,var(--color-ok) 35%,var(--color-line));background:var(--color-ok-soft)}
.pill.is-err{color:var(--color-danger);border-color:color-mix(in oklab,var(--color-danger) 35%,var(--color-line));background:var(--color-danger-soft)}
.banner{padding:12px 14px;border-radius:var(--radius-md);border:1px solid color-mix(in oklab,var(--color-warn) 40%,var(--color-line));background:var(--color-warn-soft);color:var(--color-warn);font-size:.9rem}
.banner[hidden],.toast[hidden]{display:none!important}
.toast{position:sticky;top:calc(8px + var(--safe-t, env(safe-area-inset-top, 0px)));z-index:40;padding:12px 14px;border-radius:var(--radius-md);background:var(--color-ink);color:var(--color-accent-ink);font-size:.9rem}
.toast.is-ok{background:var(--color-ok)}.toast.is-err{background:var(--color-danger)}.toast.is-busy{background:var(--color-accent)}
.stage{background:var(--color-surface);border:1px dashed var(--color-line);border-radius:var(--radius-lg);padding:var(--space-lg) var(--space-md)}
.stage-kicker{margin:0 0 8px;font-size:.78rem;font-weight:700;letter-spacing:.1em;text-transform:uppercase;color:var(--color-accent)}
.stage-title{margin:0;font-family:var(--font-display);font-weight:750;font-size:clamp(1.25rem,4vw,1.55rem);letter-spacing:-.02em;font-style:normal}
.stage-lead{margin:8px 0 16px;color:var(--color-muted);font-size:.9rem}
.btn{display:inline-flex;align-items:center;justify-content:center;min-height:var(--touch);padding:0 18px;border-radius:var(--radius-md);font-weight:700}
.btn-primary{background:var(--color-accent);color:var(--color-accent-ink)}
.btn-ghost{background:transparent;border:1px solid var(--color-line);color:var(--color-ink);margin-top:12px}
.btn-block{width:100%}
.result{margin:14px 0 0;padding:14px;border-radius:var(--radius-md);border:1px solid var(--color-line);background:var(--color-result);min-height:64px;white-space:pre-wrap;overflow-wrap:anywhere}
.colophon{margin:0;text-align:center;color:var(--color-muted);font-size:.78rem}
`}},"demo-harness":{entry:`index.html`,files:{"index.html":`<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover, interactive-widget=resizes-content" />
  <meta name="color-scheme" content="light" />
  <title>Harness 归档</title>
  <link rel="stylesheet" href="./styles.css" />
</head>
<body>
  <div class="app" id="app">
    <header class="mast">
      <div>
        <p class="brand">会话归档</p>
        <p class="tagline">归档而不是直接 wipe</p>
      </div>
      <span class="pill" id="cap-pill">检测中</span>
    </header>
    <div class="banner" id="api-banner" hidden></div>
    <div class="toast" id="toast" role="status" aria-live="polite" hidden></div>
    <section class="stage">
      <div class="pulse-bar" aria-hidden="true"></div>
      <div class="archive-box">
        <div class="lid">会话归档盒</div>
        <p class="tagline" style="margin:0">archiveSession 后历史由宿主保管；本地草稿可清空。宿主可蒸馏增量 harness 规则。</p>
      </div>
      <p class="stage-kicker">草稿</p>
      <h1 class="stage-title">模拟一条用户消息</h1>
      <label class="field-label" for="msg">消息</label>
      <textarea id="msg" rows="5"></textarea>
      <div class="btn-row" style="margin-top:14px">
        <button type="button" class="btn btn-primary" id="btn-archive">归档会话</button>
        <button type="button" class="btn btn-ghost" id="btn-clear">清空输入</button>
      </div>
      <pre class="result" id="out" style="margin-top:12px">归档结果将显示在此</pre>
      <ul class="log" id="log"></ul>
      <p class="empty" id="log-empty" hidden>还没有归档记录。</p>
    </section>
    <footer class="colophon">Harness 归档 · sepzok.harness · 数据只在本机</footer>
  </div>
  <script src="./main.js"><\/script>
</body>
</html>
`,"main.js":`/** Harness 归档 — commercial */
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
`,"styles.css":`/* Hallmark · pre-emit critique: P5 H5 E5 S5 R5 V5
 * macrostructure: Archive box · theme: Sepia Archive · accent: archival-brown
 */
:root {
  --color-bg: oklch(96% 0.02 80);
  --color-bg-2: oklch(92% 0.03 70);
  --color-ink: oklch(26% 0.03 60);
  --color-muted: oklch(48% 0.025 65);
  --color-line: oklch(85% 0.025 75);
  --color-accent: oklch(40% 0.07 55);
  --color-accent-ink: oklch(99% 0.01 90);
  --color-accent-soft: oklch(93% 0.035 70);
  --color-surface: oklch(99% 0.008 90);
  --color-input: oklch(98% 0.012 80);
  --color-chip: oklch(94% 0.025 75);
  --color-result: oklch(96% 0.015 80);
  --color-warn: oklch(48% 0.1 70);
  --color-warn-soft: oklch(95% 0.04 85);
  --color-danger: oklch(48% 0.14 25);
  --color-danger-soft: oklch(95% 0.03 25);
  --color-ok: oklch(42% 0.09 160);
  --color-ok-soft: oklch(95% 0.03 160);
  --color-shadow: oklch(26% 0.03 60 / 0.1);
  --space-md: 16px; --space-lg: 24px;
  --radius-sm: 10px; --radius-md: 14px; --radius-lg: 22px; --radius-pill: 999px;
  --touch: 44px; --vvh: 100dvh; --vv-offset-top: 0px;
  --ease: cubic-bezier(0.22, 1, 0.36, 1); --dur-fast: 150ms; --dur-mid: 280ms;
  --font-display: "Avenir Next", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif;
  --font-body: "Avenir Next", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif;
  --font-mono: "SF Mono", "Menlo", "Consolas", "PingFang SC", monospace;
}
*,*::before,*::after{box-sizing:border-box}
html,body{margin:0;min-height:100%;overflow-x:clip;color:var(--color-ink);font-family:var(--font-body);font-size:16px;line-height:1.5;-webkit-tap-highlight-color:transparent;
background:radial-gradient(800px 380px at 100% 0%,var(--color-accent-soft),transparent 55%),linear-gradient(165deg,var(--color-bg),var(--color-bg-2))}
button,input,textarea{font:inherit;color:inherit;appearance:none;-webkit-appearance:none}
button{border:0;background:none;cursor:pointer;padding:0}
input,textarea{width:100%;border:1px solid var(--color-line);border-radius:var(--radius-sm);padding:10px 14px;background:var(--color-input);min-height:var(--touch)}
textarea{resize:vertical;line-height:1.45}
input:focus-visible,textarea:focus-visible,button:focus-visible{outline:2px solid var(--color-accent);outline-offset:2px}
.app{min-height:var(--vvh);max-width:440px;margin:0 auto;padding:calc(var(--space-md) + var(--safe-t, env(safe-area-inset-top, 0px))) var(--space-md) calc(var(--space-lg) + env(safe-area-inset-bottom,0px));display:flex;flex-direction:column;gap:var(--space-md)}
.app.is-wide{max-width:720px}
.mast{display:grid;grid-template-columns:1fr auto;gap:12px;align-items:start}
.brand{margin:0;font-family:var(--font-display);font-weight:750;font-size:clamp(1.55rem,5vw,2rem);letter-spacing:-.03em;line-height:1.15;font-style:normal;overflow-wrap:anywhere;min-width:0}
.tagline{margin:4px 0 0;color:var(--color-muted);font-size:.9rem}
.pill{display:inline-flex;align-items:center;justify-content:center;min-height:32px;padding:0 12px;border-radius:var(--radius-pill);border:1px solid var(--color-line);background:var(--color-surface);font-size:.78rem;font-weight:650;color:var(--color-muted);white-space:nowrap;align-self:start}
.pill.is-ok{color:var(--color-ok);border-color:color-mix(in oklab,var(--color-ok) 35%,var(--color-line));background:var(--color-ok-soft)}
.pill.is-err{color:var(--color-danger);border-color:color-mix(in oklab,var(--color-danger) 35%,var(--color-line));background:var(--color-danger-soft)}
.banner{padding:12px 14px;border-radius:var(--radius-md);border:1px solid color-mix(in oklab,var(--color-warn) 40%,var(--color-line));background:var(--color-warn-soft);color:var(--color-warn);font-size:.9rem;animation:fade-up var(--dur-mid) var(--ease)}
.banner[hidden]{display:none!important}
.toast{position:sticky;top:calc(8px + var(--safe-t, env(safe-area-inset-top, 0px)));z-index:40;padding:12px 14px;border-radius:var(--radius-md);background:var(--color-ink);color:var(--color-accent-ink);font-size:.9rem;box-shadow:0 10px 28px var(--color-shadow);transition:opacity var(--dur-mid) var(--ease),transform var(--dur-mid) var(--ease)}
.toast[hidden]{display:none!important}
.toast.is-ok{background:var(--color-ok)}.toast.is-err{background:var(--color-danger)}.toast.is-busy{background:var(--color-accent)}
.stage{background:var(--color-surface);border:1px solid var(--color-line);border-radius:var(--radius-lg);box-shadow:0 1px 0 oklch(28% .03 40 / .03),0 14px 36px var(--color-shadow);padding:var(--space-lg) var(--space-md);animation:fade-up var(--dur-mid) var(--ease)}
.stage-kicker{margin:0 0 8px;font-size:.78rem;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:var(--color-accent)}
.stage-title{margin:0;font-family:var(--font-display);font-weight:750;font-size:clamp(1.25rem,4vw,1.55rem);letter-spacing:-.02em;font-style:normal}
.stage-lead{margin:8px 0 16px;color:var(--color-muted);font-size:.9rem}
.field-label{display:block;margin:0 0 8px;font-size:.9rem;font-weight:650}
.btn{display:inline-flex;align-items:center;justify-content:center;min-height:var(--touch);padding:0 18px;border-radius:var(--radius-md);font-weight:700;transition:transform var(--dur-fast) var(--ease),opacity var(--dur-fast) var(--ease)}
.btn:active{transform:translateY(1px)}.btn:disabled{opacity:.45;cursor:not-allowed}
.btn-primary{background:var(--color-accent);color:var(--color-accent-ink)}
.btn-ghost{background:transparent;border:1px solid var(--color-line);color:var(--color-ink)}
.btn-danger{background:var(--color-danger-soft);color:var(--color-danger);border:1px solid color-mix(in oklab,var(--color-danger) 30%,var(--color-line))}
.btn-quiet{background:transparent;color:var(--color-muted);min-height:40px;font-weight:600}
.btn-block{width:100%}.btn-row{display:flex;flex-wrap:wrap;gap:8px}.btn-row .btn{flex:1 1 120px}
.empty{margin:0;padding:20px 12px;text-align:center;color:var(--color-muted);font-size:.92rem}
.result{margin:0;padding:12px 14px;border-radius:var(--radius-md);border:1px solid var(--color-line);background:var(--color-result);font-family:var(--font-mono);font-size:.8rem;line-height:1.45;white-space:pre-wrap;word-break:break-word;max-height:40vh;overflow:auto}
.log{list-style:none;margin:12px 0 0;padding:0;display:flex;flex-direction:column;gap:8px}
.log-item{display:grid;gap:2px;padding:12px 14px;border-radius:var(--radius-md);border:1px solid var(--color-line);background:var(--color-input);animation:fade-up var(--dur-mid) var(--ease)}
.log-item strong{font-size:.95rem}.log-item span{font-size:.82rem;color:var(--color-muted)}
.pulse-bar{height:4px;border-radius:var(--radius-pill);margin:0 0 16px;background:linear-gradient(90deg,transparent,var(--color-accent),transparent);background-size:200% 100%;animation:pulse-slide 1.8s var(--ease) infinite}
@keyframes pulse-slide{0%{background-position:100% 0;opacity:.55}50%{opacity:1}100%{background-position:-100% 0;opacity:.55}}
@keyframes fade-up{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:translateY(0)}}
@media (prefers-reduced-motion:reduce){*,*::before,*::after{animation-duration:.01ms!important;transition-duration:.01ms!important}}
.colophon{margin:0;text-align:center;color:var(--color-muted);font-size:.78rem}
.swatches{display:flex;flex-wrap:wrap;gap:10px;margin:12px 0}
.swatch{width:44px;height:44px;border-radius:50%;border:2px solid transparent;box-shadow:inset 0 0 0 1px oklch(0% 0 0 / .15)}
.swatch.is-on{border-color:var(--color-ink);transform:scale(1.06)}
.phone-bar{height:28px;border-radius:var(--radius-sm) var(--radius-sm) 0 0;background:var(--preview-bar, var(--color-accent));color:var(--preview-ink, #fff);display:flex;align-items:center;justify-content:center;font-size:.72rem;font-weight:700;letter-spacing:.08em}
.preview-body{padding:14px;border:1px solid var(--color-line);border-top:0;border-radius:0 0 var(--radius-md) var(--radius-md);background:var(--color-input);margin-bottom:12px}
.safe-demo{border:1px solid var(--color-line);border-radius:var(--radius-lg);overflow:hidden;background:var(--color-surface)}
.safe-band{padding:10px 12px;font-size:.78rem;font-weight:700;color:var(--color-accent-ink);background:var(--color-accent);text-align:center}
.safe-band.bottom{background:color-mix(in oklab,var(--color-accent) 75%,var(--color-ink))}
.safe-body{padding:14px}
.metrics{margin:0 0 12px;padding:10px 12px;border-radius:var(--radius-sm);background:var(--color-chip);font-family:var(--font-mono);font-size:.78rem;line-height:1.45}
.composer-fixed{position:sticky;bottom:0;padding-top:8px;background:linear-gradient(180deg,transparent,var(--color-bg-2) 30%)}
.port-jack{width:48px;height:48px;border-radius:50%;border:3px solid var(--color-accent);margin:0 auto 12px;box-shadow:inset 0 0 0 8px var(--color-accent-soft)}
.signal{height:6px;border-radius:999px;margin:0 0 14px;background:repeating-linear-gradient(90deg,var(--color-accent) 0 12px,transparent 12px 18px);animation:pulse-slide 1.6s var(--ease) infinite}
.archive-box{border:1px solid var(--color-line);border-radius:var(--radius-md);padding:16px;margin-bottom:14px;background:linear-gradient(180deg,var(--color-accent-soft),var(--color-surface))}
.archive-box .lid{font-weight:750;margin-bottom:6px}
.stage-panel{min-height:180px;border-radius:var(--radius-lg);border:1px solid var(--color-line);background:linear-gradient(120deg,var(--color-accent-soft),var(--color-surface));display:flex;align-items:flex-end;padding:16px;box-shadow:0 14px 36px var(--color-shadow)}
.hud{font-family:var(--font-mono);font-size:.82rem;white-space:pre-wrap;color:var(--color-ink)}
`}},"demo-home-info":{entry:`index.html`,files:{"index.html":`<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover, interactive-widget=resizes-content" />
  <meta name="color-scheme" content="light" />
  <title>吉祥物消息</title>
  <link rel="stylesheet" href="./styles.css" />
</head>
<body>
  <div class="app" id="app">
    <header class="mast">
      <div class="mast-text">
        <p class="brand">吉祥物消息</p>
        <p class="tagline">让应用在首页信息栏说一句话</p>
      </div>
      <span class="pill" id="api-pill" aria-live="polite">检测中</span>
    </header>
    <div class="banner" id="api-banner" hidden></div>
    <div class="toast" id="toast" role="status" aria-live="polite" hidden></div>
    <section class="stage" aria-labelledby="say-title">
      <p class="stage-kicker">气泡</p>
      <h1 id="say-title" class="stage-title">信息栏提示</h1>
      <p class="stage-lead">与托盘提醒、全屏唤起不同：这是吉祥物气泡。运行中会浮层展示；关掉浮层回首页，未读仍会开口。</p>
      <label class="field-label" for="text">文案</label>
      <textarea id="text" class="field field-area" rows="3" maxlength="140">今天的习惯已打卡～</textarea>
      <p class="field-label" id="pose-label">姿势</p>
      <div class="dur-row" id="pose-chips" role="group" aria-labelledby="pose-label">
        <button type="button" class="chip is-active" data-pose="">默认</button>
        <button type="button" class="chip" data-pose="wave">招手</button>
        <button type="button" class="chip" data-pose="cheer">欢呼</button>
        <button type="button" class="chip" data-pose="think">思考</button>
      </div>
      <div class="btn-row spaced">
        <button type="button" class="btn btn-primary" id="btn-say">发送提示</button>
        <button type="button" class="btn btn-ghost" id="btn-replace">换一句（同 tag）</button>
      </div>
      <button type="button" class="btn btn-danger btn-block spaced-top" id="btn-clear">清除消息</button>
    </section>
    <section class="stage log-stage" aria-labelledby="log-title">
      <p class="stage-kicker">记录</p>
      <h2 id="log-title" class="stage-title stage-title-sm">操作记录</h2>
      <ul class="log" id="log"></ul>
      <p class="empty" id="log-empty" hidden>还没有记录。</p>
    </section>
    <footer class="colophon">吉祥物消息 · 数据只在本机</footer>
  </div>
  <script src="./main.js"><\/script>
</body>
</html>
`,"main.js":`/**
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
`,"styles.css":`/* Hallmark · pre-emit critique: P5 H5 E4 S5 R4 V5
 * macrostructure: Mast + stage + chips · tone: warm amber schedule · genre: zhuanchang-craft
 * theme: Amber Schedule · paper: warm-sand · display: rounded-sans · accent: amber
 * audience: people setting a gentle nudge · use: sepzok.remind product
 */
:root {
  --color-bg: oklch(97% 0.02 85);
  --color-bg-2: oklch(93% 0.035 75);
  --color-ink: oklch(28% 0.04 55);
  --color-muted: oklch(48% 0.03 55);
  --color-line: oklch(86% 0.025 75);
  --color-accent: oklch(58% 0.15 65);
  --color-accent-ink: oklch(99% 0.01 85);
  --color-accent-soft: oklch(94% 0.05 75);
  --color-surface: oklch(99.5% 0.008 85);
  --color-input: oklch(98% 0.012 80);
  --color-chip: oklch(95% 0.03 80);
  --color-warn: oklch(48% 0.1 70);
  --color-warn-soft: oklch(95% 0.04 85);
  --color-danger: oklch(48% 0.14 25);
  --color-danger-soft: oklch(95% 0.03 25);
  --color-ok: oklch(42% 0.09 160);
  --color-ok-soft: oklch(95% 0.03 160);
  --color-shadow: oklch(28% 0.04 55 / 0.1);

  --space-md: 16px; --space-lg: 24px;
  --radius-sm: 10px; --radius-md: 14px; --radius-lg: 22px; --radius-pill: 999px;
  --touch: 44px; --vvh: 100dvh; --vv-offset-top: 0px;
  --ease: cubic-bezier(0.22, 1, 0.36, 1); --dur-fast: 150ms; --dur-mid: 280ms;
  --font-display: "Avenir Next", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif;
  --font-body: "Avenir Next", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif;

  --font-display: "Plus Jakarta Sans", "Avenir Next", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif;
  --font-body: "Plus Jakarta Sans", "Avenir Next", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif;
}
html, body {
  background:
    radial-gradient(900px 420px at 85% -8%, var(--color-accent-soft), transparent 58%),
    linear-gradient(165deg, var(--color-bg) 0%, var(--color-bg-2) 100%);
}

*,*::before,*::after{box-sizing:border-box}
html,body{margin:0;min-height:100%;overflow-x:clip;color:var(--color-ink);font-family:var(--font-body);font-size:16px;line-height:1.5;-webkit-tap-highlight-color:transparent}
button,input,textarea{font:inherit;color:inherit;appearance:none;-webkit-appearance:none}
button{border:0;background:none;cursor:pointer;padding:0}
input,textarea{width:100%;border:1px solid var(--color-line);border-radius:var(--radius-sm);padding:10px 14px;background:var(--color-input);min-height:var(--touch)}
textarea{resize:vertical;line-height:1.45}
input:focus-visible,textarea:focus-visible,button:focus-visible{outline:2px solid var(--color-accent);outline-offset:2px}
.app{min-height:var(--vvh);max-width:440px;margin:0 auto;padding:calc(var(--space-md) + var(--safe-t, env(safe-area-inset-top, 0px))) var(--space-md) calc(var(--space-lg) + env(safe-area-inset-bottom,0px));display:flex;flex-direction:column;gap:var(--space-md)}
.mast{display:grid;grid-template-columns:1fr auto;gap:var(--space-sm);align-items:start}
.brand{margin:0;font-family:var(--font-display);font-weight:750;font-size:clamp(1.65rem,5vw,2.1rem);letter-spacing:-0.03em;line-height:1.15}
.tagline{margin:4px 0 0;color:var(--color-muted);font-size:.9rem}
.pill{display:inline-flex;align-items:center;justify-content:center;min-height:32px;padding:0 12px;border-radius:var(--radius-pill);border:1px solid var(--color-line);background:var(--color-surface);font-size:.78rem;font-weight:650;color:var(--color-muted);white-space:nowrap;align-self:start}
.pill.is-ok{color:var(--color-ok);border-color:color-mix(in oklab,var(--color-ok) 35%,var(--color-line));background:var(--color-ok-soft)}
.pill.is-err{color:var(--color-danger);border-color:color-mix(in oklab,var(--color-danger) 35%,var(--color-line));background:var(--color-danger-soft)}
.banner{padding:12px 14px;border-radius:var(--radius-md);border:1px solid color-mix(in oklab,var(--color-warn) 40%,var(--color-line));background:var(--color-warn-soft);color:var(--color-warn);font-size:.9rem;animation:fade-up var(--dur-mid) var(--ease)}
.banner[hidden]{display:none!important}
.toast{position:sticky;top:calc(8px + var(--safe-t, env(safe-area-inset-top, 0px)));z-index:40;padding:12px 14px;border-radius:var(--radius-md);background:var(--color-ink);color:var(--color-accent-ink);font-size:.9rem;box-shadow:0 10px 28px var(--color-shadow);transition:opacity var(--dur-mid) var(--ease),transform var(--dur-mid) var(--ease)}
.toast[hidden]{display:none!important}
.toast.is-ok{background:var(--color-ok)}.toast.is-err{background:var(--color-danger)}.toast.is-busy{background:var(--color-accent)}
.stage{background:var(--color-surface);border:1px solid var(--color-line);border-radius:var(--radius-lg);box-shadow:0 1px 0 oklch(28% .03 40 / .03),0 14px 36px var(--color-shadow);padding:var(--space-lg) var(--space-md);animation:fade-up var(--dur-mid) var(--ease)}
.stage-kicker{margin:0 0 8px;font-size:.78rem;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:var(--color-accent)}
.stage-title{margin:0;font-family:var(--font-display);font-weight:750;font-size:clamp(1.35rem,4vw,1.7rem);letter-spacing:-.02em}
.stage-lead{margin:8px 0 16px;color:var(--color-muted);font-size:.9rem}
.field-label{display:block;margin:0 0 8px;font-size:.9rem;font-weight:650}
.dur-row,.chips{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:16px}
.chip{min-height:var(--touch);padding:0 16px;border-radius:var(--radius-pill);border:1px solid var(--color-line);background:var(--color-chip);font-weight:650;font-size:.92rem;transition:transform var(--dur-fast) var(--ease),background var(--dur-fast) var(--ease),border-color var(--dur-fast) var(--ease),color var(--dur-fast) var(--ease)}
.chip:hover{border-color:var(--color-accent)}.chip:active{transform:translateY(1px)}
.chip.is-active{background:var(--color-accent);border-color:var(--color-accent);color:var(--color-accent-ink)}
.chip:disabled{opacity:.45;cursor:not-allowed}
.btn{display:inline-flex;align-items:center;justify-content:center;min-height:var(--touch);padding:0 18px;border-radius:var(--radius-md);font-weight:700;transition:transform var(--dur-fast) var(--ease),opacity var(--dur-fast) var(--ease),background var(--dur-fast) var(--ease)}
.btn:active{transform:translateY(1px)}.btn:disabled{opacity:.45;cursor:not-allowed}
.btn-primary{background:var(--color-accent);color:var(--color-accent-ink)}
.btn-ghost{background:transparent;border:1px solid var(--color-line);color:var(--color-ink)}
.btn-danger{background:var(--color-danger-soft);color:var(--color-danger);border:1px solid color-mix(in oklab,var(--color-danger) 30%,var(--color-line))}
.btn-quiet{background:transparent;color:var(--color-muted);min-height:40px;font-weight:600}
.btn-block{width:100%}.btn-row{display:flex;flex-wrap:wrap;gap:8px}.btn-row .btn{flex:1 1 120px}
.empty{margin:0;padding:20px 12px;text-align:center;color:var(--color-muted);font-size:.92rem}
.empty[hidden],.log[hidden]{display:none!important}
@keyframes fade-up{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:translateY(0)}}
@media (prefers-reduced-motion:reduce){*,*::before,*::after{animation-duration:.01ms!important;transition-duration:.01ms!important}}
.sr-only{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);border:0}
.colophon{margin:0;text-align:center;color:var(--color-muted);font-size:.78rem}
.field{margin-bottom:12px}

.clock-face {
  width: 120px; height: 120px; margin: 8px auto 20px; border-radius: 50%;
  border: 3px solid var(--color-accent); display: grid; place-items: center;
  font-family: var(--font-display); font-weight: 750; font-size: 1.75rem; letter-spacing: -0.03em;
  background:
    radial-gradient(circle at 35% 30%, oklch(100% 0.01 85 / 0.9), transparent 45%),
    var(--color-accent-soft);
  box-shadow: inset 0 0 0 8px var(--color-surface), 0 12px 28px var(--color-shadow);
  transition: transform var(--dur-mid) var(--ease);
}
.clock-face.is-pulse { transform: scale(1.04); }
.log { list-style: none; margin: 12px 0 0; padding: 0; display: flex; flex-direction: column; gap: 8px; }
.log-item {
  display: grid; gap: 2px; padding: 12px 14px; border-radius: var(--radius-md);
  border: 1px solid var(--color-line); background: var(--color-input);
  animation: fade-up var(--dur-mid) var(--ease);
}
.log-item strong { font-size: 0.95rem; }
.log-item span { font-size: 0.82rem; color: var(--color-muted); }

.btn-row.spaced { margin-top: 16px; }
.spaced-top { margin-top: 8px; }
.stage-title-sm { font-size: 1.25rem; }
.field-area { min-height: 96px; }
`}},"demo-home-widget":{entry:`index.html`,files:{"index.html":`<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover, interactive-widget=resizes-content" />
  <meta name="color-scheme" content="light" />
  <title>首页小组件</title>
  <link rel="stylesheet" href="./styles.css" />
</head>
<body>
  <div class="app" id="app">
    <header class="mast">
      <div>
        <p class="brand">今日计数</p>
        <p class="tagline">先加到应用库，首页才会出现卡片</p>
      </div>
      <span class="pill" id="cap-pill">检测中</span>
    </header>
    <div class="banner" id="api-banner" hidden></div>
    <div class="toast" id="toast" role="status" aria-live="polite" hidden></div>
    <section class="board" aria-labelledby="today-label">
      <p class="board-kicker" id="today-label">今日</p>
      <p class="board-num" id="count">0</p>
      <p class="board-unit">次</p>
      <p class="board-note" id="note">还没有记过</p>
      <button type="button" class="btn btn-primary btn-block" id="btn-plus">加一</button>
      <button type="button" class="btn btn-ghost btn-block" id="btn-reset">清零</button>
    </section>
    <footer class="colophon">首页小组件 · 只存在这台手机</footer>
  </div>
  <script src="./main.js"><\/script>
</body>
</html>
`,"main.js":`/**
 * 首页小组件 — set_meta homeWidget + widget.html
 * storage: sepzap-demo-home-widget-
 */
var PREFIX = 'sepzap-demo-home-widget-'
var KEYS = { count: PREFIX + 'count', day: PREFIX + 'day' }

function byId(id) { return document.getElementById(id) }
function todayKey() {
  var d = new Date()
  return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate()
}
function loadJSON(key, fallback) {
  try {
    var raw = localStorage.getItem(key)
    if (raw == null) return fallback
    return JSON.parse(raw)
  } catch (e) {
    return fallback
  }
}
function saveJSON(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
    return true
  } catch (e) {
    toast('本地保存失败', 'error')
    return false
  }
}
var toastTimer = null
function toast(msg, kind) {
  var el = byId('toast')
  if (!el) return
  el.hidden = !msg
  el.textContent = msg || ''
  el.classList.remove('is-ok', 'is-err')
  if (kind === 'ok') el.classList.add('is-ok')
  else if (kind === 'error') el.classList.add('is-err')
  if (toastTimer) clearTimeout(toastTimer)
  if (msg) toastTimer = setTimeout(function () { el.hidden = true }, 2400)
}
function showBanner(msg) {
  var el = byId('api-banner')
  if (!el) return
  el.hidden = !msg
  el.textContent = msg || ''
}
function readCount() {
  var day = loadJSON(KEYS.day, '')
  var n = loadJSON(KEYS.count, 0)
  if (day !== todayKey()) return 0
  return typeof n === 'number' && Number.isFinite(n) ? Math.max(0, Math.floor(n)) : 0
}
function writeCount(n) {
  saveJSON(KEYS.day, todayKey())
  saveJSON(KEYS.count, n)
}
function paint(n) {
  byId('count').textContent = String(n)
  byId('note').textContent = n > 0 ? ('今天已记 ' + n + ' 次') : '还没有记过'
}

var count = readCount()
paint(count)

var pill = byId('cap-pill')
showBanner('加到应用库后，回首页看这张卡片。')
pill.textContent = '可计数'
pill.classList.add('is-ok')

byId('btn-plus').addEventListener('click', function () {
  count += 1
  writeCount(count)
  paint(count)
  toast('已加上', 'ok')
})
byId('btn-reset').addEventListener('click', function () {
  count = 0
  writeCount(count)
  paint(count)
  toast('已清零', 'ok')
})
`,"styles.css":`/* Hallmark · pre-emit critique: P4 H5 E4 S4 R4 V4
 * macrostructure: Tally stub
 * theme: Slate Score · accent: ink teal
 */
:root {
  --color-bg: oklch(96.5% 0.012 220);
  --color-bg-2: oklch(92% 0.02 215);
  --color-ink: oklch(22% 0.035 230);
  --color-muted: oklch(44% 0.025 220);
  --color-line: oklch(82% 0.02 220);
  --color-accent: oklch(40% 0.07 210);
  --color-accent-ink: oklch(99% 0.01 210);
  --color-surface: oklch(99% 0.006 220);
  --color-chip: oklch(95% 0.018 215);
  --color-warn: oklch(46% 0.08 70);
  --color-warn-soft: oklch(96% 0.03 85);
  --color-danger: oklch(48% 0.14 25);
  --color-danger-soft: oklch(95% 0.03 25);
  --color-ok: oklch(40% 0.08 155);
  --color-ok-soft: oklch(95% 0.03 155);
  --color-rule: oklch(78% 0.02 220);
  --space-md: 16px;
  --space-lg: 24px;
  --radius-sm: 8px;
  --radius-md: 12px;
  --radius-lg: 6px;
  --radius-pill: 999px;
  --touch: 44px;
  --vvh: 100dvh;
  --font-display: "Avenir Next Condensed", "DIN Alternate", "PingFang SC", "Hiragino Sans GB", sans-serif;
  --font-body: "Avenir Next", "PingFang SC", "Hiragino Sans GB", sans-serif;
}
*, *::before, *::after { box-sizing: border-box; }
html, body {
  margin: 0;
  min-height: 100%;
  overflow-x: clip;
  color: var(--color-ink);
  font-family: var(--font-body);
  font-size: 16px;
  line-height: 1.5;
  background:
    repeating-linear-gradient(
      180deg,
      transparent,
      transparent 31px,
      color-mix(in oklab, var(--color-rule) 45%, transparent) 31px,
      color-mix(in oklab, var(--color-rule) 45%, transparent) 32px
    ),
    linear-gradient(180deg, var(--color-bg), var(--color-bg-2));
  -webkit-tap-highlight-color: transparent;
}
button {
  font: inherit;
  color: inherit;
  appearance: none;
  -webkit-appearance: none;
  border: 0;
  background: none;
  cursor: pointer;
  padding: 0;
}
button:focus-visible {
  outline: 2px solid var(--color-accent);
  outline-offset: 2px;
}
.app {
  min-height: var(--vvh);
  max-width: 440px;
  margin: 0 auto;
  padding: calc(var(--space-md) + var(--safe-t, env(safe-area-inset-top, 0px))) var(--space-md) calc(var(--space-lg) + env(safe-area-inset-bottom, 0px));
  display: flex;
  flex-direction: column;
  gap: var(--space-md);
}
.mast { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 12px; align-items: start; }
.brand {
  margin: 0;
  font-family: var(--font-display);
  font-weight: 750;
  font-size: clamp(1.55rem, 5vw, 2rem);
  letter-spacing: -0.03em;
  line-height: 1.15;
  font-style: normal;
  overflow-wrap: anywhere;
  min-width: 0;
}
.tagline { margin: 4px 0 0; color: var(--color-muted); font-size: 0.9rem; }
.pill {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 32px;
  padding: 0 12px;
  border-radius: var(--radius-pill);
  border: 1px solid var(--color-line);
  background: var(--color-surface);
  font-size: 0.78rem;
  font-weight: 650;
  color: var(--color-muted);
  white-space: nowrap;
  align-self: start;
}
.pill.is-ok { color: var(--color-ok); border-color: color-mix(in oklab, var(--color-ok) 35%, var(--color-line)); background: var(--color-ok-soft); }
.pill.is-err { color: var(--color-danger); border-color: color-mix(in oklab, var(--color-danger) 35%, var(--color-line)); background: var(--color-danger-soft); }
.banner {
  padding: 12px 14px;
  border-radius: var(--radius-md);
  border: 1px solid color-mix(in oklab, var(--color-warn) 40%, var(--color-line));
  background: var(--color-warn-soft);
  color: var(--color-warn);
  font-size: 0.9rem;
}
.banner[hidden], .toast[hidden] { display: none !important; }
.toast {
  position: sticky;
  top: calc(8px + var(--safe-t, env(safe-area-inset-top, 0px)));
  z-index: 40;
  padding: 12px 14px;
  border-radius: var(--radius-md);
  background: var(--color-ink);
  color: var(--color-accent-ink);
  font-size: 0.9rem;
}
.toast.is-ok { background: var(--color-ok); }
.toast.is-err { background: var(--color-danger); }
.board {
  background: var(--color-surface);
  border: 2px solid var(--color-ink);
  border-radius: var(--radius-lg);
  padding: 22px 18px 18px;
  text-align: center;
}
.board-kicker {
  margin: 0;
  font-size: 0.78rem;
  font-weight: 700;
  letter-spacing: 0.16em;
  text-transform: uppercase;
  color: var(--color-accent);
}
.board-num {
  margin: 4px 0 0;
  font-family: var(--font-display);
  font-weight: 800;
  font-style: normal;
  font-size: clamp(3.4rem, 18vw, 5.4rem);
  letter-spacing: -0.04em;
  line-height: 0.95;
  font-variant-numeric: tabular-nums;
  overflow-wrap: anywhere;
}
.board-unit {
  margin: 4px 0 0;
  font-weight: 700;
  letter-spacing: 0.12em;
  color: var(--color-muted);
}
.board-note {
  margin: 12px 0 16px;
  color: var(--color-muted);
  font-size: 0.88rem;
}
.btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: var(--touch);
  padding: 0 18px;
  border-radius: var(--radius-md);
  font-weight: 700;
}
.btn:active { transform: translateY(1px); }
.btn:disabled { opacity: 0.45; cursor: not-allowed; }
.btn-primary { background: var(--color-accent); color: var(--color-accent-ink); }
.btn-ghost {
  background: transparent;
  border: 1px solid var(--color-line);
  color: var(--color-ink);
  margin-top: 10px;
}
.btn-block { width: 100%; }
.colophon { margin: 4px 0 0; text-align: center; color: var(--color-muted); font-size: 0.78rem; }
@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after { animation-duration: 0.01ms !important; transition-duration: 0.01ms !important; }
}
`,"widget.html":`<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <meta name="color-scheme" content="light" />
  <title>今日</title>
  <style>
    html, body {
      margin: 0;
      height: 100%;
      overflow-x: hidden;
      overflow-y: hidden;
      color: #1a2744;
      font-family: "Avenir Next", "PingFang SC", "Hiragino Sans GB", sans-serif;
      background: #eef3f7;
    }
    .card {
      box-sizing: border-box;
      height: 100%;
      padding: 12px 14px;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      gap: 6px;
    }
    .kicker {
      margin: 0;
      font-size: 11px;
      font-weight: 700;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      color: #2f6f78;
    }
    .num {
      margin: 0;
      font-size: 28px;
      font-weight: 800;
      letter-spacing: -0.04em;
      line-height: 1;
      font-variant-numeric: tabular-nums;
    }
    .hint {
      margin: 0;
      font-size: 12px;
      color: #5b6b82;
    }
    button {
      appearance: none;
      -webkit-appearance: none;
      border: 0;
      background: #2f6f78;
      color: #fff;
      font: inherit;
      font-weight: 700;
      font-size: 13px;
      min-height: 32px;
      border-radius: 8px;
      padding: 0 10px;
    }
  </style>
</head>
<body>
  <div class="card">
    <div>
      <p class="kicker">今日</p>
      <p class="num" id="count">0</p>
    </div>
    <div>
      <p class="hint" id="hint">点空白处打开</p>
      <button type="button" id="plus">加一</button>
    </div>
  </div>
  <script>
    var PREFIX = 'sepzap-demo-home-widget-'
    var KEYS = { count: PREFIX + 'count', day: PREFIX + 'day' }
    function todayKey() {
      var d = new Date()
      return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate()
    }
    function readCount() {
      try {
        var day = JSON.parse(localStorage.getItem(KEYS.day) || '""')
        var n = JSON.parse(localStorage.getItem(KEYS.count) || '0')
        if (day !== todayKey()) return 0
        return typeof n === 'number' && isFinite(n) ? Math.max(0, Math.floor(n)) : 0
      } catch (e) {
        return 0
      }
    }
    function writeCount(n) {
      try {
        localStorage.setItem(KEYS.day, JSON.stringify(todayKey()))
        localStorage.setItem(KEYS.count, JSON.stringify(n))
      } catch (e) {}
    }
    function paint() {
      var n = readCount()
      document.getElementById('count').textContent = String(n)
    }
    document.getElementById('plus').addEventListener('click', function (ev) {
      ev.stopPropagation()
      writeCount(readCount() + 1)
      paint()
    })
    paint()
  <\/script>
</body>
</html>
`},homeWidget:{entry:`widget.html`,size:`s`}},"demo-lan-room":{entry:`index.html`,files:{"index.html":`<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover, interactive-widget=resizes-content" />
  <meta name="color-scheme" content="dark" />
  <title>局域网房间</title>
  <link rel="stylesheet" href="./styles.css" />
</head>
<body>
  <div class="app" id="app">
    <header class="mast">
      <div>
        <p class="brand">局域网房间</p>
        <p class="tagline">同 Wi‑Fi 即时联机</p>
      </div>
      <span class="pill" id="cap-pill">检测中</span>
    </header>
    <div class="banner" id="api-banner" hidden></div>
    <div class="toast" id="toast" role="status" aria-live="polite" hidden></div>
    <section class="stage">
      <div class="signal" aria-hidden="true"></div>
      <p class="stage-kicker">主机</p>
      <h1 class="stage-title">创建房间</h1>
      <p class="stage-lead">createRoom → 分享 joinText → 对端 joinRoom → send。同一网络上打开同一应用即可联机。</p>
      <div class="btn-row">
        <button type="button" class="btn btn-primary" id="btn-create">创建房间</button>
        <button type="button" class="btn btn-ghost" id="btn-send">发送 ping</button>
      </div>
    </section>
    <section class="stage">
      <p class="stage-kicker">加入</p>
      <h2 class="stage-title" style="font-size:1.2rem">粘贴 joinText</h2>
      <label class="field-label" for="join">joinText</label>
      <textarea id="join" rows="4" placeholder="粘贴对端 joinText"></textarea>
      <button type="button" class="btn btn-ghost btn-block" id="btn-join" style="margin-top:12px">加入房间</button>
    </section>
    <section class="stage">
      <p class="stage-kicker">房间日志</p>
      <pre class="result" id="out">等待操作…</pre>
      <ul class="log" id="log"></ul>
      <p class="empty" id="log-empty" hidden>还没有房间记录。</p>
    </section>
    <footer class="colophon">局域网房间 · sepzok.lan · 数据只在本机</footer>
  </div>
  <script src="./main.js"><\/script>
</body>
</html>
`,"main.js":`/** 局域网房间 — commercial: sepzok.lan */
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
  byId('out').textContent = (prev && prev !== '等待操作…' ? prev + '\\n' : '') + line;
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
`,"styles.css":`/* Hallmark · pre-emit critique: P5 H5 E5 S5 R5 V5
 * macrostructure: Lobby + log · theme: Neon Lobby · accent: lan-cyan
 */
:root {
  --color-bg: oklch(16% 0.04 230);
  --color-bg-2: oklch(12% 0.04 240);
  --color-ink: oklch(95% 0.02 210);
  --color-muted: oklch(72% 0.03 220);
  --color-line: oklch(30% 0.04 230);
  --color-accent: oklch(74% 0.14 210);
  --color-accent-ink: oklch(14% 0.03 230);
  --color-accent-soft: oklch(28% 0.06 220);
  --color-surface: oklch(20% 0.035 230);
  --color-input: oklch(18% 0.03 230);
  --color-chip: oklch(24% 0.035 225);
  --color-result: oklch(15% 0.03 230);
  --color-warn: oklch(78% 0.12 80);
  --color-warn-soft: oklch(28% 0.05 80);
  --color-danger: oklch(70% 0.16 25);
  --color-danger-soft: oklch(28% 0.05 25);
  --color-ok: oklch(75% 0.12 160);
  --color-ok-soft: oklch(28% 0.05 160);
  --color-shadow: oklch(0% 0 0 / 0.4);
  --space-md: 16px; --space-lg: 24px;
  --radius-sm: 10px; --radius-md: 14px; --radius-lg: 22px; --radius-pill: 999px;
  --touch: 44px; --vvh: 100dvh; --vv-offset-top: 0px;
  --ease: cubic-bezier(0.22, 1, 0.36, 1); --dur-fast: 150ms; --dur-mid: 280ms;
  --font-display: "Avenir Next", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif;
  --font-body: "Avenir Next", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif;
  --font-mono: "SF Mono", "Menlo", "Consolas", "PingFang SC", monospace;
}
*,*::before,*::after{box-sizing:border-box}
html,body{margin:0;min-height:100%;overflow-x:clip;color:var(--color-ink);font-family:var(--font-body);font-size:16px;line-height:1.5;-webkit-tap-highlight-color:transparent;
background:radial-gradient(800px 380px at 100% 0%,var(--color-accent-soft),transparent 55%),linear-gradient(165deg,var(--color-bg),var(--color-bg-2))}
button,input,textarea{font:inherit;color:inherit;appearance:none;-webkit-appearance:none}
button{border:0;background:none;cursor:pointer;padding:0}
input,textarea{width:100%;border:1px solid var(--color-line);border-radius:var(--radius-sm);padding:10px 14px;background:var(--color-input);min-height:var(--touch)}
textarea{resize:vertical;line-height:1.45}
input:focus-visible,textarea:focus-visible,button:focus-visible{outline:2px solid var(--color-accent);outline-offset:2px}
.app{min-height:var(--vvh);max-width:440px;margin:0 auto;padding:calc(var(--space-md) + var(--safe-t, env(safe-area-inset-top, 0px))) var(--space-md) calc(var(--space-lg) + env(safe-area-inset-bottom,0px));display:flex;flex-direction:column;gap:var(--space-md)}
.app.is-wide{max-width:720px}
.mast{display:grid;grid-template-columns:1fr auto;gap:12px;align-items:start}
.brand{margin:0;font-family:var(--font-display);font-weight:750;font-size:clamp(1.55rem,5vw,2rem);letter-spacing:-.03em;line-height:1.15;font-style:normal;overflow-wrap:anywhere;min-width:0}
.tagline{margin:4px 0 0;color:var(--color-muted);font-size:.9rem}
.pill{display:inline-flex;align-items:center;justify-content:center;min-height:32px;padding:0 12px;border-radius:var(--radius-pill);border:1px solid var(--color-line);background:var(--color-surface);font-size:.78rem;font-weight:650;color:var(--color-muted);white-space:nowrap;align-self:start}
.pill.is-ok{color:var(--color-ok);border-color:color-mix(in oklab,var(--color-ok) 35%,var(--color-line));background:var(--color-ok-soft)}
.pill.is-err{color:var(--color-danger);border-color:color-mix(in oklab,var(--color-danger) 35%,var(--color-line));background:var(--color-danger-soft)}
.banner{padding:12px 14px;border-radius:var(--radius-md);border:1px solid color-mix(in oklab,var(--color-warn) 40%,var(--color-line));background:var(--color-warn-soft);color:var(--color-warn);font-size:.9rem;animation:fade-up var(--dur-mid) var(--ease)}
.banner[hidden]{display:none!important}
.toast{position:sticky;top:calc(8px + var(--safe-t, env(safe-area-inset-top, 0px)));z-index:40;padding:12px 14px;border-radius:var(--radius-md);background:var(--color-ink);color:var(--color-accent-ink);font-size:.9rem;box-shadow:0 10px 28px var(--color-shadow);transition:opacity var(--dur-mid) var(--ease),transform var(--dur-mid) var(--ease)}
.toast[hidden]{display:none!important}
.toast.is-ok{background:var(--color-ok)}.toast.is-err{background:var(--color-danger)}.toast.is-busy{background:var(--color-accent)}
.stage{background:var(--color-surface);border:1px solid var(--color-line);border-radius:var(--radius-lg);box-shadow:0 1px 0 oklch(28% .03 40 / .03),0 14px 36px var(--color-shadow);padding:var(--space-lg) var(--space-md);animation:fade-up var(--dur-mid) var(--ease)}
.stage-kicker{margin:0 0 8px;font-size:.78rem;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:var(--color-accent)}
.stage-title{margin:0;font-family:var(--font-display);font-weight:750;font-size:clamp(1.25rem,4vw,1.55rem);letter-spacing:-.02em;font-style:normal}
.stage-lead{margin:8px 0 16px;color:var(--color-muted);font-size:.9rem}
.field-label{display:block;margin:0 0 8px;font-size:.9rem;font-weight:650}
.btn{display:inline-flex;align-items:center;justify-content:center;min-height:var(--touch);padding:0 18px;border-radius:var(--radius-md);font-weight:700;transition:transform var(--dur-fast) var(--ease),opacity var(--dur-fast) var(--ease)}
.btn:active{transform:translateY(1px)}.btn:disabled{opacity:.45;cursor:not-allowed}
.btn-primary{background:var(--color-accent);color:var(--color-accent-ink)}
.btn-ghost{background:transparent;border:1px solid var(--color-line);color:var(--color-ink)}
.btn-danger{background:var(--color-danger-soft);color:var(--color-danger);border:1px solid color-mix(in oklab,var(--color-danger) 30%,var(--color-line))}
.btn-quiet{background:transparent;color:var(--color-muted);min-height:40px;font-weight:600}
.btn-block{width:100%}.btn-row{display:flex;flex-wrap:wrap;gap:8px}.btn-row .btn{flex:1 1 120px}
.empty{margin:0;padding:20px 12px;text-align:center;color:var(--color-muted);font-size:.92rem}
.result{margin:0;padding:12px 14px;border-radius:var(--radius-md);border:1px solid var(--color-line);background:var(--color-result);font-family:var(--font-mono);font-size:.8rem;line-height:1.45;white-space:pre-wrap;word-break:break-word;max-height:40vh;overflow:auto}
.log{list-style:none;margin:12px 0 0;padding:0;display:flex;flex-direction:column;gap:8px}
.log-item{display:grid;gap:2px;padding:12px 14px;border-radius:var(--radius-md);border:1px solid var(--color-line);background:var(--color-input);animation:fade-up var(--dur-mid) var(--ease)}
.log-item strong{font-size:.95rem}.log-item span{font-size:.82rem;color:var(--color-muted)}
.pulse-bar{height:4px;border-radius:var(--radius-pill);margin:0 0 16px;background:linear-gradient(90deg,transparent,var(--color-accent),transparent);background-size:200% 100%;animation:pulse-slide 1.8s var(--ease) infinite}
@keyframes pulse-slide{0%{background-position:100% 0;opacity:.55}50%{opacity:1}100%{background-position:-100% 0;opacity:.55}}
@keyframes fade-up{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:translateY(0)}}
@media (prefers-reduced-motion:reduce){*,*::before,*::after{animation-duration:.01ms!important;transition-duration:.01ms!important}}
.colophon{margin:0;text-align:center;color:var(--color-muted);font-size:.78rem}
.swatches{display:flex;flex-wrap:wrap;gap:10px;margin:12px 0}
.swatch{width:44px;height:44px;border-radius:50%;border:2px solid transparent;box-shadow:inset 0 0 0 1px oklch(0% 0 0 / .15)}
.swatch.is-on{border-color:var(--color-ink);transform:scale(1.06)}
.phone-bar{height:28px;border-radius:var(--radius-sm) var(--radius-sm) 0 0;background:var(--preview-bar, var(--color-accent));color:var(--preview-ink, #fff);display:flex;align-items:center;justify-content:center;font-size:.72rem;font-weight:700;letter-spacing:.08em}
.preview-body{padding:14px;border:1px solid var(--color-line);border-top:0;border-radius:0 0 var(--radius-md) var(--radius-md);background:var(--color-input);margin-bottom:12px}
.safe-demo{border:1px solid var(--color-line);border-radius:var(--radius-lg);overflow:hidden;background:var(--color-surface)}
.safe-band{padding:10px 12px;font-size:.78rem;font-weight:700;color:var(--color-accent-ink);background:var(--color-accent);text-align:center}
.safe-band.bottom{background:color-mix(in oklab,var(--color-accent) 75%,var(--color-ink))}
.safe-body{padding:14px}
.metrics{margin:0 0 12px;padding:10px 12px;border-radius:var(--radius-sm);background:var(--color-chip);font-family:var(--font-mono);font-size:.78rem;line-height:1.45}
.composer-fixed{position:sticky;bottom:0;padding-top:8px;background:linear-gradient(180deg,transparent,var(--color-bg-2) 30%)}
.port-jack{width:48px;height:48px;border-radius:50%;border:3px solid var(--color-accent);margin:0 auto 12px;box-shadow:inset 0 0 0 8px var(--color-accent-soft)}
.signal{height:6px;border-radius:999px;margin:0 0 14px;background:repeating-linear-gradient(90deg,var(--color-accent) 0 12px,transparent 12px 18px);animation:pulse-slide 1.6s var(--ease) infinite}
.archive-box{border:1px solid var(--color-line);border-radius:var(--radius-md);padding:16px;margin-bottom:14px;background:linear-gradient(180deg,var(--color-accent-soft),var(--color-surface))}
.archive-box .lid{font-weight:750;margin-bottom:6px}
.stage-panel{min-height:180px;border-radius:var(--radius-lg);border:1px solid var(--color-line);background:linear-gradient(120deg,var(--color-accent-soft),var(--color-surface));display:flex;align-items:flex-end;padding:16px;box-shadow:0 14px 36px var(--color-shadow)}
.hud{font-family:var(--font-mono);font-size:.82rem;white-space:pre-wrap;color:var(--color-ink)}
`}},"demo-list-preview":{entry:`index.html`,files:{"index.html":`<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover, interactive-widget=resizes-content" />
  <meta name="color-scheme" content="light" />
  <title>首页摘要</title>
  <link rel="stylesheet" href="./styles.css" />
</head>
<body>
  <div class="app" id="app">
    <header class="mast">
      <div>
        <p class="brand">首页摘要</p>
        <p class="tagline">先加入应用库再到应用列表</p>
      </div>
      <span class="pill" id="cap-pill">检测中</span>
    </header>
    <div class="banner" id="api-banner" hidden></div>
    <div class="toast" id="toast" role="status" aria-live="polite" hidden></div>
    <section class="stage">
      <p class="stage-kicker">这一行</p>
      <h1 class="stage-title">写到应用列表</h1>
      <p class="stage-lead">设置里没有单独一项。只从内置打开，应用列表不会出现这一行。添加到应用库后，到「应用」列表看这一行。</p>
      <label class="field-label" for="line">摘要</label>
      <textarea id="line" rows="3" maxlength="80" autocomplete="off">今天喝了 3 杯</textarea>
      <button type="button" class="btn btn-primary btn-block" id="btn-set">写到列表</button>
      <button type="button" class="btn btn-ghost btn-block" id="btn-clear">清除这一行</button>
      <p class="result" id="out">还没有写过。</p>
    </section>
    <footer class="colophon">首页摘要 · 只存在这台手机</footer>
  </div>
  <script src="./main.js"><\/script>
</body>
</html>
`,"main.js":`/**
 * 首页摘要 — sepzok.listPreview.set / clear
 * storage: sepzap-demo-list-preview-
 */
var PREFIX = 'sepzap-demo-list-preview-'
var KEYS = { draft: PREFIX + 'draft' }

function byId(id) { return document.getElementById(id) }
function loadJSON(key, fallback) {
  try {
    var raw = localStorage.getItem(key)
    if (raw == null) return fallback
    return JSON.parse(raw)
  } catch (e) { return fallback }
}
function saveJSON(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
    return true
  } catch (e) {
    toast('本地保存失败', 'error')
    return false
  }
}
var toastTimer = null
function toast(msg, kind) {
  var el = byId('toast')
  if (!el) return
  el.hidden = !msg
  el.textContent = msg || ''
  el.classList.remove('is-ok', 'is-err', 'is-busy')
  if (kind === 'ok') el.classList.add('is-ok')
  else if (kind === 'error') el.classList.add('is-err')
  else if (kind === 'busy') el.classList.add('is-busy')
  if (toastTimer) clearTimeout(toastTimer)
  if (msg) toastTimer = setTimeout(function () { el.hidden = true }, 2800)
}
function showBanner(msg) {
  var el = byId('api-banner')
  if (!el) return
  el.hidden = !msg
  el.textContent = msg || ''
}
function hasListPreview() {
  return typeof sepzok !== 'undefined' && sepzok.listPreview && typeof sepzok.listPreview.set === 'function'
}
function cleanLine(text) {
  return String(text || '').replace(/<[^>]*>/g, ' ').replace(/\\s+/g, ' ').trim()
}

var line = byId('line')
line.value = loadJSON(KEYS.draft, line.value) || line.value
line.addEventListener('input', function () { saveJSON(KEYS.draft, line.value) })

var pill = byId('cap-pill')
if (!hasListPreview()) {
  showBanner('当前写不到应用列表这一行。用安装版打开，并先添加到应用库。')
  pill.textContent = '未就绪'
  pill.classList.add('is-err')
} else {
  showBanner('添加到应用库后，到「应用」列表看这一行。只从内置打开，列表里不会出现这一行。')
  pill.textContent = '可写'
  pill.classList.add('is-ok')
}

byId('btn-set').addEventListener('click', function () {
  var text = cleanLine(line.value)
  saveJSON(KEYS.draft, line.value)
  if (!text) {
    toast('先写一句', 'error')
    return
  }
  if (!hasListPreview()) {
    toast('当前写不到应用列表这一行', 'error')
    return
  }
  sepzok.listPreview.set({ text: text, at: Date.now() }).then(function () {
    byId('out').textContent = '已写：' + text
    toast('已写到应用列表', 'ok')
  }).catch(function (err) {
    toast((err && err.message) || '写入失败', 'error')
  })
})

byId('btn-clear').addEventListener('click', function () {
  if (!hasListPreview() || typeof sepzok.listPreview.clear !== 'function') {
    toast('当前清不掉这一行', 'error')
    return
  }
  sepzok.listPreview.clear().then(function () {
    byId('out').textContent = '已清除。应用列表这一行会回到应用简介。'
    toast('已清除', 'ok')
  }).catch(function (err) {
    toast((err && err.message) || '清除失败', 'error')
  })
})
`,"styles.css":`/* Hallmark · pre-emit critique: P4 H5 E4 S4 R4 V4
 * macrostructure: Home-row slip
 * theme: Slate Card · accent: ink blue
 */
:root {
  --color-bg: oklch(96% 0.012 250);
  --color-bg-2: oklch(92% 0.02 245);
  --color-ink: oklch(24% 0.04 250);
  --color-muted: oklch(44% 0.03 245);
  --color-line: oklch(82% 0.025 245);
  --color-accent: oklch(42% 0.1 250);
  --color-accent-ink: oklch(99% 0.01 250);
  --color-surface: oklch(99% 0.008 250);
  --color-input: oklch(98% 0.01 250);
  --color-result: oklch(95% 0.015 250);
  --color-warn: oklch(46% 0.08 70);
  --color-warn-soft: oklch(96% 0.03 85);
  --color-danger: oklch(48% 0.14 25);
  --color-danger-soft: oklch(95% 0.03 25);
  --color-ok: oklch(40% 0.08 155);
  --color-ok-soft: oklch(95% 0.03 155);
  --space-md: 16px; --space-lg: 24px;
  --radius-sm: 6px; --radius-md: 10px; --radius-lg: 2px; --radius-pill: 999px;
  --touch: 44px; --vvh: 100dvh;
  --font-display: "Iowan Old Style", "Songti SC", "PingFang SC", serif;
  --font-body: "Avenir Next", "PingFang SC", "Hiragino Sans GB", sans-serif;
}
*,*::before,*::after{box-sizing:border-box}
html,body{margin:0;min-height:100%;overflow-x:clip;color:var(--color-ink);font-family:var(--font-body);font-size:16px;line-height:1.5;-webkit-tap-highlight-color:transparent;background:linear-gradient(180deg,var(--color-bg),var(--color-bg-2))}
button,textarea{font:inherit;color:inherit;appearance:none;-webkit-appearance:none}
button{border:0;background:none;cursor:pointer;padding:0}
textarea{width:100%;border:1px solid var(--color-line);border-radius:var(--radius-sm);padding:10px 14px;background:var(--color-input);min-height:var(--touch);resize:vertical}
textarea:focus-visible,button:focus-visible{outline:2px solid var(--color-accent);outline-offset:2px}
.app{min-height:var(--vvh);max-width:440px;margin:0 auto;padding:calc(var(--space-md) + var(--safe-t, env(safe-area-inset-top, 0px))) var(--space-md) calc(var(--space-lg) + env(safe-area-inset-bottom,0px));display:flex;flex-direction:column;gap:var(--space-md)}
.mast{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:12px;align-items:start}
.brand{margin:0;font-family:var(--font-display);font-weight:750;font-size:clamp(1.55rem,5vw,2rem);letter-spacing:-.02em;line-height:1.15;font-style:normal;overflow-wrap:anywhere;min-width:0}
.tagline{margin:4px 0 0;color:var(--color-muted);font-size:.9rem}
.pill{display:inline-flex;align-items:center;justify-content:center;min-height:32px;padding:0 12px;border-radius:var(--radius-pill);border:1px solid var(--color-line);background:var(--color-surface);font-size:.78rem;font-weight:650;color:var(--color-muted);white-space:nowrap;align-self:start}
.pill.is-ok{color:var(--color-ok);border-color:color-mix(in oklab,var(--color-ok) 35%,var(--color-line));background:var(--color-ok-soft)}
.pill.is-err{color:var(--color-danger);border-color:color-mix(in oklab,var(--color-danger) 35%,var(--color-line));background:var(--color-danger-soft)}
.banner{padding:12px 14px;border-radius:var(--radius-md);border:1px solid color-mix(in oklab,var(--color-warn) 40%,var(--color-line));background:var(--color-warn-soft);color:var(--color-warn);font-size:.9rem}
.banner[hidden],.toast[hidden]{display:none!important}
.toast{position:sticky;top:calc(8px + var(--safe-t, env(safe-area-inset-top, 0px)));z-index:40;padding:12px 14px;border-radius:var(--radius-md);background:var(--color-ink);color:var(--color-accent-ink);font-size:.9rem}
.toast.is-ok{background:var(--color-ok)}.toast.is-err{background:var(--color-danger)}.toast.is-busy{background:var(--color-accent)}
.stage{background:var(--color-surface);border:1px solid var(--color-line);border-left:6px solid var(--color-accent);border-radius:var(--radius-lg);padding:var(--space-lg) var(--space-md)}
.stage-kicker{margin:0 0 8px;font-size:.78rem;font-weight:700;letter-spacing:.1em;text-transform:uppercase;color:var(--color-accent)}
.stage-title{margin:0;font-family:var(--font-display);font-weight:750;font-size:clamp(1.25rem,4vw,1.55rem);letter-spacing:-.02em;font-style:normal}
.stage-lead{margin:8px 0 16px;color:var(--color-muted);font-size:.9rem}
.field-label{display:block;margin:0 0 8px;font-size:.9rem;font-weight:650}
.btn{display:inline-flex;align-items:center;justify-content:center;min-height:var(--touch);padding:0 18px;border-radius:var(--radius-md);font-weight:700}
.btn:disabled{opacity:.45;cursor:not-allowed}
.btn-primary{background:var(--color-accent);color:var(--color-accent-ink);margin-top:14px}
.btn-ghost{background:transparent;border:1px solid var(--color-line);color:var(--color-ink);margin:12px 0 0}
.btn-block{width:100%}
.result{margin:14px 0 0;padding:14px;border-radius:var(--radius-md);border:1px solid var(--color-line);background:var(--color-result);min-height:64px;white-space:pre-wrap;overflow-wrap:anywhere}
.colophon{margin:0;text-align:center;color:var(--color-muted);font-size:.78rem}
`,"widget.html":`<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <meta name="color-scheme" content="light" />
  <title>摘要</title>
  <style>
    html, body {
      margin: 0;
      height: 100%;
      overflow-x: hidden;
      overflow-y: hidden;
      color: #1a2744;
      font-family: "Avenir Next", "PingFang SC", "Hiragino Sans GB", sans-serif;
      background: #f4f7fb;
    }
    .card {
      box-sizing: border-box;
      height: 100%;
      padding: 12px 14px;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      gap: 6px;
    }
    .kicker {
      margin: 0;
      font-size: 11px;
      font-weight: 700;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      color: #3b5b8c;
    }
    .line {
      margin: 0;
      font-size: 15px;
      font-weight: 650;
      line-height: 1.35;
      overflow-wrap: anywhere;
    }
    .hint {
      margin: 0;
      font-size: 12px;
      color: #5b6b82;
    }
    button {
      appearance: none;
      -webkit-appearance: none;
      border: 0;
      background: #3b5b8c;
      color: #fff;
      font: inherit;
      font-weight: 700;
      font-size: 13px;
      min-height: 32px;
      border-radius: 8px;
      padding: 0 10px;
    }
  </style>
</head>
<body>
  <div class="card">
    <div>
      <p class="kicker">摘要</p>
      <p class="line" id="line">还没有写过</p>
    </div>
    <div>
      <p class="hint" id="hint">点空白处打开</p>
      <button type="button" id="refresh">刷新</button>
    </div>
  </div>
  <script>
    var PREFIX = 'sepzap-demo-list-preview-'
    var KEYS = { draft: PREFIX + 'draft' }
    function readDraft() {
      try {
        var raw = localStorage.getItem(KEYS.draft)
        if (raw == null) return ''
        var parsed = JSON.parse(raw)
        return typeof parsed === 'string' ? parsed : String(parsed || '')
      } catch (e) {
        return ''
      }
    }
    function paint() {
      var text = String(readDraft() || '').replace(/<[^>]*>/g, ' ').replace(/\\s+/g, ' ').trim()
      document.getElementById('line').textContent = text || '还没有写过'
    }
    document.getElementById('refresh').addEventListener('click', function (ev) {
      ev.stopPropagation()
      paint()
    })
    paint()
  <\/script>
</body>
</html>
`},homeWidget:{entry:`widget.html`,size:`s`}},"demo-local-storage":{entry:`index.html`,files:{"index.html":`<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover, interactive-widget=resizes-content" />
  <meta name="color-scheme" content="light" />
  <title>本地存储前缀</title>
  <link rel="stylesheet" href="./styles.css" />
</head>
<body>
  <div class="app" id="app">
    <header class="mast">
      <div>
        <p class="brand">本地存储</p>
        <p class="tagline">前缀隔离，刷新仍在</p>
      </div>
      <span class="pill" id="cap-pill">前缀就绪</span>
    </header>
    <div class="banner" id="api-banner" hidden></div>
    <div class="toast" id="toast" role="status" aria-live="polite" hidden></div>
    <section class="stage">
      <div class="pulse-bar" aria-hidden="true"></div>
      <p class="stage-kicker">笔记</p>
      <h1 class="stage-title">写入带前缀的键</h1>
      <p class="stage-lead">所有键使用 sepzap-demo-local-storage- 前缀。宿主还可按 appId 再隔离一层。</p>
      <label class="field-label" for="note">内容</label>
      <textarea id="note" rows="7" maxlength="8000" placeholder="写下一段本地草稿"></textarea>
      <div class="btn-row" style="margin-top:14px">
        <button type="button" class="btn btn-primary" id="btn-save">保存</button>
        <button type="button" class="btn btn-danger" id="btn-clear">清除</button>
      </div>
    </section>
    <section class="stage">
      <p class="stage-kicker">键名</p>
      <h2 class="stage-title" style="font-size:1.2rem">当前键</h2>
      <pre class="result" id="keyhint" style="margin-top:12px">—</pre>
      <pre class="result" id="out" style="margin-top:10px">—</pre>
      <ul class="log" id="log"></ul>
      <p class="empty" id="log-empty" hidden>还没有保存记录。</p>
    </section>
    <footer class="colophon">本地存储 · localStorage 前缀 · 数据只在本机</footer>
  </div>
  <script src="./main.js"><\/script>
</body>
</html>
`,"main.js":`/** 本地存储前缀 — commercial */
var PREFIX = 'sepzap-demo-local-storage-';
var KEYS = { draft: PREFIX + 'draft', log: PREFIX + 'log', seeded: PREFIX + 'seeded' };
var SEED = '示例草稿：前缀隔离后，刷新页面仍能读回。';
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

installKeyboardAssist();
if (!loadJSON(KEYS.seeded, false)) {
  if (!loadJSON(KEYS.draft, null)) saveJSON(KEYS.draft, SEED);
  saveJSON(KEYS.log, [{ id: 'seed-l1', title: '示例保存', detail: 'seed draft', at: Date.now() - 3600000, ok: true }]);
  saveJSON(KEYS.seeded, true);
}
byId('keyhint').textContent = KEYS.draft;
byId('note').value = loadJSON(KEYS.draft, '') || '';
byId('out').textContent = byId('note').value ? '已加载草稿（' + byId('note').value.length + ' 字）' : '空';
renderLog(loadJSON(KEYS.log, []));
byId('cap-pill').classList.add('is-ok');
toast('已加载本地草稿', 'ok');
byId('btn-save').onclick = function () {
  if (saveJSON(KEYS.draft, byId('note').value)) {
    byId('out').textContent = '已写入\\n' + KEYS.draft;
    pushLog({ id: uid(), title: '已保存', detail: byId('note').value.length + ' 字', at: Date.now(), ok: true });
    toast('已保存', 'ok');
  }
};
byId('btn-clear').onclick = function () {
  localStorage.removeItem(KEYS.draft);
  byId('note').value = '';
  byId('out').textContent = '已清除';
  pushLog({ id: uid(), title: '已清除', detail: KEYS.draft, at: Date.now(), ok: true });
  toast('已清除', 'ok');
};
`,"styles.css":`/* Hallmark · pre-emit critique: P5 H5 E5 S5 R5 V5
 * macrostructure: Note vault · theme: Kraft Paper · accent: seal-brown
 */
:root {
  --color-bg: oklch(96% 0.02 85);
  --color-bg-2: oklch(92% 0.03 75);
  --color-ink: oklch(25% 0.03 60);
  --color-muted: oklch(47% 0.025 65);
  --color-line: oklch(85% 0.025 75);
  --color-accent: oklch(42% 0.08 55);
  --color-accent-ink: oklch(99% 0.01 90);
  --color-accent-soft: oklch(93% 0.035 70);
  --color-surface: oklch(99% 0.008 90);
  --color-input: oklch(98% 0.012 85);
  --color-chip: oklch(94% 0.025 80);
  --color-result: oklch(96% 0.015 85);
  --color-warn: oklch(48% 0.1 70);
  --color-warn-soft: oklch(95% 0.04 85);
  --color-danger: oklch(48% 0.14 25);
  --color-danger-soft: oklch(95% 0.03 25);
  --color-ok: oklch(42% 0.09 160);
  --color-ok-soft: oklch(95% 0.03 160);
  --color-shadow: oklch(25% 0.03 60 / 0.1);
  --space-md: 16px; --space-lg: 24px;
  --radius-sm: 10px; --radius-md: 14px; --radius-lg: 22px; --radius-pill: 999px;
  --touch: 44px; --vvh: 100dvh; --vv-offset-top: 0px;
  --ease: cubic-bezier(0.22, 1, 0.36, 1); --dur-fast: 150ms; --dur-mid: 280ms;
  --font-display: "Avenir Next", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif;
  --font-body: "Avenir Next", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif;
  --font-mono: "SF Mono", "Menlo", "Consolas", "PingFang SC", monospace;
}
*,*::before,*::after{box-sizing:border-box}
html,body{margin:0;min-height:100%;overflow-x:clip;color:var(--color-ink);font-family:var(--font-body);font-size:16px;line-height:1.5;-webkit-tap-highlight-color:transparent;
background:radial-gradient(800px 380px at 100% 0%,var(--color-accent-soft),transparent 55%),linear-gradient(165deg,var(--color-bg),var(--color-bg-2))}
button,input,textarea{font:inherit;color:inherit;appearance:none;-webkit-appearance:none}
button{border:0;background:none;cursor:pointer;padding:0}
input,textarea{width:100%;border:1px solid var(--color-line);border-radius:var(--radius-sm);padding:10px 14px;background:var(--color-input);min-height:var(--touch)}
textarea{resize:vertical;line-height:1.45}
input:focus-visible,textarea:focus-visible,button:focus-visible{outline:2px solid var(--color-accent);outline-offset:2px}
.app{min-height:var(--vvh);max-width:440px;margin:0 auto;padding:calc(var(--space-md) + var(--safe-t, env(safe-area-inset-top, 0px))) var(--space-md) calc(var(--space-lg) + env(safe-area-inset-bottom,0px));display:flex;flex-direction:column;gap:var(--space-md)}
.mast{display:grid;grid-template-columns:1fr auto;gap:12px;align-items:start}
.brand{margin:0;font-family:var(--font-display);font-weight:750;font-size:clamp(1.55rem,5vw,2rem);letter-spacing:-.03em;line-height:1.15;font-style:normal;overflow-wrap:anywhere;min-width:0}
.tagline{margin:4px 0 0;color:var(--color-muted);font-size:.9rem}
.pill{display:inline-flex;align-items:center;justify-content:center;min-height:32px;padding:0 12px;border-radius:var(--radius-pill);border:1px solid var(--color-line);background:var(--color-surface);font-size:.78rem;font-weight:650;color:var(--color-muted);white-space:nowrap;align-self:start}
.pill.is-ok{color:var(--color-ok);border-color:color-mix(in oklab,var(--color-ok) 35%,var(--color-line));background:var(--color-ok-soft)}
.pill.is-err{color:var(--color-danger);border-color:color-mix(in oklab,var(--color-danger) 35%,var(--color-line));background:var(--color-danger-soft)}
.banner{padding:12px 14px;border-radius:var(--radius-md);border:1px solid color-mix(in oklab,var(--color-warn) 40%,var(--color-line));background:var(--color-warn-soft);color:var(--color-warn);font-size:.9rem;animation:fade-up var(--dur-mid) var(--ease)}
.banner[hidden]{display:none!important}
.toast{position:sticky;top:calc(8px + var(--safe-t, env(safe-area-inset-top, 0px)));z-index:40;padding:12px 14px;border-radius:var(--radius-md);background:var(--color-ink);color:var(--color-accent-ink);font-size:.9rem;box-shadow:0 10px 28px var(--color-shadow);transition:opacity var(--dur-mid) var(--ease),transform var(--dur-mid) var(--ease)}
.toast[hidden]{display:none!important}
.toast.is-ok{background:var(--color-ok)}.toast.is-err{background:var(--color-danger)}.toast.is-busy{background:var(--color-accent)}
.stage{background:var(--color-surface);border:1px solid var(--color-line);border-radius:var(--radius-lg);box-shadow:0 1px 0 oklch(28% .03 40 / .03),0 14px 36px var(--color-shadow);padding:var(--space-lg) var(--space-md);animation:fade-up var(--dur-mid) var(--ease)}
.stage-kicker{margin:0 0 8px;font-size:.78rem;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:var(--color-accent)}
.stage-title{margin:0;font-family:var(--font-display);font-weight:750;font-size:clamp(1.25rem,4vw,1.55rem);letter-spacing:-.02em;font-style:normal}
.stage-lead{margin:8px 0 16px;color:var(--color-muted);font-size:.9rem}
.field-label{display:block;margin:0 0 8px;font-size:.9rem;font-weight:650}
.field{margin-bottom:12px}
.btn{display:inline-flex;align-items:center;justify-content:center;min-height:var(--touch);padding:0 18px;border-radius:var(--radius-md);font-weight:700;transition:transform var(--dur-fast) var(--ease),opacity var(--dur-fast) var(--ease)}
.btn:active{transform:translateY(1px)}.btn:disabled{opacity:.45;cursor:not-allowed}
.btn-primary{background:var(--color-accent);color:var(--color-accent-ink)}
.btn-ghost{background:transparent;border:1px solid var(--color-line);color:var(--color-ink)}
.btn-danger{background:var(--color-danger-soft);color:var(--color-danger);border:1px solid color-mix(in oklab,var(--color-danger) 30%,var(--color-line))}
.btn-quiet{background:transparent;color:var(--color-muted);min-height:40px;font-weight:600}
.btn-block{width:100%}.btn-row{display:flex;flex-wrap:wrap;gap:8px}.btn-row .btn{flex:1 1 120px}
.empty{margin:0;padding:20px 12px;text-align:center;color:var(--color-muted);font-size:.92rem}
.result{margin:0;padding:12px 14px;border-radius:var(--radius-md);border:1px solid var(--color-line);background:var(--color-result);font-family:var(--font-mono);font-size:.8rem;line-height:1.45;white-space:pre-wrap;word-break:break-word;max-height:40vh;overflow:auto}
.log{list-style:none;margin:12px 0 0;padding:0;display:flex;flex-direction:column;gap:8px}
.log-item{display:grid;gap:2px;padding:12px 14px;border-radius:var(--radius-md);border:1px solid var(--color-line);background:var(--color-input);animation:fade-up var(--dur-mid) var(--ease)}
.log-item strong{font-size:.95rem}.log-item span{font-size:.82rem;color:var(--color-muted)}
.meta-row{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:12px}
.tag{display:inline-flex;align-items:center;min-height:28px;padding:0 10px;border-radius:var(--radius-pill);border:1px solid var(--color-line);background:var(--color-chip);font-size:.75rem;font-weight:700;color:var(--color-muted)}
.conn{display:flex;align-items:center;gap:10px;margin:0 0 12px}
.conn-dot{width:10px;height:10px;border-radius:50%;background:var(--color-muted);flex-shrink:0}
.conn-dot.on{background:var(--color-ok);box-shadow:0 0 0 4px color-mix(in oklab,var(--color-ok) 20%,transparent)}
.conn-dot.off{background:var(--color-danger)}
.pulse-bar{height:4px;border-radius:var(--radius-pill);margin:0 0 16px;background:linear-gradient(90deg,transparent,var(--color-accent),transparent);background-size:200% 100%;animation:pulse-slide 1.8s var(--ease) infinite}
@keyframes pulse-slide{0%{background-position:100% 0;opacity:.55}50%{opacity:1}100%{background-position:-100% 0;opacity:.55}}
@keyframes fade-up{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:translateY(0)}}
@media (prefers-reduced-motion:reduce){*,*::before,*::after{animation-duration:.01ms!important;transition-duration:.01ms!important}}
.colophon{margin:0;text-align:center;color:var(--color-muted);font-size:.78rem}
.stage-visual{min-height:140px;border-radius:var(--radius-md);border:1px dashed var(--color-line);display:grid;place-items:center;margin-bottom:14px;background:linear-gradient(135deg,var(--color-accent-soft),var(--color-surface));color:var(--color-muted);font-size:.9rem;text-align:center;padding:16px}
.swatches{display:flex;flex-wrap:wrap;gap:10px;margin:12px 0}
.swatch{width:44px;height:44px;border-radius:50%;border:2px solid transparent;box-shadow:inset 0 0 0 1px oklch(0% 0 0 / .15)}
.swatch.is-on{border-color:var(--color-ink);transform:scale(1.06)}
.phone-bar{height:28px;border-radius:var(--radius-sm) var(--radius-sm) 0 0;background:var(--preview-bar, var(--color-accent));color:var(--preview-ink, #fff);display:flex;align-items:center;justify-content:center;font-size:.72rem;font-weight:700;letter-spacing:.08em}
.preview-body{padding:14px;border:1px solid var(--color-line);border-top:0;border-radius:0 0 var(--radius-md) var(--radius-md);background:var(--color-input);margin-bottom:12px}
.safe-demo{border:1px solid var(--color-line);border-radius:var(--radius-lg);overflow:hidden;background:var(--color-surface)}
.safe-band{padding:10px 12px;font-size:.78rem;font-weight:700;color:var(--color-accent-ink);background:var(--color-accent);text-align:center}
.safe-band.bottom{background:color-mix(in oklab,var(--color-accent) 75%,var(--color-ink))}
.safe-body{padding:14px}
.metrics{margin:0 0 12px;padding:10px 12px;border-radius:var(--radius-sm);background:var(--color-chip);font-family:var(--font-mono);font-size:.78rem;line-height:1.45}
.composer-fixed{position:sticky;bottom:0;padding-top:8px;background:linear-gradient(180deg,transparent,var(--color-bg-2) 30%)}
.port-jack{width:48px;height:48px;border-radius:50%;border:3px solid var(--color-accent);margin:0 auto 12px;box-shadow:inset 0 0 0 8px var(--color-accent-soft);animation:pulse-slide 2.4s var(--ease) infinite}
.signal{height:6px;border-radius:999px;margin:0 0 14px;background:repeating-linear-gradient(90deg,var(--color-accent) 0 12px,transparent 12px 18px);animation:pulse-slide 1.6s var(--ease) infinite}
.archive-box{border:1px solid var(--color-line);border-radius:var(--radius-md);padding:16px;margin-bottom:14px;background:linear-gradient(180deg,var(--color-accent-soft),var(--color-surface))}
.archive-box .lid{font-weight:750;margin-bottom:6px}
.app.is-wide{max-width:720px}
.stage-panel{min-height:180px;border-radius:var(--radius-lg);border:1px solid var(--color-line);background:linear-gradient(120deg,var(--color-accent-soft),var(--color-surface));display:flex;align-items:flex-end;padding:16px;box-shadow:0 14px 36px var(--color-shadow)}
.hud{font-family:var(--font-mono);font-size:.82rem;white-space:pre-wrap;color:var(--color-ink)}
`}},"demo-media-pick":{entry:`index.html`,files:{"index.html":`<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover, interactive-widget=resizes-content" />
  <meta name="color-scheme" content="light" />
  <title>相册与拍照</title>
  <link rel="stylesheet" href="./styles.css" />
</head>
<body>
  <div class="app" id="app">
    <header class="mast">
      <div>
        <p class="brand">相册与拍照</p>
        <p class="tagline">系统相机和相册，不是网页文件框</p>
      </div>
      <span class="pill" id="cap-pill">检测中</span>
    </header>
    <div class="banner" id="api-banner" hidden></div>
    <div class="toast" id="toast" role="status" aria-live="polite" hidden></div>

    <section class="stage">
      <p class="stage-kicker">接触印</p>
      <h1 class="stage-title">先看一张</h1>
      <p class="stage-lead">点「添加图片」会先问拍照还是相册。常见 4MB 左右的手机照片可以直接用，不会被模型上限挡掉。</p>
      <figure class="well" id="well">
        <img id="preview" alt="" hidden />
        <p class="well-empty" id="well-empty">还没有照片</p>
      </figure>
      <p class="meta" id="meta">未选图</p>
      <div class="btn-row">
        <button type="button" class="btn btn-primary" id="btn-add">添加图片</button>
        <button type="button" class="btn btn-ghost" id="btn-album">直接相册</button>
        <button type="button" class="btn btn-ghost" id="btn-multi">多选相册</button>
      </div>
    </section>

    <section class="stage">
      <p class="stage-kicker">记录</p>
      <h2 class="stage-title">本次选图</h2>
      <ul class="log" id="log"></ul>
      <p class="empty" id="log-empty">还没有记录。</p>
    </section>

    <footer class="colophon">相册与拍照 · sepzok.media.pick · 数据只在本机</footer>
  </div>

  <div class="sheet-overlay" id="pick-sheet" hidden>
    <div class="sheet" role="dialog" aria-labelledby="pick-sheet-title">
      <p class="sheet-title" id="pick-sheet-title">添加图片</p>
      <p class="sheet-lead">走宿主相册与拍照插件。桌面预览会打开系统文件选择。</p>
      <button type="button" class="btn btn-primary btn-block" id="btn-sheet-camera">拍照</button>
      <button type="button" class="btn btn-ghost btn-block" id="btn-sheet-album">从相册选择</button>
      <button type="button" class="btn btn-quiet btn-block" id="btn-sheet-cancel">取消</button>
    </div>
  </div>
  <input id="pick-file" class="sr-only" type="file" accept="image/*" tabindex="-1" />
  <script src="./main.js"><\/script>
</body>
</html>
`,"main.js":`/**
 * 相册与拍照 — commercial demo: sepzok.media.pick
 * storage: sepzap-demo-media-pick-
 */
var PREFIX = 'sepzap-demo-media-pick-'
var KEYS = { log: PREFIX + 'log' }
var PICK_INPUT_FOCUS_CANCEL_MS = 1500

function byId(id) {
  return document.getElementById(id)
}

function loadJSON(key, fallback) {
  try {
    var raw = localStorage.getItem(key)
    if (raw == null) return fallback
    return JSON.parse(raw)
  } catch (e) {
    return fallback
  }
}

function saveJSON(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
    return true
  } catch (e) {
    toast('本地保存失败', 'error')
    return false
  }
}

var toastTimer = null
function toast(msg, kind) {
  var el = byId('toast')
  if (!el) return
  el.hidden = !msg
  el.textContent = msg || ''
  el.classList.remove('is-ok', 'is-err', 'is-busy')
  if (kind === 'ok') el.classList.add('is-ok')
  else if (kind === 'error') el.classList.add('is-err')
  else if (kind === 'busy') el.classList.add('is-busy')
  if (toastTimer) clearTimeout(toastTimer)
  if (msg) toastTimer = setTimeout(function () { el.hidden = true }, 2800)
}

function showBanner(msg) {
  var el = byId('api-banner')
  if (!el) return
  el.hidden = !msg
  el.textContent = msg || ''
}

function hasSepzokMedia() {
  return (
    typeof sepzok !== 'undefined' &&
    sepzok.media &&
    typeof sepzok.media.pick === 'function'
  )
}

function setSheet(open) {
  var el = byId('pick-sheet')
  if (el) el.hidden = !open
}

function formatBytes(n) {
  if (!n) return '—'
  if (n < 1024) return n + ' B'
  if (n < 1024 * 1024) return (n / 1024).toFixed(1) + ' KB'
  return (n / (1024 * 1024)).toFixed(2) + ' MB'
}

function estimateDataUrlBytes(dataUrl) {
  var i = String(dataUrl || '').indexOf('base64,')
  if (i < 0) return String(dataUrl || '').length
  var b64 = dataUrl.slice(i + 7).replace(/\\s/g, '')
  return Math.floor((b64.length * 3) / 4)
}

function renderLog(list) {
  var ul = byId('log')
  var empty = byId('log-empty')
  ul.textContent = ''
  if (!list || !list.length) {
    ul.hidden = true
    empty.hidden = false
    return
  }
  ul.hidden = false
  empty.hidden = true
  list.slice().reverse().forEach(function (item) {
    var li = document.createElement('li')
    li.className = 'log-item'
    var s = document.createElement('strong')
    s.textContent = item.title
    var sp = document.createElement('span')
    sp.textContent = item.detail || ''
    li.appendChild(s)
    li.appendChild(sp)
    ul.appendChild(li)
  })
}

function showImages(images, source) {
  var first = images && images[0]
  var preview = byId('preview')
  var empty = byId('well-empty')
  var meta = byId('meta')
  if (!first || !first.dataUrl) {
    preview.hidden = true
    preview.removeAttribute('src')
    empty.hidden = false
    meta.textContent = '未选图'
    return
  }
  preview.src = first.dataUrl
  preview.hidden = false
  empty.hidden = true
  var bytes = estimateDataUrlBytes(first.dataUrl)
  meta.textContent =
    (source === 'camera' ? '拍照' : '相册') +
    ' · ' +
    images.length +
    ' 张 · ' +
    formatBytes(bytes) +
    (first.mime ? ' · ' + first.mime : '')
}

async function pickFallback(source, maxCount) {
  var inputEl = byId('pick-file')
  if (source === 'camera') {
    if (typeof window.requestHostPermission === 'function') {
      var cam = await window.requestHostPermission('camera')
      if (cam === 'denied') throw new Error('需允许使用相机')
    }
    inputEl.setAttribute('capture', 'environment')
    inputEl.removeAttribute('multiple')
  } else {
    inputEl.removeAttribute('capture')
    if (maxCount > 1) inputEl.setAttribute('multiple', '')
    else inputEl.removeAttribute('multiple')
  }
  inputEl.value = ''
  inputEl.setAttribute('accept', 'image/*')
  var files = await new Promise(function (resolve, reject) {
    var settled = false
    function finish(list) {
      if (settled) return
      settled = true
      inputEl.removeEventListener('change', onChange)
      window.removeEventListener('focus', onFocus)
      resolve(list)
    }
    function onChange() {
      finish(inputEl.files ? Array.from(inputEl.files) : [])
    }
    function onFocus() {
      window.setTimeout(function () {
        if (!settled) finish([])
      }, PICK_INPUT_FOCUS_CANCEL_MS)
    }
    inputEl.addEventListener('change', onChange, { once: true })
    window.addEventListener('focus', onFocus, { once: true })
    try {
      inputEl.click()
    } catch (err) {
      settled = true
      inputEl.removeEventListener('change', onChange)
      window.removeEventListener('focus', onFocus)
      reject(err)
    }
  })
  var limited = files.slice(0, maxCount)
  var images = []
  for (var i = 0; i < limited.length; i++) {
    var file = limited[i]
    var dataUrl = await new Promise(function (resolve, reject) {
      var reader = new FileReader()
      reader.onload = function () {
        if (typeof reader.result === 'string') resolve(reader.result)
        else reject(new Error('读取图片失败'))
      }
      reader.onerror = function () {
        reject(new Error('读取图片失败'))
      }
      reader.readAsDataURL(file)
    })
    images.push({
      dataUrl: dataUrl,
      mime: file.type || 'image/jpeg',
      name: file.name,
    })
  }
  return images
}

async function pickImages(source, maxCount) {
  toast('打开' + (source === 'camera' ? '相机' : '相册') + '…', 'busy')
  var images
  if (hasSepzokMedia()) {
    var result = await sepzok.media.pick({
      source: source,
      maxCount: maxCount,
      purpose: 'display',
    })
    images = (result && result.images) || []
  } else {
    images = await pickFallback(source, maxCount)
  }
  if (!images.length) {
    toast('没有选择图片', '')
    return
  }
  showImages(images, source)
  log.unshift({
    title: source === 'camera' ? '拍照' : maxCount > 1 ? '多选相册' : '相册',
    detail: images.length + ' 张 · ' + formatBytes(estimateDataUrlBytes(images[0].dataUrl)),
  })
  log = log.slice(0, 12)
  saveJSON(KEYS.log, log.map(function (item) {
    return { title: item.title, detail: item.detail }
  }))
  renderLog(log)
  toast('已选 ' + images.length + ' 张', 'ok')
}

var log = loadJSON(KEYS.log, [])
if (!Array.isArray(log)) log = []
renderLog(log)

var pill = byId('cap-pill')
if (!hasSepzokMedia()) {
  showBanner('当前环境无 sepzok.media。桌面预览会打开系统文件选择；安装版走相册与拍照插件。')
  pill.textContent = '预览选图'
  pill.classList.add('is-err')
} else {
  pill.textContent = '插件就绪'
  pill.classList.add('is-ok')
  if (sepzok.media.getCapabilities) {
    sepzok.media.getCapabilities().then(function (caps) {
      if (!caps) return
      pill.textContent = caps.camera && caps.album ? '相机+相册' : '选图就绪'
    }).catch(function () {})
  }
}

byId('btn-add').addEventListener('click', function () {
  setSheet(true)
})
byId('btn-album').addEventListener('click', function () {
  pickImages('album', 1).catch(function (err) {
    toast(err.message || String(err), 'error')
  })
})
byId('btn-multi').addEventListener('click', function () {
  pickImages('album', 9).catch(function (err) {
    toast(err.message || String(err), 'error')
  })
})
byId('btn-sheet-camera').addEventListener('click', function () {
  setSheet(false)
  pickImages('camera', 1).catch(function (err) {
    toast(err.message || String(err), 'error')
  })
})
byId('btn-sheet-album').addEventListener('click', function () {
  setSheet(false)
  pickImages('album', 1).catch(function (err) {
    toast(err.message || String(err), 'error')
  })
})
byId('btn-sheet-cancel').addEventListener('click', function () {
  setSheet(false)
})
byId('pick-sheet').addEventListener('click', function (e) {
  if (e.target === byId('pick-sheet')) setSheet(false)
})
`,"styles.css":`/* Hallmark · pre-emit critique: P5 H5 E5 S5 R5 V5
 * macrostructure: Contact sheet · theme: Film Paper · accent: amber-brown
 */
:root {
  --color-bg: oklch(97% 0.02 85);
  --color-bg-2: oklch(93% 0.03 80);
  --color-ink: oklch(26% 0.04 60);
  --color-muted: oklch(46% 0.03 65);
  --color-line: oklch(85% 0.03 80);
  --color-accent: oklch(48% 0.12 55);
  --color-accent-ink: oklch(99% 0.01 90);
  --color-accent-soft: oklch(94% 0.05 75);
  --color-surface: oklch(99.4% 0.008 90);
  --color-input: oklch(98% 0.012 85);
  --color-chip: oklch(95% 0.03 80);
  --color-result: oklch(96% 0.015 80);
  --color-warn: oklch(48% 0.1 70);
  --color-warn-soft: oklch(95% 0.04 85);
  --color-danger: oklch(48% 0.14 25);
  --color-danger-soft: oklch(95% 0.03 25);
  --color-ok: oklch(42% 0.09 160);
  --color-ok-soft: oklch(95% 0.03 160);
  --color-shadow: oklch(26% 0.04 60 / 0.1);
  --space-md: 16px;
  --space-lg: 24px;
  --radius-sm: 10px;
  --radius-md: 14px;
  --radius-lg: 22px;
  --radius-pill: 999px;
  --touch: 44px;
  --vvh: 100dvh;
  --vv-offset-top: 0px;
  --ease: cubic-bezier(0.22, 1, 0.36, 1);
  --dur-fast: 150ms;
  --dur-mid: 280ms;
  --font-display: "Avenir Next", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif;
  --font-body: "Avenir Next", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif;
  --font-mono: "SF Mono", "Menlo", "Consolas", "PingFang SC", monospace;
}
*,*::before,*::after { box-sizing: border-box; }
html, body {
  margin: 0;
  min-height: 100%;
  overflow-x: clip;
  color: var(--color-ink);
  font-family: var(--font-body);
  font-size: 16px;
  line-height: 1.5;
  background:
    radial-gradient(720px 340px at 8% 0%, var(--color-accent-soft), transparent 55%),
    linear-gradient(170deg, var(--color-bg), var(--color-bg-2));
  -webkit-tap-highlight-color: transparent;
}
button, input, textarea {
  font: inherit;
  color: inherit;
  appearance: none;
  -webkit-appearance: none;
}
button { border: 0; background: none; cursor: pointer; padding: 0; }
input:focus-visible, button:focus-visible {
  outline: 2px solid var(--color-accent);
  outline-offset: 2px;
}
.app {
  min-height: var(--vvh);
  max-width: 440px;
  margin: 0 auto;
  padding: calc(var(--space-md) + var(--safe-t, env(safe-area-inset-top, 0px))) var(--space-md) calc(var(--space-lg) + env(safe-area-inset-bottom, 0px));
  display: flex;
  flex-direction: column;
  gap: var(--space-md);
}
.mast { display: grid; grid-template-columns: 1fr auto; gap: 12px; align-items: start; }
.brand {
  margin: 0;
  font-family: var(--font-display);
  font-weight: 750;
  font-size: clamp(1.55rem, 5vw, 2rem);
  letter-spacing: -0.03em;
  line-height: 1.15;
  font-style: normal;
  overflow-wrap: anywhere;
  min-width: 0;
}
.tagline { margin: 4px 0 0; color: var(--color-muted); font-size: 0.9rem; }
.pill {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 32px;
  padding: 0 12px;
  border-radius: var(--radius-pill);
  border: 1px solid var(--color-line);
  background: var(--color-surface);
  font-size: 0.78rem;
  font-weight: 650;
  color: var(--color-muted);
  white-space: nowrap;
  align-self: start;
}
.pill.is-ok { color: var(--color-ok); border-color: color-mix(in oklab, var(--color-ok) 35%, var(--color-line)); background: var(--color-ok-soft); }
.pill.is-err { color: var(--color-danger); border-color: color-mix(in oklab, var(--color-danger) 35%, var(--color-line)); background: var(--color-danger-soft); }
.banner {
  padding: 12px 14px;
  border-radius: var(--radius-md);
  border: 1px solid color-mix(in oklab, var(--color-warn) 40%, var(--color-line));
  background: var(--color-warn-soft);
  color: var(--color-warn);
  font-size: 0.9rem;
}
.banner[hidden], .toast[hidden], .empty[hidden], .log[hidden], .sheet-overlay[hidden] { display: none !important; }
.toast {
  position: sticky;
  top: calc(8px + var(--safe-t, env(safe-area-inset-top, 0px)));
  z-index: 40;
  padding: 12px 14px;
  border-radius: var(--radius-md);
  background: var(--color-ink);
  color: var(--color-accent-ink);
  font-size: 0.9rem;
  box-shadow: 0 10px 28px var(--color-shadow);
}
.toast.is-ok { background: var(--color-ok); }
.toast.is-err { background: var(--color-danger); }
.toast.is-busy { background: var(--color-accent); }
.stage {
  background: var(--color-surface);
  border: 1px solid var(--color-line);
  border-radius: var(--radius-lg);
  box-shadow: 0 14px 36px var(--color-shadow);
  padding: var(--space-lg) var(--space-md);
}
.stage-kicker {
  margin: 0 0 8px;
  font-size: 0.78rem;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--color-accent);
}
.stage-title {
  margin: 0;
  font-family: var(--font-display);
  font-weight: 750;
  font-size: clamp(1.25rem, 4vw, 1.55rem);
  letter-spacing: -0.02em;
  font-style: normal;
}
.stage-lead { margin: 8px 0 16px; color: var(--color-muted); font-size: 0.9rem; }
.well {
  margin: 0 0 12px;
  min-height: 220px;
  border-radius: var(--radius-md);
  border: 1px dashed var(--color-line);
  background:
    repeating-linear-gradient(
      90deg,
      transparent,
      transparent 11px,
      color-mix(in oklab, var(--color-line) 55%, transparent) 11px,
      color-mix(in oklab, var(--color-line) 55%, transparent) 12px
    ),
    var(--color-input);
  display: grid;
  place-items: center;
  overflow: hidden;
}
.well img {
  display: block;
  width: 100%;
  max-height: 280px;
  object-fit: contain;
  background: var(--color-surface);
}
.well img[hidden], .well-empty[hidden] { display: none !important; }
.well-empty { margin: 0; color: var(--color-muted); font-size: 0.92rem; }
.meta {
  margin: 0 0 14px;
  font-family: var(--font-mono);
  font-size: 0.78rem;
  color: var(--color-muted);
}
.btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: var(--touch);
  padding: 0 18px;
  border-radius: var(--radius-md);
  font-weight: 700;
}
.btn:active { transform: translateY(1px); }
.btn:disabled { opacity: 0.45; cursor: not-allowed; }
.btn-primary { background: var(--color-accent); color: var(--color-accent-ink); }
.btn-ghost { background: transparent; border: 1px solid var(--color-line); }
.btn-quiet { background: transparent; color: var(--color-muted); min-height: 40px; font-weight: 600; }
.btn-block { width: 100%; }
.btn-row { display: flex; flex-wrap: wrap; gap: 8px; }
.btn-row .btn { flex: 1 1 120px; }
.empty { margin: 0; padding: 20px 12px; text-align: center; color: var(--color-muted); font-size: 0.92rem; }
.log { list-style: none; margin: 12px 0 0; padding: 0; display: flex; flex-direction: column; gap: 8px; }
.log-item {
  display: grid;
  gap: 2px;
  padding: 12px 14px;
  border-radius: var(--radius-md);
  border: 1px solid var(--color-line);
  background: var(--color-input);
}
.log-item strong { font-size: 0.95rem; }
.log-item span { font-size: 0.82rem; color: var(--color-muted); }
.colophon { margin: 0; text-align: center; color: var(--color-muted); font-size: 0.78rem; }
.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
  border: 0;
}
/* safe-area-exempt: .sheet-overlay 全屏层内容贴底或居中，不是贴顶栏 */
.sheet-overlay {
  position: fixed;
  inset: 0;
  z-index: 60;
  display: flex;
  align-items: flex-end;
  justify-content: center;
  padding: 12px 12px calc(12px + env(safe-area-inset-bottom, 0px));
  background: oklch(26% 0.04 60 / 0.4);
}
.sheet {
  width: min(100%, 440px);
  background: var(--color-surface);
  border: 1px solid var(--color-line);
  border-radius: var(--radius-lg);
  box-shadow: 0 18px 40px var(--color-shadow);
  padding: var(--space-md);
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.sheet-title {
  margin: 0;
  font-family: var(--font-display);
  font-weight: 750;
  font-style: normal;
}
.sheet-lead { margin: 0 0 4px; color: var(--color-muted); font-size: 0.9rem; }
@media (prefers-reduced-motion: reduce) {
  *,*::before,*::after { animation-duration: 0.01ms !important; transition-duration: 0.01ms !important; }
}
`},requestedCapabilities:[{connectionId:`sepzok-media`,capabilities:[`media_pick`],description:`拍照、相册选图或实时扫码`}]},"demo-mine-host-chat":{entry:`index.html`,files:{"index.html":`<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover, interactive-widget=resizes-content" />
  <meta name="color-scheme" content="light" />
  <title>问我的设备</title>
  <link rel="stylesheet" href="./styles.css" />
</head>
<body>
  <div class="app" id="app">
    <header class="mast">
      <div class="mast-text">
        <p class="brand">问我的设备</p>
        <p class="tagline">本机不够时，用你的其它随造作答</p>
      </div>
      <span class="pill" id="conn-pill" aria-live="polite">检测中</span>
    </header>

    <div class="banner" id="api-banner" hidden></div>
    <div class="toast" id="toast" role="status" aria-live="polite" hidden></div>

    <section class="stage chat-stage">
      <p class="stage-kicker">对话</p>
      <div class="messages" id="messages" aria-live="polite" data-testid="mesh-chat-messages"></div>
      <p class="empty" id="empty" hidden>还没有消息。写一句短问题发送。</p>

      <div class="composer">
        <label class="sr-only" for="prompt">问题</label>
        <textarea id="prompt" rows="2" maxlength="800" placeholder="写一个短问题…" autocomplete="off" data-testid="mesh-chat-prompt"></textarea>
        <div class="btn-row">
          <button type="button" class="btn btn-primary" id="btn-send" data-testid="mesh-chat-send">发送</button>
          <button type="button" class="btn btn-ghost" id="btn-clear">清空对话</button>
        </div>
      </div>
    </section>

    <footer class="colophon">回答出现在上方 · 多台设备时点选设备名</footer>
  </div>
  <script src="./main.js"><\/script>
</body>
</html>
`,"main.js":`/**
 * 问我的设备 — sepzok.reply.chat（本机不够时宿主可走我的其它设备）
 * storage: sepzok-demo-mine-host-chat-
 */
const PREFIX = 'sepzok-demo-mine-host-chat-'
const KEYS = { messages: PREFIX + 'messages', draft: PREFIX + 'draft' }

function byId(id) {
  return document.getElementById(id)
}
function loadJSON(key, fallback) {
  try {
    var raw = localStorage.getItem(key)
    if (raw == null) return fallback
    return JSON.parse(raw)
  } catch (e) {
    return fallback
  }
}
function saveJSON(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
    return true
  } catch (e) {
    toast('本地保存失败', 'error')
    return false
  }
}
var toastTimer = null
function toast(msg, kind) {
  var el = byId('toast')
  if (!el) return
  el.hidden = !msg
  el.textContent = msg || ''
  el.classList.remove('is-ok', 'is-err', 'is-busy')
  if (kind === 'ok') el.classList.add('is-ok')
  else if (kind === 'error') el.classList.add('is-err')
  else if (kind === 'busy') el.classList.add('is-busy')
  if (toastTimer) clearTimeout(toastTimer)
  if (msg) toastTimer = setTimeout(function () { el.hidden = true }, 2800)
}
function showBanner(msg) {
  var el = byId('api-banner')
  if (!el) return
  el.hidden = !msg
  el.textContent = msg || ''
}
function hasChat() {
  return typeof sepzok !== 'undefined' && sepzok.reply && typeof sepzok.reply.chat === 'function'
}
function renderMessages(list) {
  var box = byId('messages')
  var empty = byId('empty')
  box.textContent = ''
  if (!list.length) {
    empty.hidden = false
    return
  }
  empty.hidden = true
  list.forEach(function (m) {
    var el = document.createElement('div')
    el.className = 'bubble ' + (m.role === 'user' ? 'user' : 'assistant')
    var body = document.createElement('div')
    body.className = 'bubble-body'
    body.textContent = m.content
    el.appendChild(body)
    if (m.role === 'assistant') {
      el.setAttribute('data-testid', 'mesh-chat-answer')
      if (m.deviceName) {
        var meta = document.createElement('div')
        meta.className = 'bubble-meta'
        meta.setAttribute('data-testid', 'mesh-chat-device')
        meta.textContent = '来自「' + m.deviceName + '」'
        el.appendChild(meta)
      }
    }
    box.appendChild(el)
  })
  box.scrollTop = box.scrollHeight
}

var messages = loadJSON(KEYS.messages, [])
if (!Array.isArray(messages)) messages = []
renderMessages(messages)
byId('prompt').value = loadJSON(KEYS.draft, '') || ''

var pill = byId('conn-pill')
if (!hasChat()) {
  showBanner('请授权本机短答对话。连上你的设备后，本机不够也可由其它设备作答。')
  pill.textContent = '未就绪'
  pill.classList.add('is-err')
} else {
  showBanner('')
  pill.textContent = '已就绪'
  pill.classList.add('is-ok')
}

byId('prompt').addEventListener('input', function () {
  saveJSON(KEYS.draft, byId('prompt').value)
})
byId('btn-clear').onclick = function () {
  messages = []
  saveJSON(KEYS.messages, messages)
  renderMessages(messages)
  toast('已清空', 'ok')
}
byId('btn-send').onclick = async function () {
  var prompt = byId('prompt').value.trim()
  if (!prompt) {
    toast('请先输入问题', 'error')
    return
  }
  if (!hasChat()) {
    toast('对话能力未就绪', 'error')
    return
  }
  messages.push({ role: 'user', content: prompt })
  saveJSON(KEYS.messages, messages)
  byId('prompt').value = ''
  saveJSON(KEYS.draft, '')
  renderMessages(messages)
  var pending = document.createElement('div')
  pending.className = 'bubble assistant is-pending'
  pending.textContent = '正在回答…'
  byId('messages').appendChild(pending)
  byId('empty').hidden = true
  byId('btn-send').disabled = true
  toast('请求中…', 'busy')
  try {
    var result = await sepzok.reply.chat({ messages: [{ role: 'user', content: prompt }] })
    var data = (result && result.result && result.result.data) || (result && result.data) || result
    var text =
      data &&
      data.choices &&
      data.choices[0] &&
      data.choices[0].message &&
      data.choices[0].message.content
    if (typeof text !== 'string' || !text.trim()) {
      text = typeof data?.text === 'string' ? data.text : ''
    }
    var deviceName =
      (data && typeof data.deviceName === 'string' && data.deviceName) ||
      (result && typeof result.deviceName === 'string' && result.deviceName) ||
      ''
    pending.remove()
    if (typeof text === 'string' && text.trim()) {
      messages.push({
        role: 'assistant',
        content: text.trim(),
        deviceName: deviceName || undefined,
      })
      saveJSON(KEYS.messages, messages)
      renderMessages(messages)
      toast(deviceName ? '已收到答复（' + deviceName + '）' : '已收到答复', 'ok')
    } else {
      messages.push({ role: 'assistant', content: '没有收到可用回答。可再试一次，或连上你的设备。' })
      saveJSON(KEYS.messages, messages)
      renderMessages(messages)
      toast('返回为空', 'error')
    }
  } catch (e) {
    pending.remove()
    var err = e instanceof Error ? e.message : String(e)
    messages.push({ role: 'assistant', content: '出错：' + err })
    saveJSON(KEYS.messages, messages)
    renderMessages(messages)
    toast(err, 'error')
  } finally {
    byId('btn-send').disabled = false
  }
}
`,"styles.css":`:root {
  --color-bg: oklch(96% 0.02 240);
  --color-bg-2: oklch(92% 0.03 235);
  --color-ink: oklch(24% 0.04 240);
  --color-muted: oklch(46% 0.02 240);
  --color-line: oklch(84% 0.02 240);
  --color-accent: oklch(42% 0.1 245);
  --color-accent-ink: oklch(99% 0.01 240);
  --color-accent-soft: oklch(93% 0.04 240);
  --color-surface: oklch(99% 0.01 240);
  --color-input: oklch(98% 0.01 240);
  --color-user: oklch(42% 0.1 245);
  --color-assistant: oklch(96% 0.015 240);
  --color-warn: oklch(48% 0.1 70);
  --color-warn-soft: oklch(95% 0.04 85);
  --color-danger: oklch(48% 0.14 25);
  --color-danger-soft: oklch(95% 0.03 25);
  --color-ok: oklch(42% 0.1 160);
  --color-ok-soft: oklch(95% 0.03 160);
  --color-shadow: oklch(24% 0.04 240 / 0.1);
  --space-md: 16px;
  --space-lg: 24px;
  --radius-md: 14px;
  --radius-lg: 22px;
  --radius-pill: 999px;
  --touch: 44px;
  --vvh: 100dvh;
  --font-body: "Avenir Next", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif;
}

*, *::before, *::after { box-sizing: border-box }
html, body {
  margin: 0;
  min-height: 100%;
  color: var(--color-ink);
  font-family: var(--font-body);
  font-size: 16px;
  line-height: 1.5;
  background:
    radial-gradient(720px 360px at 90% -10%, var(--color-accent-soft), transparent 55%),
    linear-gradient(165deg, var(--color-bg), var(--color-bg-2));
}
button, textarea { font: inherit; color: inherit; appearance: none; -webkit-appearance: none }
button { border: 0; background: none; cursor: pointer; padding: 0 }
textarea {
  width: 100%;
  border: 1px solid var(--color-line);
  border-radius: 10px;
  padding: 10px 14px;
  background: var(--color-input);
  min-height: var(--touch);
  resize: vertical;
}
.app {
  min-height: var(--vvh);
  max-width: 440px;
  margin: 0 auto;
  padding: calc(var(--space-md) + var(--safe-t, env(safe-area-inset-top, 0px))) var(--space-md) calc(var(--space-lg) + env(safe-area-inset-bottom, 0px));
  display: flex;
  flex-direction: column;
  gap: var(--space-md);
}
.mast { display: grid; grid-template-columns: 1fr auto; gap: 12px; align-items: start }
.brand { margin: 0; font-weight: 750; font-size: clamp(1.55rem, 5vw, 2rem); letter-spacing: -0.03em }
.tagline { margin: 4px 0 0; color: var(--color-muted); font-size: 0.9rem }
.pill {
  display: inline-flex; align-items: center; justify-content: center;
  min-height: 32px; padding: 0 12px; border-radius: var(--radius-pill);
  border: 1px solid var(--color-line); background: var(--color-surface);
  font-size: 0.78rem; font-weight: 650; color: var(--color-muted);
}
.pill.is-ok { color: var(--color-ok); background: var(--color-ok-soft) }
.pill.is-err { color: var(--color-danger); background: var(--color-danger-soft) }
.banner {
  padding: 12px 14px; border-radius: var(--radius-md);
  border: 1px solid color-mix(in oklab, var(--color-warn) 40%, var(--color-line));
  background: var(--color-warn-soft); color: var(--color-warn); font-size: 0.9rem;
}
.banner[hidden], .toast[hidden], .empty[hidden] { display: none !important }
.toast {
  position: sticky; top: calc(8px + var(--safe-t, env(safe-area-inset-top, 0px))); z-index: 40;
  padding: 12px 14px; border-radius: var(--radius-md);
  background: var(--color-ink); color: var(--color-accent-ink); font-size: 0.9rem;
}
.toast.is-ok { background: var(--color-ok) }
.toast.is-err { background: var(--color-danger) }
.toast.is-busy { background: var(--color-accent) }
.stage {
  background: var(--color-surface);
  border: 1px solid var(--color-line);
  border-radius: var(--radius-lg);
  box-shadow: 0 14px 36px var(--color-shadow);
  padding: var(--space-lg) var(--space-md);
  flex: 1; min-height: 0; display: flex; flex-direction: column; gap: 12px;
}
.stage-kicker {
  margin: 0; font-size: 0.78rem; font-weight: 700;
  letter-spacing: 0.08em; text-transform: uppercase; color: var(--color-accent);
}
.messages {
  display: flex; flex-direction: column; gap: 10px;
  min-height: 220px; max-height: min(48vh, 420px); overflow-y: auto;
}
.bubble {
  max-width: 92%; padding: 12px 14px; border-radius: 16px;
  font-size: 0.95rem; white-space: pre-wrap; word-break: break-word;
}
.bubble.user {
  align-self: flex-end; background: var(--color-user); color: var(--color-accent-ink);
  border-bottom-right-radius: 6px;
}
.bubble.assistant {
  align-self: flex-start; background: var(--color-assistant);
  border: 1px solid var(--color-line); border-bottom-left-radius: 6px;
}
.bubble.is-pending { opacity: 0.7 }
.empty { margin: 0; padding: 20px 12px; text-align: center; color: var(--color-muted); font-size: 0.92rem }
.composer { display: flex; flex-direction: column; gap: 10px }
.btn-row { display: flex; flex-wrap: wrap; gap: 8px }
.btn {
  display: inline-flex; align-items: center; justify-content: center;
  min-height: var(--touch); min-width: 7.5rem; padding: 0 18px;
  border-radius: var(--radius-md); font-weight: 700; flex: 1 1 120px;
}
.btn:disabled { opacity: 0.45; cursor: not-allowed }
.btn-primary { background: var(--color-accent); color: var(--color-accent-ink) }
.btn-ghost { background: transparent; border: 1px solid var(--color-line) }
.colophon { margin: 0; text-align: center; color: var(--color-muted); font-size: 0.78rem }
.sr-only {
  position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px;
  overflow: hidden; clip: rect(0, 0, 0, 0); border: 0;
}
`},requestedCapabilities:[{connectionId:`sepzok-reply`,capabilities:[`chat_completions`],description:`本机短答 chat`}]},"demo-mine-host-dictation":{entry:`index.html`,files:{"index.html":`<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover, interactive-widget=resizes-content" />
  <meta name="color-scheme" content="light" />
  <title>跨设备听写</title>
  <link rel="stylesheet" href="./styles.css" />
  <link rel="stylesheet" href="./voice-listening.css" />
</head>
<body>
  <div class="app" id="app">
    <header class="mast">
      <div>
        <p class="brand">跨设备听写</p>
        <p class="tagline">按住说话；本机不够时用你的其它设备识别</p>
      </div>
      <span class="pill" id="cap-pill">检测中</span>
    </header>
    <div class="banner" id="api-banner" hidden></div>
    <div class="toast" id="toast" role="status" aria-live="polite" hidden></div>
    <section class="stage">
      <p class="stage-kicker">听写</p>
      <h1 class="stage-title" id="stage-title">按住说话</h1>
      <p class="stage-lead">松开后识别成文字，结果写在下方。多台设备时点选设备名。</p>
      <button type="button" class="hold-btn" id="hold-btn" data-testid="mesh-dictation-hold">按住说话</button>
      <div class="voice-listening-strip" id="listening-strip" hidden>
        <span class="voice-listening-dot" aria-hidden="true"></span>
        <span id="listening-label">正在听…</span>
      </div>
      <label class="field-label" for="transcript">识别结果</label>
      <p class="field-hint" id="device-label" hidden data-testid="mesh-dictation-device"></p>
      <textarea id="transcript" rows="4" placeholder="识别结果会出现在这里" data-testid="mesh-dictation-result"></textarea>
    </section>
    <footer class="colophon">结果留在本页 · 勿在轻应用里自采麦克风</footer>
  </div>
  <script src="./main.js"><\/script>
</body>
</html>
`,"main.js":`/**
 * 跨设备听写 — sepzok.speech.record + recognize
 * 本机不够时宿主可走我的其它设备识别；结果写回本页。
 * storage: sepzok-demo-mine-host-dictation-
 */
var PREFIX = 'sepzok-demo-mine-host-dictation-'
var KEYS = { transcript: PREFIX + 'transcript' }

function byId(id) {
  return document.getElementById(id)
}
function toast(msg, kind) {
  var el = byId('toast')
  if (!el) return
  el.hidden = !msg
  el.textContent = msg || ''
  el.classList.remove('is-ok', 'is-err', 'is-busy')
  if (kind === 'ok') el.classList.add('is-ok')
  else if (kind === 'error') el.classList.add('is-err')
  else if (kind === 'busy') el.classList.add('is-busy')
}
function showBanner(msg) {
  var el = byId('api-banner')
  if (!el) return
  el.hidden = !msg
  el.textContent = msg || ''
}
function hasSpeech() {
  return (
    typeof sepzok !== 'undefined' &&
    sepzok.speech &&
    typeof sepzok.speech.record === 'function' &&
    typeof sepzok.speech.recognize === 'function'
  )
}

var pill = byId('cap-pill')
var holdBtn = byId('hold-btn')
var strip = byId('listening-strip')
var transcript = byId('transcript')
transcript.value = localStorage.getItem(KEYS.transcript) || ''

if (!hasSpeech()) {
  showBanner('请授权语音识别。连上你的设备后，本机不够也可由其它设备识别。')
  pill.textContent = '未就绪'
  pill.classList.add('is-err')
  holdBtn.disabled = true
} else {
  showBanner('')
  pill.textContent = '已就绪'
  pill.classList.add('is-ok')
}

var recording = null
var active = false

async function startHold() {
  if (active || !hasSpeech()) return
  active = true
  holdBtn.classList.add('is-active')
  holdBtn.textContent = '松开结束'
  strip.hidden = false
  toast('正在听…', 'busy')
  try {
    recording = await sepzok.speech.record()
  } catch (e) {
    active = false
    holdBtn.classList.remove('is-active')
    holdBtn.textContent = '按住说话'
    strip.hidden = true
    toast(e instanceof Error ? e.message : String(e), 'error')
  }
}

async function stopHold() {
  if (!active) return
  active = false
  holdBtn.classList.remove('is-active')
  holdBtn.textContent = '按住说话'
  strip.hidden = true
  var rec = recording
  recording = null
  if (!rec || typeof rec.stop !== 'function') return
  toast('识别中…', 'busy')
  try {
    var wav = await rec.stop()
    var audioBase64 = wav && (wav.audioBase64 || wav.base64)
    if (!audioBase64) throw new Error('没有采到声音')
    var out = await sepzok.speech.recognize({
      audioBase64: audioBase64,
      format: (wav && wav.format) || 'wav',
      sampleRate: (wav && wav.sampleRate) || 16000,
    })
    var text = (out && (out.text || (out.data && out.data.text))) || ''
    if (typeof text !== 'string') text = ''
    text = text.trim()
    if (!text) {
      toast('没有识别到文字', 'error')
      return
    }
    var deviceName =
      (out && typeof out.deviceName === 'string' && out.deviceName) ||
      (out && out.data && typeof out.data.deviceName === 'string' && out.data.deviceName) ||
      ''
    var prev = transcript.value.trim()
    transcript.value = prev ? prev + '\\n' + text : text
    localStorage.setItem(KEYS.transcript, transcript.value)
    var deviceEl = byId('device-label')
    if (deviceEl) {
      deviceEl.hidden = !deviceName
      deviceEl.textContent = deviceName ? '识别来自「' + deviceName + '」' : ''
      deviceEl.setAttribute('data-testid', 'mesh-dictation-device')
    }
    toast(deviceName ? '已写入结果（' + deviceName + '）' : '已写入结果', 'ok')
  } catch (e) {
    toast(e instanceof Error ? e.message : String(e), 'error')
  }
}

holdBtn.addEventListener('pointerdown', function (ev) {
  ev.preventDefault()
  void startHold()
})
holdBtn.addEventListener('pointerup', function (ev) {
  ev.preventDefault()
  void stopHold()
})
holdBtn.addEventListener('pointercancel', function () {
  void stopHold()
})
transcript.addEventListener('input', function () {
  localStorage.setItem(KEYS.transcript, transcript.value)
})
`,"styles.css":`:root {
  --color-bg: oklch(96% 0.02 200);
  --color-bg-2: oklch(92% 0.03 195);
  --color-ink: oklch(24% 0.04 200);
  --color-muted: oklch(46% 0.02 200);
  --color-line: oklch(84% 0.02 200);
  --color-accent: oklch(42% 0.1 200);
  --color-accent-ink: oklch(99% 0.01 200);
  --color-accent-soft: oklch(93% 0.04 200);
  --color-surface: oklch(99% 0.01 200);
  --color-input: oklch(98% 0.01 200);
  --color-warn: oklch(48% 0.1 70);
  --color-warn-soft: oklch(95% 0.04 85);
  --color-danger: oklch(48% 0.14 25);
  --color-danger-soft: oklch(95% 0.03 25);
  --color-ok: oklch(42% 0.1 160);
  --color-ok-soft: oklch(95% 0.03 160);
  --color-shadow: oklch(24% 0.04 200 / 0.1);
  --voice-listen-accent: var(--color-danger);
  --space-md: 16px;
  --space-lg: 24px;
  --radius-md: 14px;
  --radius-lg: 22px;
  --radius-pill: 999px;
  --touch: 44px;
  --vvh: 100dvh;
  --font-body: "Avenir Next", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif;
}

*, *::before, *::after { box-sizing: border-box }
html, body {
  margin: 0; min-height: 100%; color: var(--color-ink); font-family: var(--font-body);
  font-size: 16px; line-height: 1.5;
  background:
    radial-gradient(720px 360px at 10% -10%, var(--color-accent-soft), transparent 55%),
    linear-gradient(165deg, var(--color-bg), var(--color-bg-2));
}
button, textarea { font: inherit; color: inherit; appearance: none; -webkit-appearance: none }
button { border: 0; background: none; cursor: pointer; padding: 0 }
textarea {
  width: 100%; border: 1px solid var(--color-line); border-radius: 10px;
  padding: 10px 14px; background: var(--color-input); min-height: 96px; resize: vertical;
}
.app {
  min-height: var(--vvh); max-width: 440px; margin: 0 auto;
  padding: calc(var(--space-md) + var(--safe-t, env(safe-area-inset-top, 0px))) var(--space-md) calc(var(--space-lg) + env(safe-area-inset-bottom, 0px));
  display: flex; flex-direction: column; gap: var(--space-md);
}
.mast { display: grid; grid-template-columns: 1fr auto; gap: 12px }
.brand { margin: 0; font-weight: 750; font-size: clamp(1.55rem, 5vw, 2rem); letter-spacing: -0.03em }
.tagline { margin: 4px 0 0; color: var(--color-muted); font-size: 0.9rem }
.pill {
  display: inline-flex; align-items: center; min-height: 32px; padding: 0 12px;
  border-radius: var(--radius-pill); border: 1px solid var(--color-line);
  background: var(--color-surface); font-size: 0.78rem; font-weight: 650; color: var(--color-muted);
  align-self: start;
}
.pill.is-ok { color: var(--color-ok); background: var(--color-ok-soft) }
.pill.is-err { color: var(--color-danger); background: var(--color-danger-soft) }
.banner {
  padding: 12px 14px; border-radius: var(--radius-md);
  border: 1px solid color-mix(in oklab, var(--color-warn) 40%, var(--color-line));
  background: var(--color-warn-soft); color: var(--color-warn); font-size: 0.9rem;
}
.banner[hidden], .toast[hidden] { display: none !important }
.toast {
  position: sticky; top: calc(8px + var(--safe-t, env(safe-area-inset-top, 0px))); z-index: 40;
  padding: 12px 14px; border-radius: var(--radius-md);
  background: var(--color-ink); color: var(--color-accent-ink); font-size: 0.9rem;
}
.toast.is-ok { background: var(--color-ok) }
.toast.is-err { background: var(--color-danger) }
.toast.is-busy { background: var(--color-accent) }
.stage {
  background: var(--color-surface); border: 1px solid var(--color-line);
  border-radius: var(--radius-lg); box-shadow: 0 14px 36px var(--color-shadow);
  padding: var(--space-lg) var(--space-md); display: flex; flex-direction: column; gap: 12px;
}
.stage-kicker {
  margin: 0; font-size: 0.78rem; font-weight: 700; letter-spacing: 0.08em;
  text-transform: uppercase; color: var(--color-accent);
}
.stage-title { margin: 0; font-size: 1.35rem; font-weight: 750 }
.stage-lead { margin: 0; color: var(--color-muted); font-size: 0.92rem }
.field-label { margin: 0; font-size: 0.9rem; font-weight: 650 }
.hold-btn {
  min-height: 56px; border-radius: var(--radius-pill); font-weight: 750;
  background: var(--color-accent); color: var(--color-accent-ink);
  touch-action: none; user-select: none;
}
.hold-btn.is-active { background: var(--color-danger) }
.colophon { margin: 0; text-align: center; color: var(--color-muted); font-size: 0.78rem }
`,"voice-listening.css":`/* Shared hold-to-talk pulse + leftover strip styles (status copy lives on the button). */
.voice-listening-strip {
  display: none;
  align-items: center;
  gap: 10px;
  min-height: 44px;
  padding: 10px 14px;
  border-radius: 8px;
  border: 1px solid
    color-mix(
      in srgb,
      var(--voice-listen-accent, var(--color-danger, #c0392b)) 30%,
      var(--voice-listen-border, var(--color-border, var(--color-line, #ccc)))
    );
  background: color-mix(
    in srgb,
    var(--voice-listen-accent, var(--color-danger, #c0392b)) 8%,
    var(--voice-listen-bg, var(--color-bg-panel, var(--color-danger-soft, #fdecea)))
  );
  color: var(--voice-listen-accent, var(--color-danger, #c0392b));
  font-size: 0.9rem;
  font-weight: 650;
}

.voice-listening-strip.is-visible,
.voice-listening-strip:not([hidden]) {
  display: flex;
}

.voice-listening-strip[hidden] {
  display: none !important;
}

/* Spectrum only while actively recording — see .is-listening on the strip. */
.voice-listening-strip:not(.is-listening) .voice-listening-dot,
.voice-listening-strip:not(.is-listening) .voice-listening-bars {
  display: none;
}

.voice-listening-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: currentColor;
  flex-shrink: 0;
  animation: pocket-voice-listen-pulse 900ms ease infinite;
}

.voice-listening-bars {
  display: inline-flex;
  align-items: flex-end;
  gap: 3px;
  height: 18px;
  flex-shrink: 0;
}

.voice-listening-bars span {
  display: block;
  width: 3px;
  border-radius: 2px;
  background: currentColor;
  transform-origin: bottom center;
  animation: pocket-voice-listen-bar 680ms ease-in-out infinite;
}

.voice-listening-bars span:nth-child(1) {
  height: 8px;
  animation-delay: 0ms;
}

.voice-listening-bars span:nth-child(2) {
  height: 14px;
  animation-delay: 120ms;
}

.voice-listening-bars span:nth-child(3) {
  height: 10px;
  animation-delay: 240ms;
}

.voice-listening-bars span:nth-child(4) {
  height: 16px;
  animation-delay: 360ms;
}

.voice-listening-bars span:nth-child(5) {
  height: 9px;
  animation-delay: 480ms;
}

.voice-listening-spinner {
  display: none;
  width: 16px;
  height: 16px;
  border: 2px solid color-mix(in srgb, currentColor 24%, transparent);
  border-top-color: currentColor;
  border-radius: 50%;
  flex-shrink: 0;
  animation: pocket-voice-listen-spin 0.7s linear infinite;
}

.voice-listening-strip.is-recognizing .voice-listening-spinner {
  display: block;
}

.voice-listening-text {
  min-width: 0;
  flex: 1 1 auto;
}

.voice-listening-live {
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  overflow: hidden;
  font-weight: 650;
}

.voice-listening-hint {
  margin: 0;
  font-size: 0.78rem;
  font-weight: 500;
  opacity: 0.85;
}

@keyframes pocket-voice-listen-pulse {
  0%,
  100% {
    opacity: 0.4;
    transform: scale(0.85);
  }

  50% {
    opacity: 1;
    transform: scale(1);
  }
}

@keyframes pocket-voice-listen-bar {
  0%,
  100% {
    transform: scaleY(0.45);
    opacity: 0.55;
  }

  50% {
    transform: scaleY(1);
    opacity: 1;
  }
}

@keyframes pocket-voice-listen-spin {
  to {
    transform: rotate(360deg);
  }
}

.voice-first-hold.has-live,
.vf-hold.has-live,
.speech-test-hold.has-live,
.hold.has-live {
  letter-spacing: 0;
  padding: 8px 12px;
  line-height: 1.35;
  white-space: normal;
  max-height: 4.2em;
  overflow: hidden;
}

@keyframes pocket-voice-hold-pulse {
  0%,
  100% {
    box-shadow: 0 0 0 3px
      color-mix(in srgb, var(--color-danger, #c0392b) 18%, transparent);
  }

  50% {
    box-shadow: 0 0 0 6px color-mix(in srgb, var(--color-danger, #c0392b) 6%, transparent);
  }
}

@media (prefers-reduced-motion: reduce) {
  .voice-listening-dot,
  .voice-listening-bars span,
  .voice-listening-spinner,
  .voice-first-hold.is-recording,
  .voice-first-hold.is-busy,
  .vf-hold.is-recording,
  .vf-hold.is-busy,
  .speech-test-hold.is-on,
  .hold.is-on {
    animation: none !important;
  }
}
`},requestedCapabilities:[{connectionId:`sepzok-speech`,capabilities:[`speech_recognize`],description:`语音识别`}]},"demo-mobile-safe":{entry:`index.html`,files:{"index.html":`<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover, interactive-widget=resizes-content" />
  <meta name="color-scheme" content="light" />
  <title>安全区与键盘</title>
  <link rel="stylesheet" href="./styles.css" />
</head>
<body>
  <div class="app" id="app">
    <header class="mast">
      <div>
        <p class="brand">安全区</p>
        <p class="tagline">刘海、Home 指示与软键盘</p>
      </div>
      <span class="pill" id="cap-pill">布局实验室</span>
    </header>
    <div class="banner" id="api-banner" hidden></div>
    <div class="toast" id="toast" role="status" aria-live="polite" hidden></div>
    <section class="stage" style="padding:0;overflow:hidden">
      <div class="safe-demo">
        <div class="safe-band" id="safe-top">safe-area-inset-top</div>
        <div class="safe-body">
          <p class="stage-lead" style="margin-top:0">顶栏垫 safe-area；聚焦输入时 visualViewport 协助滚动，避免被软键盘挡住。</p>
          <div class="metrics" id="metrics">测量中…</div>
          <label class="field-label" for="msg">试着弹出键盘</label>
          <textarea id="msg" rows="4" placeholder="输入时观察是否被软键盘挡住"></textarea>
          <div style="height:22vh" aria-hidden="true"></div>
        </div>
        <div class="safe-band bottom">safe-area-inset-bottom · composer</div>
      </div>
    </section>
    <div class="composer-fixed">
      <div class="btn-row">
        <button type="button" class="btn btn-primary" id="btn-save">保存草稿</button>
        <button type="button" class="btn btn-ghost" id="btn-refresh">刷新测量</button>
      </div>
    </div>
    <ul class="log" id="log"></ul>
    <p class="empty" id="log-empty" hidden>还没有测量记录。</p>
    <footer class="colophon">安全区 · viewport-fit=cover · 数据只在本机</footer>
  </div>
  <script src="./main.js"><\/script>
</body>
</html>
`,"main.js":`/** 安全区与键盘 — commercial */
var PREFIX = 'sepzap-demo-mobile-safe-';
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

function measure(silent) {
  var vv = window.visualViewport;
  var lines = [
    'inner=' + window.innerWidth + '×' + window.innerHeight,
    'vvh=' + (vv ? Math.round(vv.height) : window.innerHeight),
    'vv-offset-top=' + (vv ? Math.round(vv.offsetTop) : 0),
    '--vvh=' + getComputedStyle(document.documentElement).getPropertyValue('--vvh').trim(),
  ];
  byId('metrics').textContent = lines.join(' · ');
  byId('safe-top').textContent = 'safe-area · vv ' + (vv ? Math.round(vv.height) : '—');
  if (!silent) {
    pushLog({ id: uid(), title: '已测量视口', detail: lines[0], at: Date.now(), ok: true });
    toast('已测量视口', 'ok');
  }
}
installKeyboardAssist();
if (!loadJSON(KEYS.seeded, false)) {
  saveJSON(KEYS.draft, '示例：点输入框弹出键盘，观察底栏是否仍可见。');
  saveJSON(KEYS.log, [{ id: 'seed-m1', title: '示例测量', detail: 'seed', at: Date.now() - 1800000, ok: true }]);
  saveJSON(KEYS.seeded, true);
}
byId('msg').value = loadJSON(KEYS.draft, '') || '';
renderLog(loadJSON(KEYS.log, []));
byId('cap-pill').classList.add('is-ok');
measure(true);
toast('安全区示意已就绪', 'ok');
window.addEventListener('resize', function () { measure(true); });
if (window.visualViewport) window.visualViewport.addEventListener('resize', function () { measure(true); });
byId('btn-refresh').onclick = function () { measure(false); };
byId('btn-save').onclick = function () {
  if (saveJSON(KEYS.draft, byId('msg').value)) {
    pushLog({ id: uid(), title: '草稿已保存', detail: byId('msg').value.length + ' 字', at: Date.now(), ok: true });
    toast('草稿已保存', 'ok');
  }
};
`,"styles.css":`/* Hallmark · pre-emit critique: P5 H5 E5 S5 R5 V5
 * macrostructure: Layout lab · theme: Mint Frame · accent: soft-mint
 */
:root {
  --color-bg: oklch(96.5% 0.02 165);
  --color-bg-2: oklch(92% 0.03 170);
  --color-ink: oklch(24% 0.03 170);
  --color-muted: oklch(46% 0.025 170);
  --color-line: oklch(85% 0.025 165);
  --color-accent: oklch(45% 0.09 170);
  --color-accent-ink: oklch(99% 0.01 160);
  --color-accent-soft: oklch(93% 0.04 170);
  --color-surface: oklch(99% 0.008 160);
  --color-input: oklch(98% 0.012 165);
  --color-chip: oklch(94% 0.025 165);
  --color-result: oklch(96% 0.015 165);
  --color-warn: oklch(48% 0.1 70);
  --color-warn-soft: oklch(95% 0.04 85);
  --color-danger: oklch(48% 0.14 25);
  --color-danger-soft: oklch(95% 0.03 25);
  --color-ok: oklch(42% 0.09 160);
  --color-ok-soft: oklch(95% 0.03 160);
  --color-shadow: oklch(24% 0.03 170 / 0.1);
  --space-md: 16px; --space-lg: 24px;
  --radius-sm: 10px; --radius-md: 14px; --radius-lg: 22px; --radius-pill: 999px;
  --touch: 44px; --vvh: 100dvh; --vv-offset-top: 0px;
  --ease: cubic-bezier(0.22, 1, 0.36, 1); --dur-fast: 150ms; --dur-mid: 280ms;
  --font-display: "Avenir Next", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif;
  --font-body: "Avenir Next", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif;
  --font-mono: "SF Mono", "Menlo", "Consolas", "PingFang SC", monospace;
}
*,*::before,*::after{box-sizing:border-box}
html,body{margin:0;min-height:100%;overflow-x:clip;color:var(--color-ink);font-family:var(--font-body);font-size:16px;line-height:1.5;-webkit-tap-highlight-color:transparent;
background:radial-gradient(800px 380px at 100% 0%,var(--color-accent-soft),transparent 55%),linear-gradient(165deg,var(--color-bg),var(--color-bg-2))}
button,input,textarea{font:inherit;color:inherit;appearance:none;-webkit-appearance:none}
button{border:0;background:none;cursor:pointer;padding:0}
input,textarea{width:100%;border:1px solid var(--color-line);border-radius:var(--radius-sm);padding:10px 14px;background:var(--color-input);min-height:var(--touch)}
textarea{resize:vertical;line-height:1.45}
input:focus-visible,textarea:focus-visible,button:focus-visible{outline:2px solid var(--color-accent);outline-offset:2px}
.app{min-height:var(--vvh);max-width:440px;margin:0 auto;padding:calc(var(--space-md) + var(--safe-t, env(safe-area-inset-top, 0px))) var(--space-md) calc(var(--space-lg) + env(safe-area-inset-bottom,0px));display:flex;flex-direction:column;gap:var(--space-md)}
.app.is-wide{max-width:720px}
.mast{display:grid;grid-template-columns:1fr auto;gap:12px;align-items:start}
.brand{margin:0;font-family:var(--font-display);font-weight:750;font-size:clamp(1.55rem,5vw,2rem);letter-spacing:-.03em;line-height:1.15;font-style:normal;overflow-wrap:anywhere;min-width:0}
.tagline{margin:4px 0 0;color:var(--color-muted);font-size:.9rem}
.pill{display:inline-flex;align-items:center;justify-content:center;min-height:32px;padding:0 12px;border-radius:var(--radius-pill);border:1px solid var(--color-line);background:var(--color-surface);font-size:.78rem;font-weight:650;color:var(--color-muted);white-space:nowrap;align-self:start}
.pill.is-ok{color:var(--color-ok);border-color:color-mix(in oklab,var(--color-ok) 35%,var(--color-line));background:var(--color-ok-soft)}
.pill.is-err{color:var(--color-danger);border-color:color-mix(in oklab,var(--color-danger) 35%,var(--color-line));background:var(--color-danger-soft)}
.banner{padding:12px 14px;border-radius:var(--radius-md);border:1px solid color-mix(in oklab,var(--color-warn) 40%,var(--color-line));background:var(--color-warn-soft);color:var(--color-warn);font-size:.9rem;animation:fade-up var(--dur-mid) var(--ease)}
.banner[hidden]{display:none!important}
.toast{position:sticky;top:calc(8px + var(--safe-t, env(safe-area-inset-top, 0px)));z-index:40;padding:12px 14px;border-radius:var(--radius-md);background:var(--color-ink);color:var(--color-accent-ink);font-size:.9rem;box-shadow:0 10px 28px var(--color-shadow);transition:opacity var(--dur-mid) var(--ease),transform var(--dur-mid) var(--ease)}
.toast[hidden]{display:none!important}
.toast.is-ok{background:var(--color-ok)}.toast.is-err{background:var(--color-danger)}.toast.is-busy{background:var(--color-accent)}
.stage{background:var(--color-surface);border:1px solid var(--color-line);border-radius:var(--radius-lg);box-shadow:0 1px 0 oklch(28% .03 40 / .03),0 14px 36px var(--color-shadow);padding:var(--space-lg) var(--space-md);animation:fade-up var(--dur-mid) var(--ease)}
.stage-kicker{margin:0 0 8px;font-size:.78rem;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:var(--color-accent)}
.stage-title{margin:0;font-family:var(--font-display);font-weight:750;font-size:clamp(1.25rem,4vw,1.55rem);letter-spacing:-.02em;font-style:normal}
.stage-lead{margin:8px 0 16px;color:var(--color-muted);font-size:.9rem}
.field-label{display:block;margin:0 0 8px;font-size:.9rem;font-weight:650}
.btn{display:inline-flex;align-items:center;justify-content:center;min-height:var(--touch);padding:0 18px;border-radius:var(--radius-md);font-weight:700;transition:transform var(--dur-fast) var(--ease),opacity var(--dur-fast) var(--ease)}
.btn:active{transform:translateY(1px)}.btn:disabled{opacity:.45;cursor:not-allowed}
.btn-primary{background:var(--color-accent);color:var(--color-accent-ink)}
.btn-ghost{background:transparent;border:1px solid var(--color-line);color:var(--color-ink)}
.btn-danger{background:var(--color-danger-soft);color:var(--color-danger);border:1px solid color-mix(in oklab,var(--color-danger) 30%,var(--color-line))}
.btn-quiet{background:transparent;color:var(--color-muted);min-height:40px;font-weight:600}
.btn-block{width:100%}.btn-row{display:flex;flex-wrap:wrap;gap:8px}.btn-row .btn{flex:1 1 120px}
.empty{margin:0;padding:20px 12px;text-align:center;color:var(--color-muted);font-size:.92rem}
.result{margin:0;padding:12px 14px;border-radius:var(--radius-md);border:1px solid var(--color-line);background:var(--color-result);font-family:var(--font-mono);font-size:.8rem;line-height:1.45;white-space:pre-wrap;word-break:break-word;max-height:40vh;overflow:auto}
.log{list-style:none;margin:12px 0 0;padding:0;display:flex;flex-direction:column;gap:8px}
.log-item{display:grid;gap:2px;padding:12px 14px;border-radius:var(--radius-md);border:1px solid var(--color-line);background:var(--color-input);animation:fade-up var(--dur-mid) var(--ease)}
.log-item strong{font-size:.95rem}.log-item span{font-size:.82rem;color:var(--color-muted)}
.pulse-bar{height:4px;border-radius:var(--radius-pill);margin:0 0 16px;background:linear-gradient(90deg,transparent,var(--color-accent),transparent);background-size:200% 100%;animation:pulse-slide 1.8s var(--ease) infinite}
@keyframes pulse-slide{0%{background-position:100% 0;opacity:.55}50%{opacity:1}100%{background-position:-100% 0;opacity:.55}}
@keyframes fade-up{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:translateY(0)}}
@media (prefers-reduced-motion:reduce){*,*::before,*::after{animation-duration:.01ms!important;transition-duration:.01ms!important}}
.colophon{margin:0;text-align:center;color:var(--color-muted);font-size:.78rem}
.swatches{display:flex;flex-wrap:wrap;gap:10px;margin:12px 0}
.swatch{width:44px;height:44px;border-radius:50%;border:2px solid transparent;box-shadow:inset 0 0 0 1px oklch(0% 0 0 / .15)}
.swatch.is-on{border-color:var(--color-ink);transform:scale(1.06)}
.phone-bar{height:28px;border-radius:var(--radius-sm) var(--radius-sm) 0 0;background:var(--preview-bar, var(--color-accent));color:var(--preview-ink, #fff);display:flex;align-items:center;justify-content:center;font-size:.72rem;font-weight:700;letter-spacing:.08em}
.preview-body{padding:14px;border:1px solid var(--color-line);border-top:0;border-radius:0 0 var(--radius-md) var(--radius-md);background:var(--color-input);margin-bottom:12px}
.safe-demo{border:1px solid var(--color-line);border-radius:var(--radius-lg);overflow:hidden;background:var(--color-surface)}
.safe-band{padding:10px 12px;font-size:.78rem;font-weight:700;color:var(--color-accent-ink);background:var(--color-accent);text-align:center}
.safe-band.bottom{background:color-mix(in oklab,var(--color-accent) 75%,var(--color-ink))}
.safe-body{padding:14px}
.metrics{margin:0 0 12px;padding:10px 12px;border-radius:var(--radius-sm);background:var(--color-chip);font-family:var(--font-mono);font-size:.78rem;line-height:1.45}
.composer-fixed{position:sticky;bottom:0;padding-top:8px;background:linear-gradient(180deg,transparent,var(--color-bg-2) 30%)}
.port-jack{width:48px;height:48px;border-radius:50%;border:3px solid var(--color-accent);margin:0 auto 12px;box-shadow:inset 0 0 0 8px var(--color-accent-soft)}
.signal{height:6px;border-radius:999px;margin:0 0 14px;background:repeating-linear-gradient(90deg,var(--color-accent) 0 12px,transparent 12px 18px);animation:pulse-slide 1.6s var(--ease) infinite}
.archive-box{border:1px solid var(--color-line);border-radius:var(--radius-md);padding:16px;margin-bottom:14px;background:linear-gradient(180deg,var(--color-accent-soft),var(--color-surface))}
.archive-box .lid{font-weight:750;margin-bottom:6px}
.stage-panel{min-height:180px;border-radius:var(--radius-lg);border:1px solid var(--color-line);background:linear-gradient(120deg,var(--color-accent-soft),var(--color-surface));display:flex;align-items:flex-end;padding:16px;box-shadow:0 14px 36px var(--color-shadow)}
.hud{font-family:var(--font-mono);font-size:.82rem;white-space:pre-wrap;color:var(--color-ink)}
`}},"demo-orientation":{entry:`index.html`,files:{"index.html":`<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover, interactive-widget=resizes-content" />
  <meta name="color-scheme" content="dark" />
  <title>首选方向</title>
  <link rel="stylesheet" href="./styles.css" />
</head>
<body>
  <div class="app is-wide" id="app">
    <header class="mast">
      <div>
        <p class="brand">横屏舞台</p>
        <p class="tagline">首选方向由宿主强制</p>
      </div>
      <span class="pill" id="cap-pill">landscape</span>
    </header>
    <div class="banner" id="api-banner" hidden></div>
    <div class="toast" id="toast" role="status" aria-live="polite" hidden></div>
    <section class="stage">
      <div class="pulse-bar" aria-hidden="true"></div>
      <p class="stage-kicker">舞台</p>
      <h1 class="stage-title">按横屏舞台布局</h1>
      <p class="stage-lead">本模板声明 preferredOrientation=landscape。宿主强制旋转；勿在 iframe 内调用 screen.orientation.lock。</p>
      <div class="stage-panel" id="stage">
        <div>
          <strong>逻辑舞台</strong>
          <div class="hud" id="out">测量中…</div>
        </div>
      </div>
      <button type="button" class="btn btn-primary btn-block" id="btn-measure">重新测量舞台</button>
      <ul class="log" id="log"></ul>
      <p class="empty" id="log-empty" hidden>还没有测量记录。</p>
    </section>
    <footer class="colophon">首选方向 · preferredOrientation · 数据只在本机</footer>
  </div>
  <script src="./main.js"><\/script>
</body>
</html>
`,"main.js":`/** 首选方向 — commercial */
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
  var text = '逻辑舞台 ' + w + ' × ' + h + '\\ninner ' + window.innerWidth + '×' + window.innerHeight;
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
`,"styles.css":`/* Hallmark · pre-emit critique: P5 H5 E5 S5 R5 V5
 * macrostructure: Cinema stage · theme: Amber Proscenium · accent: stage-gold
 */
:root {
  --color-bg: oklch(16% 0.03 55);
  --color-bg-2: oklch(12% 0.03 50);
  --color-ink: oklch(95% 0.02 90);
  --color-muted: oklch(72% 0.03 80);
  --color-line: oklch(30% 0.03 60);
  --color-accent: oklch(74% 0.13 75);
  --color-accent-ink: oklch(18% 0.03 55);
  --color-accent-soft: oklch(28% 0.05 70);
  --color-surface: oklch(20% 0.03 55);
  --color-input: oklch(18% 0.025 55);
  --color-chip: oklch(24% 0.03 60);
  --color-result: oklch(17% 0.025 55);
  --color-warn: oklch(78% 0.12 80);
  --color-warn-soft: oklch(28% 0.05 80);
  --color-danger: oklch(70% 0.16 25);
  --color-danger-soft: oklch(28% 0.05 25);
  --color-ok: oklch(75% 0.12 160);
  --color-ok-soft: oklch(28% 0.05 160);
  --color-shadow: oklch(0% 0 0 / 0.4);
  --space-md: 16px; --space-lg: 24px;
  --radius-sm: 10px; --radius-md: 14px; --radius-lg: 22px; --radius-pill: 999px;
  --touch: 44px; --vvh: 100dvh; --vv-offset-top: 0px;
  --ease: cubic-bezier(0.22, 1, 0.36, 1); --dur-fast: 150ms; --dur-mid: 280ms;
  --font-display: "Avenir Next", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif;
  --font-body: "Avenir Next", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif;
  --font-mono: "SF Mono", "Menlo", "Consolas", "PingFang SC", monospace;
}
*,*::before,*::after{box-sizing:border-box}
html,body{margin:0;min-height:100%;overflow-x:clip;color:var(--color-ink);font-family:var(--font-body);font-size:16px;line-height:1.5;-webkit-tap-highlight-color:transparent;
background:radial-gradient(800px 380px at 100% 0%,var(--color-accent-soft),transparent 55%),linear-gradient(165deg,var(--color-bg),var(--color-bg-2))}
button,input,textarea{font:inherit;color:inherit;appearance:none;-webkit-appearance:none}
button{border:0;background:none;cursor:pointer;padding:0}
input,textarea{width:100%;border:1px solid var(--color-line);border-radius:var(--radius-sm);padding:10px 14px;background:var(--color-input);min-height:var(--touch)}
textarea{resize:vertical;line-height:1.45}
input:focus-visible,textarea:focus-visible,button:focus-visible{outline:2px solid var(--color-accent);outline-offset:2px}
.app{min-height:var(--vvh);max-width:440px;margin:0 auto;padding:calc(var(--space-md) + var(--safe-t, env(safe-area-inset-top, 0px))) var(--space-md) calc(var(--space-lg) + env(safe-area-inset-bottom,0px));display:flex;flex-direction:column;gap:var(--space-md)}
.app.is-wide{max-width:720px}
.mast{display:grid;grid-template-columns:1fr auto;gap:12px;align-items:start}
.brand{margin:0;font-family:var(--font-display);font-weight:750;font-size:clamp(1.55rem,5vw,2rem);letter-spacing:-.03em;line-height:1.15;font-style:normal;overflow-wrap:anywhere;min-width:0}
.tagline{margin:4px 0 0;color:var(--color-muted);font-size:.9rem}
.pill{display:inline-flex;align-items:center;justify-content:center;min-height:32px;padding:0 12px;border-radius:var(--radius-pill);border:1px solid var(--color-line);background:var(--color-surface);font-size:.78rem;font-weight:650;color:var(--color-muted);white-space:nowrap;align-self:start}
.pill.is-ok{color:var(--color-ok);border-color:color-mix(in oklab,var(--color-ok) 35%,var(--color-line));background:var(--color-ok-soft)}
.pill.is-err{color:var(--color-danger);border-color:color-mix(in oklab,var(--color-danger) 35%,var(--color-line));background:var(--color-danger-soft)}
.banner{padding:12px 14px;border-radius:var(--radius-md);border:1px solid color-mix(in oklab,var(--color-warn) 40%,var(--color-line));background:var(--color-warn-soft);color:var(--color-warn);font-size:.9rem;animation:fade-up var(--dur-mid) var(--ease)}
.banner[hidden]{display:none!important}
.toast{position:sticky;top:calc(8px + var(--safe-t, env(safe-area-inset-top, 0px)));z-index:40;padding:12px 14px;border-radius:var(--radius-md);background:var(--color-ink);color:var(--color-accent-ink);font-size:.9rem;box-shadow:0 10px 28px var(--color-shadow);transition:opacity var(--dur-mid) var(--ease),transform var(--dur-mid) var(--ease)}
.toast[hidden]{display:none!important}
.toast.is-ok{background:var(--color-ok)}.toast.is-err{background:var(--color-danger)}.toast.is-busy{background:var(--color-accent)}
.stage{background:var(--color-surface);border:1px solid var(--color-line);border-radius:var(--radius-lg);box-shadow:0 1px 0 oklch(28% .03 40 / .03),0 14px 36px var(--color-shadow);padding:var(--space-lg) var(--space-md);animation:fade-up var(--dur-mid) var(--ease)}
.stage-kicker{margin:0 0 8px;font-size:.78rem;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:var(--color-accent)}
.stage-title{margin:0;font-family:var(--font-display);font-weight:750;font-size:clamp(1.25rem,4vw,1.55rem);letter-spacing:-.02em;font-style:normal}
.stage-lead{margin:8px 0 16px;color:var(--color-muted);font-size:.9rem}
.field-label{display:block;margin:0 0 8px;font-size:.9rem;font-weight:650}
.btn{display:inline-flex;align-items:center;justify-content:center;min-height:var(--touch);padding:0 18px;border-radius:var(--radius-md);font-weight:700;transition:transform var(--dur-fast) var(--ease),opacity var(--dur-fast) var(--ease)}
.btn:active{transform:translateY(1px)}.btn:disabled{opacity:.45;cursor:not-allowed}
.btn-primary{background:var(--color-accent);color:var(--color-accent-ink)}
.btn-ghost{background:transparent;border:1px solid var(--color-line);color:var(--color-ink)}
.btn-danger{background:var(--color-danger-soft);color:var(--color-danger);border:1px solid color-mix(in oklab,var(--color-danger) 30%,var(--color-line))}
.btn-quiet{background:transparent;color:var(--color-muted);min-height:40px;font-weight:600}
.btn-block{width:100%}.btn-row{display:flex;flex-wrap:wrap;gap:8px}.btn-row .btn{flex:1 1 120px}
.empty{margin:0;padding:20px 12px;text-align:center;color:var(--color-muted);font-size:.92rem}
.result{margin:0;padding:12px 14px;border-radius:var(--radius-md);border:1px solid var(--color-line);background:var(--color-result);font-family:var(--font-mono);font-size:.8rem;line-height:1.45;white-space:pre-wrap;word-break:break-word;max-height:40vh;overflow:auto}
.log{list-style:none;margin:12px 0 0;padding:0;display:flex;flex-direction:column;gap:8px}
.log-item{display:grid;gap:2px;padding:12px 14px;border-radius:var(--radius-md);border:1px solid var(--color-line);background:var(--color-input);animation:fade-up var(--dur-mid) var(--ease)}
.log-item strong{font-size:.95rem}.log-item span{font-size:.82rem;color:var(--color-muted)}
.pulse-bar{height:4px;border-radius:var(--radius-pill);margin:0 0 16px;background:linear-gradient(90deg,transparent,var(--color-accent),transparent);background-size:200% 100%;animation:pulse-slide 1.8s var(--ease) infinite}
@keyframes pulse-slide{0%{background-position:100% 0;opacity:.55}50%{opacity:1}100%{background-position:-100% 0;opacity:.55}}
@keyframes fade-up{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:translateY(0)}}
@media (prefers-reduced-motion:reduce){*,*::before,*::after{animation-duration:.01ms!important;transition-duration:.01ms!important}}
.colophon{margin:0;text-align:center;color:var(--color-muted);font-size:.78rem}
.swatches{display:flex;flex-wrap:wrap;gap:10px;margin:12px 0}
.swatch{width:44px;height:44px;border-radius:50%;border:2px solid transparent;box-shadow:inset 0 0 0 1px oklch(0% 0 0 / .15)}
.swatch.is-on{border-color:var(--color-ink);transform:scale(1.06)}
.phone-bar{height:28px;border-radius:var(--radius-sm) var(--radius-sm) 0 0;background:var(--preview-bar, var(--color-accent));color:var(--preview-ink, #fff);display:flex;align-items:center;justify-content:center;font-size:.72rem;font-weight:700;letter-spacing:.08em}
.preview-body{padding:14px;border:1px solid var(--color-line);border-top:0;border-radius:0 0 var(--radius-md) var(--radius-md);background:var(--color-input);margin-bottom:12px}
.safe-demo{border:1px solid var(--color-line);border-radius:var(--radius-lg);overflow:hidden;background:var(--color-surface)}
.safe-band{padding:10px 12px;font-size:.78rem;font-weight:700;color:var(--color-accent-ink);background:var(--color-accent);text-align:center}
.safe-band.bottom{background:color-mix(in oklab,var(--color-accent) 75%,var(--color-ink))}
.safe-body{padding:14px}
.metrics{margin:0 0 12px;padding:10px 12px;border-radius:var(--radius-sm);background:var(--color-chip);font-family:var(--font-mono);font-size:.78rem;line-height:1.45}
.composer-fixed{position:sticky;bottom:0;padding-top:8px;background:linear-gradient(180deg,transparent,var(--color-bg-2) 30%)}
.port-jack{width:48px;height:48px;border-radius:50%;border:3px solid var(--color-accent);margin:0 auto 12px;box-shadow:inset 0 0 0 8px var(--color-accent-soft)}
.signal{height:6px;border-radius:999px;margin:0 0 14px;background:repeating-linear-gradient(90deg,var(--color-accent) 0 12px,transparent 12px 18px);animation:pulse-slide 1.6s var(--ease) infinite}
.archive-box{border:1px solid var(--color-line);border-radius:var(--radius-md);padding:16px;margin-bottom:14px;background:linear-gradient(180deg,var(--color-accent-soft),var(--color-surface))}
.archive-box .lid{font-weight:750;margin-bottom:6px}
.stage-panel{min-height:180px;border-radius:var(--radius-lg);border:1px solid var(--color-line);background:linear-gradient(120deg,var(--color-accent-soft),var(--color-surface));display:flex;align-items:flex-end;padding:16px;box-shadow:0 14px 36px var(--color-shadow)}
.hud{font-family:var(--font-mono);font-size:.82rem;white-space:pre-wrap;color:var(--color-ink)}
`},preferredOrientation:`landscape`},"demo-overlay-modal":{entry:`index.html`,files:{"index.html":`<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover, interactive-widget=resizes-content" />
  <meta name="color-scheme" content="light" />
  <title>居中弹层</title>
  <link rel="stylesheet" href="./styles.css" />
</head>
<body>
  <div class="app" id="app">
    <header class="mast">
      <div>
        <p class="brand">居中弹层</p>
        <p class="tagline">矮屏上也露出版钮</p>
      </div>
      <span class="pill is-ok">预览</span>
    </header>
    <div class="toast" id="toast" role="status" aria-live="polite" hidden></div>
    <section class="stage">
      <p class="stage-kicker">舞台</p>
      <h1 class="stage-title">先看开局面板</h1>
      <p class="stage-lead">设置里没有单独一项。矮屏上也要完整露出「开始」。</p>
      <p class="result" id="score">还没开始。</p>
      <button type="button" class="btn btn-ghost btn-block" id="btn-again">再看一次开局面板</button>
    </section>
    <footer class="colophon">居中弹层 · 数据只在本机</footer>
  </div>
  <div id="start" class="overlay">
    <div class="overlay-center">
      <div class="panel">
        <div class="panel-body">
          <h2 class="panel-title">开局面板</h2>
          <p class="panel-lead">短横屏也要把按钮留在画面里。可以说「开始面板要完整露出来」。</p>
        </div>
        <div class="panel-actions">
          <button type="button" class="btn btn-primary btn-block" id="btn-go">开始</button>
        </div>
      </div>
    </div>
  </div>
  <script src="./main.js"><\/script>
</body>
</html>
`,"main.js":`/**
 * 居中弹层 — overlay-modal-center
 * storage: sepzap-demo-overlay-modal-
 */
var PREFIX = 'sepzap-demo-overlay-modal-'
var KEYS = { seen: PREFIX + 'seen' }

function byId(id) { return document.getElementById(id) }
var toastTimer = null
function toast(msg, kind) {
  var el = byId('toast')
  if (!el) return
  el.hidden = !msg
  el.textContent = msg || ''
  el.classList.remove('is-ok', 'is-err')
  if (kind === 'ok') el.classList.add('is-ok')
  if (toastTimer) clearTimeout(toastTimer)
  if (msg) toastTimer = setTimeout(function () { el.hidden = true }, 2200)
}

function closeStart() {
  byId('start').hidden = true
  byId('score').textContent = '已开始。再点下方可重新打开面板。'
  try { localStorage.setItem(KEYS.seen, '1') } catch (e) {}
  toast('已开始', 'ok')
}

byId('btn-go').addEventListener('click', closeStart)
byId('btn-again').addEventListener('click', function () {
  byId('start').hidden = false
})
`,"styles.css":`/* Hallmark · pre-emit critique: P5 H5 E4 S4 R4 V4
 * macrostructure: Stage + centered start sheet
 * theme: Night Playbill · accent: lime ticket
 */
:root {
  --safe-t: var(--safe-t, env(safe-area-inset-top, 0px));
  --safe-b: env(safe-area-inset-bottom, 0px);
  --safe-l: env(safe-area-inset-left, 0px);
  --safe-r: env(safe-area-inset-right, 0px);
  --color-bg: oklch(96% 0.02 145);
  --color-bg-2: oklch(92% 0.03 150);
  --color-ink: oklch(22% 0.04 150);
  --color-muted: oklch(44% 0.03 150);
  --color-line: oklch(84% 0.03 148);
  --color-accent: oklch(48% 0.14 145);
  --color-accent-ink: oklch(18% 0.04 150);
  --color-surface: oklch(99% 0.008 145);
  --color-result: oklch(96% 0.02 148);
  --color-shadow: oklch(22% 0.04 150 / 0.14);
  --space-md: 16px; --space-lg: 24px;
  --radius-md: 14px; --radius-lg: 18px; --radius-pill: 999px;
  --touch: 44px; --vvh: 100dvh;
  --font-display: "Avenir Next Condensed", "PingFang SC", sans-serif;
  --font-body: "Avenir Next", "PingFang SC", sans-serif;
}
*,*::before,*::after{box-sizing:border-box}
html,body{margin:0;min-height:100%;overflow-x:clip;color:var(--color-ink);font-family:var(--font-body);font-size:16px;line-height:1.5;-webkit-tap-highlight-color:transparent;
background:linear-gradient(165deg,var(--color-bg),var(--color-bg-2))}
button{font:inherit;color:inherit;appearance:none;-webkit-appearance:none;border:0;background:none;cursor:pointer;padding:0}
button:focus-visible{outline:2px solid var(--color-accent);outline-offset:2px}
.app{min-height:var(--vvh);max-width:440px;margin:0 auto;padding:calc(var(--space-md) + var(--safe-t)) var(--space-md) calc(var(--space-lg) + var(--safe-b));display:flex;flex-direction:column;gap:var(--space-md)}
.mast{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:12px;align-items:start}
.brand{margin:0;font-family:var(--font-display);font-weight:750;font-size:clamp(1.55rem,5vw,2rem);letter-spacing:-.03em;line-height:1.15;font-style:normal;overflow-wrap:anywhere;min-width:0}
.tagline{margin:4px 0 0;color:var(--color-muted);font-size:.9rem}
.pill{display:inline-flex;align-items:center;min-height:32px;padding:0 12px;border-radius:var(--radius-pill);border:1px solid var(--color-line);background:var(--color-surface);font-size:.78rem;font-weight:650;align-self:start}
.pill.is-ok{color:var(--color-accent)}
.toast{position:sticky;top:calc(8px + var(--safe-t));z-index:40;padding:12px 14px;border-radius:var(--radius-md);background:var(--color-ink);color:#f4fff8;font-size:.9rem}
.toast[hidden]{display:none!important}
.toast.is-ok{background:var(--color-accent);color:var(--color-accent-ink)}
.stage{background:var(--color-surface);border:1px solid var(--color-line);border-radius:var(--radius-lg);padding:var(--space-lg) var(--space-md)}
.stage-kicker{margin:0 0 8px;font-size:.78rem;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:var(--color-accent)}
.stage-title{margin:0;font-family:var(--font-display);font-weight:750;font-size:clamp(1.25rem,4vw,1.55rem);font-style:normal}
.stage-lead{margin:8px 0 16px;color:var(--color-muted);font-size:.9rem}
.result{margin:0 0 14px;padding:14px;border-radius:var(--radius-md);border:1px solid var(--color-line);background:var(--color-result)}
.btn{display:inline-flex;align-items:center;justify-content:center;min-height:var(--touch);padding:0 18px;border-radius:var(--radius-md);font-weight:700}
.btn-primary{background:var(--color-accent);color:var(--color-accent-ink)}
.btn-ghost{background:transparent;border:1px solid var(--color-line)}
.btn-block{width:100%}
.colophon{margin:0;text-align:center;color:var(--color-muted);font-size:.78rem}
.overlay{position:fixed;inset:0;z-index:5;box-sizing:border-box;display:flex;flex-direction:column;overflow:hidden;
padding:max(12px,var(--safe-t),var(--safe-b)) max(12px,var(--safe-r),var(--safe-l));
background:rgba(3,8,7,.84)}
.overlay[hidden]{display:none!important}
.overlay-center{flex:1 1 auto;min-height:0;width:100%;display:flex;align-items:center;justify-content:center}
.panel{width:min(440px,100%);max-height:100%;min-height:0;display:flex;flex-direction:column;overflow:hidden;border-radius:18px;background:#0e1612;color:#eef3ef;padding:16px}
.panel-body{flex:1 1 auto;min-height:0;overflow:auto;-webkit-overflow-scrolling:touch}
.panel-title{margin:0 0 8px;font-family:var(--font-display);font-size:1.25rem;font-style:normal}
.panel-lead{margin:0;opacity:.75;font-size:.9rem}
.panel-actions{flex:0 0 auto;padding-top:10px}
`}},"demo-ports":{entry:`index.html`,files:{"index.html":`<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover, interactive-widget=resizes-content" />
  <meta name="color-scheme" content="light" />
  <title>场景端口</title>
  <link rel="stylesheet" href="./styles.css" />
</head>
<body>
  <div class="app" id="app">
    <header class="mast">
      <div>
        <p class="brand">场景端口</p>
        <p class="tagline">emit 资料或读取 pending</p>
      </div>
      <span class="pill" id="cap-pill">检测中</span>
    </header>
    <div class="banner" id="api-banner" hidden></div>
    <div class="toast" id="toast" role="status" aria-live="polite" hidden></div>
    <section class="stage">
      <div class="port-jack" aria-hidden="true"></div>
      <p class="stage-kicker">发出</p>
      <h1 class="stage-title">material.ready</h1>
      <p class="stage-lead">向端口 emit 资料，或读取 pending 输入。无桥时诚实失败；宿主可能弹出选择器。</p>
      <label class="field-label" for="title">资料标题</label>
      <input id="title" value="示例资料" autocomplete="off" maxlength="80" />
      <label class="field-label" for="text" style="margin-top:12px">正文</label>
      <textarea id="text" rows="4">端口发出演示</textarea>
      <button type="button" class="btn btn-primary btn-block" id="btn-emit" style="margin-top:14px">emit material.ready</button>
    </section>
    <section class="stage">
      <p class="stage-kicker">接收</p>
      <h2 class="stage-title" style="font-size:1.2rem">pending / 结果</h2>
      <button type="button" class="btn btn-ghost btn-block" id="btn-pending">读取 pending</button>
      <pre class="result" id="out" style="margin-top:12px">尚未操作</pre>
      <ul class="log" id="log"></ul>
      <p class="empty" id="log-empty" hidden>还没有端口记录。</p>
    </section>
    <footer class="colophon">场景端口 · sepzok.ports · 数据只在本机</footer>
  </div>
  <script src="./main.js"><\/script>
</body>
</html>
`,"main.js":`/** 场景端口 — commercial: sepzok.ports */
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
`,"styles.css":`/* Hallmark · pre-emit critique: P5 H5 E5 S5 R5 V5
 * macrostructure: Patch bay · theme: Cable Orange · accent: port-orange
 */
:root {
  --color-bg: oklch(96.5% 0.025 55);
  --color-bg-2: oklch(92% 0.04 50);
  --color-ink: oklch(25% 0.04 45);
  --color-muted: oklch(47% 0.03 50);
  --color-line: oklch(85% 0.03 55);
  --color-accent: oklch(55% 0.16 45);
  --color-accent-ink: oklch(99% 0.01 80);
  --color-accent-soft: oklch(94% 0.05 50);
  --color-surface: oklch(99.5% 0.008 70);
  --color-input: oklch(98% 0.012 60);
  --color-chip: oklch(95% 0.03 55);
  --color-result: oklch(97% 0.015 55);
  --color-warn: oklch(48% 0.1 70);
  --color-warn-soft: oklch(95% 0.04 85);
  --color-danger: oklch(48% 0.14 25);
  --color-danger-soft: oklch(95% 0.03 25);
  --color-ok: oklch(42% 0.09 160);
  --color-ok-soft: oklch(95% 0.03 160);
  --color-shadow: oklch(25% 0.04 45 / 0.1);
  --space-md: 16px; --space-lg: 24px;
  --radius-sm: 10px; --radius-md: 14px; --radius-lg: 22px; --radius-pill: 999px;
  --touch: 44px; --vvh: 100dvh; --vv-offset-top: 0px;
  --ease: cubic-bezier(0.22, 1, 0.36, 1); --dur-fast: 150ms; --dur-mid: 280ms;
  --font-display: "Avenir Next", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif;
  --font-body: "Avenir Next", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif;
  --font-mono: "SF Mono", "Menlo", "Consolas", "PingFang SC", monospace;
}
*,*::before,*::after{box-sizing:border-box}
html,body{margin:0;min-height:100%;overflow-x:clip;color:var(--color-ink);font-family:var(--font-body);font-size:16px;line-height:1.5;-webkit-tap-highlight-color:transparent;
background:radial-gradient(800px 380px at 100% 0%,var(--color-accent-soft),transparent 55%),linear-gradient(165deg,var(--color-bg),var(--color-bg-2))}
button,input,textarea{font:inherit;color:inherit;appearance:none;-webkit-appearance:none}
button{border:0;background:none;cursor:pointer;padding:0}
input,textarea{width:100%;border:1px solid var(--color-line);border-radius:var(--radius-sm);padding:10px 14px;background:var(--color-input);min-height:var(--touch)}
textarea{resize:vertical;line-height:1.45}
input:focus-visible,textarea:focus-visible,button:focus-visible{outline:2px solid var(--color-accent);outline-offset:2px}
.app{min-height:var(--vvh);max-width:440px;margin:0 auto;padding:calc(var(--space-md) + var(--safe-t, env(safe-area-inset-top, 0px))) var(--space-md) calc(var(--space-lg) + env(safe-area-inset-bottom,0px));display:flex;flex-direction:column;gap:var(--space-md)}
.app.is-wide{max-width:720px}
.mast{display:grid;grid-template-columns:1fr auto;gap:12px;align-items:start}
.brand{margin:0;font-family:var(--font-display);font-weight:750;font-size:clamp(1.55rem,5vw,2rem);letter-spacing:-.03em;line-height:1.15;font-style:normal;overflow-wrap:anywhere;min-width:0}
.tagline{margin:4px 0 0;color:var(--color-muted);font-size:.9rem}
.pill{display:inline-flex;align-items:center;justify-content:center;min-height:32px;padding:0 12px;border-radius:var(--radius-pill);border:1px solid var(--color-line);background:var(--color-surface);font-size:.78rem;font-weight:650;color:var(--color-muted);white-space:nowrap;align-self:start}
.pill.is-ok{color:var(--color-ok);border-color:color-mix(in oklab,var(--color-ok) 35%,var(--color-line));background:var(--color-ok-soft)}
.pill.is-err{color:var(--color-danger);border-color:color-mix(in oklab,var(--color-danger) 35%,var(--color-line));background:var(--color-danger-soft)}
.banner{padding:12px 14px;border-radius:var(--radius-md);border:1px solid color-mix(in oklab,var(--color-warn) 40%,var(--color-line));background:var(--color-warn-soft);color:var(--color-warn);font-size:.9rem;animation:fade-up var(--dur-mid) var(--ease)}
.banner[hidden]{display:none!important}
.toast{position:sticky;top:calc(8px + var(--safe-t, env(safe-area-inset-top, 0px)));z-index:40;padding:12px 14px;border-radius:var(--radius-md);background:var(--color-ink);color:var(--color-accent-ink);font-size:.9rem;box-shadow:0 10px 28px var(--color-shadow);transition:opacity var(--dur-mid) var(--ease),transform var(--dur-mid) var(--ease)}
.toast[hidden]{display:none!important}
.toast.is-ok{background:var(--color-ok)}.toast.is-err{background:var(--color-danger)}.toast.is-busy{background:var(--color-accent)}
.stage{background:var(--color-surface);border:1px solid var(--color-line);border-radius:var(--radius-lg);box-shadow:0 1px 0 oklch(28% .03 40 / .03),0 14px 36px var(--color-shadow);padding:var(--space-lg) var(--space-md);animation:fade-up var(--dur-mid) var(--ease)}
.stage-kicker{margin:0 0 8px;font-size:.78rem;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:var(--color-accent)}
.stage-title{margin:0;font-family:var(--font-display);font-weight:750;font-size:clamp(1.25rem,4vw,1.55rem);letter-spacing:-.02em;font-style:normal}
.stage-lead{margin:8px 0 16px;color:var(--color-muted);font-size:.9rem}
.field-label{display:block;margin:0 0 8px;font-size:.9rem;font-weight:650}
.btn{display:inline-flex;align-items:center;justify-content:center;min-height:var(--touch);padding:0 18px;border-radius:var(--radius-md);font-weight:700;transition:transform var(--dur-fast) var(--ease),opacity var(--dur-fast) var(--ease)}
.btn:active{transform:translateY(1px)}.btn:disabled{opacity:.45;cursor:not-allowed}
.btn-primary{background:var(--color-accent);color:var(--color-accent-ink)}
.btn-ghost{background:transparent;border:1px solid var(--color-line);color:var(--color-ink)}
.btn-danger{background:var(--color-danger-soft);color:var(--color-danger);border:1px solid color-mix(in oklab,var(--color-danger) 30%,var(--color-line))}
.btn-quiet{background:transparent;color:var(--color-muted);min-height:40px;font-weight:600}
.btn-block{width:100%}.btn-row{display:flex;flex-wrap:wrap;gap:8px}.btn-row .btn{flex:1 1 120px}
.empty{margin:0;padding:20px 12px;text-align:center;color:var(--color-muted);font-size:.92rem}
.result{margin:0;padding:12px 14px;border-radius:var(--radius-md);border:1px solid var(--color-line);background:var(--color-result);font-family:var(--font-mono);font-size:.8rem;line-height:1.45;white-space:pre-wrap;word-break:break-word;max-height:40vh;overflow:auto}
.log{list-style:none;margin:12px 0 0;padding:0;display:flex;flex-direction:column;gap:8px}
.log-item{display:grid;gap:2px;padding:12px 14px;border-radius:var(--radius-md);border:1px solid var(--color-line);background:var(--color-input);animation:fade-up var(--dur-mid) var(--ease)}
.log-item strong{font-size:.95rem}.log-item span{font-size:.82rem;color:var(--color-muted)}
.pulse-bar{height:4px;border-radius:var(--radius-pill);margin:0 0 16px;background:linear-gradient(90deg,transparent,var(--color-accent),transparent);background-size:200% 100%;animation:pulse-slide 1.8s var(--ease) infinite}
@keyframes pulse-slide{0%{background-position:100% 0;opacity:.55}50%{opacity:1}100%{background-position:-100% 0;opacity:.55}}
@keyframes fade-up{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:translateY(0)}}
@media (prefers-reduced-motion:reduce){*,*::before,*::after{animation-duration:.01ms!important;transition-duration:.01ms!important}}
.colophon{margin:0;text-align:center;color:var(--color-muted);font-size:.78rem}
.swatches{display:flex;flex-wrap:wrap;gap:10px;margin:12px 0}
.swatch{width:44px;height:44px;border-radius:50%;border:2px solid transparent;box-shadow:inset 0 0 0 1px oklch(0% 0 0 / .15)}
.swatch.is-on{border-color:var(--color-ink);transform:scale(1.06)}
.phone-bar{height:28px;border-radius:var(--radius-sm) var(--radius-sm) 0 0;background:var(--preview-bar, var(--color-accent));color:var(--preview-ink, #fff);display:flex;align-items:center;justify-content:center;font-size:.72rem;font-weight:700;letter-spacing:.08em}
.preview-body{padding:14px;border:1px solid var(--color-line);border-top:0;border-radius:0 0 var(--radius-md) var(--radius-md);background:var(--color-input);margin-bottom:12px}
.safe-demo{border:1px solid var(--color-line);border-radius:var(--radius-lg);overflow:hidden;background:var(--color-surface)}
.safe-band{padding:10px 12px;font-size:.78rem;font-weight:700;color:var(--color-accent-ink);background:var(--color-accent);text-align:center}
.safe-band.bottom{background:color-mix(in oklab,var(--color-accent) 75%,var(--color-ink))}
.safe-body{padding:14px}
.metrics{margin:0 0 12px;padding:10px 12px;border-radius:var(--radius-sm);background:var(--color-chip);font-family:var(--font-mono);font-size:.78rem;line-height:1.45}
.composer-fixed{position:sticky;bottom:0;padding-top:8px;background:linear-gradient(180deg,transparent,var(--color-bg-2) 30%)}
.port-jack{width:48px;height:48px;border-radius:50%;border:3px solid var(--color-accent);margin:0 auto 12px;box-shadow:inset 0 0 0 8px var(--color-accent-soft)}
.signal{height:6px;border-radius:999px;margin:0 0 14px;background:repeating-linear-gradient(90deg,var(--color-accent) 0 12px,transparent 12px 18px);animation:pulse-slide 1.6s var(--ease) infinite}
.archive-box{border:1px solid var(--color-line);border-radius:var(--radius-md);padding:16px;margin-bottom:14px;background:linear-gradient(180deg,var(--color-accent-soft),var(--color-surface))}
.archive-box .lid{font-weight:750;margin-bottom:6px}
.stage-panel{min-height:180px;border-radius:var(--radius-lg);border:1px solid var(--color-line);background:linear-gradient(120deg,var(--color-accent-soft),var(--color-surface));display:flex;align-items:flex-end;padding:16px;box-shadow:0 14px 36px var(--color-shadow)}
.hud{font-family:var(--font-mono);font-size:.82rem;white-space:pre-wrap;color:var(--color-ink)}
`}},"demo-quick-actions":{entry:`index.html`,files:{"index.html":`<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover, interactive-widget=resizes-content" />
  <meta name="color-scheme" content="light" />
  <title>首页快捷操作</title>
  <link rel="stylesheet" href="./styles.css" />
</head>
<body>
  <div class="app" id="app">
    <header class="mast">
      <div>
        <p class="brand">快捷操作</p>
        <p class="tagline">先加入应用库再到应用列表</p>
      </div>
      <span class="pill" id="cap-pill">检测中</span>
    </header>
    <div class="banner" id="api-banner" hidden></div>
    <div class="toast" id="toast" role="status" aria-live="polite" hidden></div>
    <section class="stage">
      <p class="stage-kicker">这一次</p>
      <h1 class="stage-title">从应用列表点进来</h1>
      <p class="stage-lead">设置里没有单独一项。只从内置打开，应用列表不会出现「操作」。添加到应用库后，到「应用」列表点「操作」：写一句 / 看上次。</p>
      <label class="field-label" for="note">一句</label>
      <textarea id="note" rows="4" maxlength="400" autocomplete="off"></textarea>
      <button type="button" class="btn btn-primary btn-block" id="btn-save">记下</button>
      <p class="result" id="out">还没有从应用列表点进来。</p>
    </section>
    <footer class="colophon">快捷操作 · 数据只在本机</footer>
  </div>
  <script src="./main.js"><\/script>
</body>
</html>
`,"main.js":`/**
 * 首页快捷操作 — sepzok.quickAction.consume
 * storage: sepzap-demo-quick-actions-
 */
var PREFIX = 'sepzap-demo-quick-actions-'
var KEYS = { note: PREFIX + 'note' }

function byId(id) { return document.getElementById(id) }
function loadJSON(key, fallback) {
  try {
    var raw = localStorage.getItem(key)
    if (raw == null) return fallback
    return JSON.parse(raw)
  } catch (e) { return fallback }
}
function saveJSON(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
    return true
  } catch (e) {
    toast('本地保存失败', 'error')
    return false
  }
}
var toastTimer = null
function toast(msg, kind) {
  var el = byId('toast')
  if (!el) return
  el.hidden = !msg
  el.textContent = msg || ''
  el.classList.remove('is-ok', 'is-err')
  if (kind === 'ok') el.classList.add('is-ok')
  else if (kind === 'error') el.classList.add('is-err')
  if (toastTimer) clearTimeout(toastTimer)
  if (msg) toastTimer = setTimeout(function () { el.hidden = true }, 2400)
}
function showBanner(msg) {
  var el = byId('api-banner')
  if (!el) return
  el.hidden = !msg
  el.textContent = msg || ''
}
function hasQuick() {
  return typeof sepzok !== 'undefined' && sepzok.quickAction && typeof sepzok.quickAction.consume === 'function'
}

var note = byId('note')
note.value = loadJSON(KEYS.note, '') || ''
note.addEventListener('input', function () { saveJSON(KEYS.note, note.value) })
byId('btn-save').addEventListener('click', function () {
  saveJSON(KEYS.note, note.value)
  toast('已记下', 'ok')
})

var pill = byId('cap-pill')
if (!hasQuick()) {
  showBanner('当前环境无法读取应用列表操作。用安装版打开，并先添加到应用库。')
  pill.textContent = '未就绪'
  pill.classList.add('is-err')
} else {
  pill.textContent = '可接收'
  pill.classList.add('is-ok')
  sepzok.quickAction.consume().then(function (pending) {
    if (!pending || !pending.id) {
      showBanner('是直接打开的。添加到应用库后，到「应用」列表点「操作」再进来。')
      byId('out').textContent = '没有点应用列表操作。上次记下的：' + (note.value || '还没有。')
      return
    }
    if (pending.id === 'write') {
      byId('out').textContent = '从「写一句」进来。'
      note.focus()
      toast('可以写了', 'ok')
      return
    }
    if (pending.id === 'last') {
      byId('out').textContent = note.value ? ('上次记下：' + note.value) : '还没有记下的句子。'
      toast('已带上上次', 'ok')
      return
    }
    byId('out').textContent = '收到操作：' + pending.id
  }).catch(function () {
    showBanner('读取应用列表操作失败。')
  })
}
`,"styles.css":`/* Hallmark · pre-emit critique: P4 H4 E4 S4 R4 V4
 * macrostructure: Ticket stub + note
 * theme: Citrus stub
 */
:root {
  --color-bg: oklch(96.5% 0.035 95);
  --color-bg-2: oklch(92% 0.05 90);
  --color-ink: oklch(26% 0.05 70);
  --color-muted: oklch(46% 0.04 75);
  --color-line: oklch(84% 0.04 90);
  --color-accent: oklch(55% 0.16 55);
  --color-accent-ink: oklch(20% 0.05 55);
  --color-surface: oklch(99% 0.01 95);
  --color-input: oklch(98% 0.015 95);
  --color-result: oklch(96% 0.03 90);
  --color-warn: oklch(48% 0.1 70);
  --color-warn-soft: oklch(95% 0.04 85);
  --color-danger: oklch(48% 0.14 25);
  --color-ok: oklch(42% 0.1 145);
  --color-ok-soft: oklch(95% 0.03 145);
  --color-shadow: oklch(26% 0.05 70 / 0.1);
  --space-md: 16px; --space-lg: 24px;
  --radius-md: 14px; --radius-lg: 22px; --radius-pill: 999px;
  --touch: 44px; --vvh: 100dvh;
  --font-display: "Avenir Next Condensed", "PingFang SC", sans-serif;
  --font-body: "Avenir Next", "PingFang SC", sans-serif;
}
*,*::before,*::after{box-sizing:border-box}
html,body{margin:0;min-height:100%;overflow-x:clip;color:var(--color-ink);font-family:var(--font-body);font-size:16px;line-height:1.5;background:radial-gradient(640px 280px at 100% 0%,oklch(93% 0.08 80),transparent 55%),linear-gradient(180deg,var(--color-bg),var(--color-bg-2));-webkit-tap-highlight-color:transparent}
button,textarea{font:inherit;color:inherit;appearance:none;-webkit-appearance:none}
button{border:0;background:none;cursor:pointer;padding:0}
textarea{width:100%;border:1px solid var(--color-line);border-radius:10px;padding:10px 14px;background:var(--color-input);min-height:var(--touch);resize:vertical}
textarea:focus-visible,button:focus-visible{outline:2px solid var(--color-accent);outline-offset:2px}
.app{min-height:var(--vvh);max-width:440px;margin:0 auto;padding:calc(var(--space-md) + var(--safe-t, env(safe-area-inset-top, 0px))) var(--space-md) calc(var(--space-lg) + env(safe-area-inset-bottom,0px));display:flex;flex-direction:column;gap:var(--space-md)}
.mast{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:12px;align-items:start}
.brand{margin:0;font-family:var(--font-display);font-weight:750;font-size:clamp(1.55rem,5vw,2rem);letter-spacing:-.03em;line-height:1.15;font-style:normal;overflow-wrap:anywhere;min-width:0}
.tagline{margin:4px 0 0;color:var(--color-muted);font-size:.9rem}
.pill{display:inline-flex;align-items:center;min-height:32px;padding:0 12px;border-radius:var(--radius-pill);border:1px solid var(--color-line);background:var(--color-surface);font-size:.78rem;font-weight:650;align-self:start}
.pill.is-ok{color:var(--color-ok);background:var(--color-ok-soft)}
.pill.is-err{color:var(--color-danger)}
.banner{padding:12px 14px;border-radius:var(--radius-md);border:1px solid color-mix(in oklab,var(--color-warn) 40%,var(--color-line));background:var(--color-warn-soft);color:var(--color-warn);font-size:.9rem}
.banner[hidden],.toast[hidden]{display:none!important}
.toast{position:sticky;top:calc(8px + var(--safe-t, env(safe-area-inset-top, 0px)));z-index:40;padding:12px 14px;border-radius:var(--radius-md);background:var(--color-ink);color:#fff8ee}
.toast.is-ok{background:var(--color-ok)}.toast.is-err{background:var(--color-danger)}
.stage{background:var(--color-surface);border:1px solid var(--color-line);border-radius:var(--radius-lg);padding:var(--space-lg) var(--space-md);box-shadow:0 14px 36px var(--color-shadow)}
.stage-kicker{margin:0 0 8px;font-size:.78rem;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:var(--color-accent)}
.stage-title{margin:0;font-family:var(--font-display);font-weight:750;font-size:clamp(1.25rem,4vw,1.55rem);font-style:normal}
.stage-lead{margin:8px 0 16px;color:var(--color-muted);font-size:.9rem}
.field-label{display:block;margin:0 0 8px;font-weight:650}
.btn{display:inline-flex;align-items:center;justify-content:center;min-height:var(--touch);padding:0 18px;border-radius:var(--radius-md);font-weight:700}
.btn-primary{background:var(--color-accent);color:var(--color-accent-ink);margin:14px 0}
.btn-block{width:100%}
.result{margin:0;padding:14px;border-radius:var(--radius-md);border:1px solid var(--color-line);background:var(--color-result);overflow-wrap:anywhere}
.colophon{margin:0;text-align:center;color:var(--color-muted);font-size:.78rem}
`},quickActions:[{id:`write`,label:`写一句`},{id:`last`,label:`看上次`}]},"demo-remind":{entry:`index.html`,files:{"index.html":`<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover, interactive-widget=resizes-content" />
  <meta name="color-scheme" content="light" />
  <title>到点提醒</title>
  <link rel="stylesheet" href="./styles.css" />
</head>
<body>
  <div class="app" id="app">
    <header class="mast">
      <div class="mast-text">
        <p class="brand">到点提醒</p>
        <p class="tagline">选好时长，到点轻声叫你</p>
      </div>
      <span class="pill" id="perm-pill" aria-live="polite">权限未知</span>
    </header>
    <div class="banner" id="api-banner" hidden></div>
    <div class="toast" id="toast" role="status" aria-live="polite" hidden></div>
    <section class="stage" aria-labelledby="sched-title">
      <p class="stage-kicker">调度</p>
      <h1 id="sched-title" class="stage-title">多久后提醒？</h1>
      <p class="stage-lead">芯片选时长和类型。短暂会自动关掉；常驻留在通知栏，直到点开或划掉。</p>
      <div class="clock-face" id="delay-face" aria-hidden="true">30s</div>
      <p class="field-label" id="dur-label">时长</p>
      <div class="dur-row" id="delay-chips" role="group" aria-labelledby="dur-label">
        <button type="button" class="chip" data-ms="10000">10 秒</button>
        <button type="button" class="chip is-active" data-ms="30000">30 秒</button>
        <button type="button" class="chip" data-ms="60000">1 分钟</button>
        <button type="button" class="chip" data-ms="300000">5 分钟</button>
      </div>
      <p class="field-label" id="mode-label">类型</p>
      <div class="dur-row" id="mode-chips" role="group" aria-labelledby="mode-label">
        <button type="button" class="chip is-active" data-mode="brief">短暂关掉</button>
        <button type="button" class="chip" data-mode="persist">留在通知栏</button>
      </div>
      <label class="field-label" for="title">提醒标题</label>
      <input id="title" class="field" value="该起来动一动" autocomplete="off" maxlength="80" />
      <label class="field-label" for="body">正文</label>
      <input id="body" class="field" value="到点看看待办，别再刷了" autocomplete="off" maxlength="160" />
      <div class="btn-row spaced">
        <button type="button" class="btn btn-ghost" id="btn-perm">请求权限</button>
        <button type="button" class="btn btn-primary" id="btn-schedule">下发提醒</button>
      </div>
      <button type="button" class="btn btn-danger btn-block spaced-top" id="btn-cancel">取消全部提醒</button>
    </section>
    <section class="stage log-stage" aria-labelledby="log-title">
      <p class="stage-kicker">记录</p>
      <h2 id="log-title" class="stage-title stage-title-sm">即将到来</h2>
      <ul class="log" id="log"></ul>
      <p class="empty" id="log-empty" hidden>还没有调度记录。</p>
    </section>
    <footer class="colophon">到点提醒 · 本地调度 · 数据只在本机</footer>
  </div>
  <script src="./main.js"><\/script>
</body>
</html>
`,"main.js":`/**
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
`,"styles.css":`/* Hallmark · pre-emit critique: P5 H5 E4 S5 R4 V5
 * macrostructure: Mast + stage + chips · tone: warm amber schedule · genre: zhuanchang-craft
 * theme: Amber Schedule · paper: warm-sand · display: rounded-sans · accent: amber
 * audience: people setting a gentle nudge · use: sepzok.remind product
 */
:root {
  --color-bg: oklch(97% 0.02 85);
  --color-bg-2: oklch(93% 0.035 75);
  --color-ink: oklch(28% 0.04 55);
  --color-muted: oklch(48% 0.03 55);
  --color-line: oklch(86% 0.025 75);
  --color-accent: oklch(58% 0.15 65);
  --color-accent-ink: oklch(99% 0.01 85);
  --color-accent-soft: oklch(94% 0.05 75);
  --color-surface: oklch(99.5% 0.008 85);
  --color-input: oklch(98% 0.012 80);
  --color-chip: oklch(95% 0.03 80);
  --color-warn: oklch(48% 0.1 70);
  --color-warn-soft: oklch(95% 0.04 85);
  --color-danger: oklch(48% 0.14 25);
  --color-danger-soft: oklch(95% 0.03 25);
  --color-ok: oklch(42% 0.09 160);
  --color-ok-soft: oklch(95% 0.03 160);
  --color-shadow: oklch(28% 0.04 55 / 0.1);

  --space-md: 16px; --space-lg: 24px;
  --radius-sm: 10px; --radius-md: 14px; --radius-lg: 22px; --radius-pill: 999px;
  --touch: 44px; --vvh: 100dvh; --vv-offset-top: 0px;
  --ease: cubic-bezier(0.22, 1, 0.36, 1); --dur-fast: 150ms; --dur-mid: 280ms;
  --font-display: "Avenir Next", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif;
  --font-body: "Avenir Next", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif;

  --font-display: "Plus Jakarta Sans", "Avenir Next", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif;
  --font-body: "Plus Jakarta Sans", "Avenir Next", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif;
}
html, body {
  background:
    radial-gradient(900px 420px at 85% -8%, var(--color-accent-soft), transparent 58%),
    linear-gradient(165deg, var(--color-bg) 0%, var(--color-bg-2) 100%);
}

*,*::before,*::after{box-sizing:border-box}
html,body{margin:0;min-height:100%;overflow-x:clip;color:var(--color-ink);font-family:var(--font-body);font-size:16px;line-height:1.5;-webkit-tap-highlight-color:transparent}
button,input,textarea{font:inherit;color:inherit;appearance:none;-webkit-appearance:none}
button{border:0;background:none;cursor:pointer;padding:0}
input,textarea{width:100%;border:1px solid var(--color-line);border-radius:var(--radius-sm);padding:10px 14px;background:var(--color-input);min-height:var(--touch)}
textarea{resize:vertical;line-height:1.45}
input:focus-visible,textarea:focus-visible,button:focus-visible{outline:2px solid var(--color-accent);outline-offset:2px}
.app{min-height:var(--vvh);max-width:440px;margin:0 auto;padding:calc(var(--space-md) + var(--safe-t, env(safe-area-inset-top, 0px))) var(--space-md) calc(var(--space-lg) + env(safe-area-inset-bottom,0px));display:flex;flex-direction:column;gap:var(--space-md)}
.mast{display:grid;grid-template-columns:1fr auto;gap:var(--space-sm);align-items:start}
.brand{margin:0;font-family:var(--font-display);font-weight:750;font-size:clamp(1.65rem,5vw,2.1rem);letter-spacing:-0.03em;line-height:1.15}
.tagline{margin:4px 0 0;color:var(--color-muted);font-size:.9rem}
.pill{display:inline-flex;align-items:center;justify-content:center;min-height:32px;padding:0 12px;border-radius:var(--radius-pill);border:1px solid var(--color-line);background:var(--color-surface);font-size:.78rem;font-weight:650;color:var(--color-muted);white-space:nowrap;align-self:start}
.pill.is-ok{color:var(--color-ok);border-color:color-mix(in oklab,var(--color-ok) 35%,var(--color-line));background:var(--color-ok-soft)}
.pill.is-err{color:var(--color-danger);border-color:color-mix(in oklab,var(--color-danger) 35%,var(--color-line));background:var(--color-danger-soft)}
.banner{padding:12px 14px;border-radius:var(--radius-md);border:1px solid color-mix(in oklab,var(--color-warn) 40%,var(--color-line));background:var(--color-warn-soft);color:var(--color-warn);font-size:.9rem;animation:fade-up var(--dur-mid) var(--ease)}
.banner[hidden]{display:none!important}
.toast{position:sticky;top:calc(8px + var(--safe-t, env(safe-area-inset-top, 0px)));z-index:40;padding:12px 14px;border-radius:var(--radius-md);background:var(--color-ink);color:var(--color-accent-ink);font-size:.9rem;box-shadow:0 10px 28px var(--color-shadow);transition:opacity var(--dur-mid) var(--ease),transform var(--dur-mid) var(--ease)}
.toast[hidden]{display:none!important}
.toast.is-ok{background:var(--color-ok)}.toast.is-err{background:var(--color-danger)}.toast.is-busy{background:var(--color-accent)}
.stage{background:var(--color-surface);border:1px solid var(--color-line);border-radius:var(--radius-lg);box-shadow:0 1px 0 oklch(28% .03 40 / .03),0 14px 36px var(--color-shadow);padding:var(--space-lg) var(--space-md);animation:fade-up var(--dur-mid) var(--ease)}
.stage-kicker{margin:0 0 8px;font-size:.78rem;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:var(--color-accent)}
.stage-title{margin:0;font-family:var(--font-display);font-weight:750;font-size:clamp(1.35rem,4vw,1.7rem);letter-spacing:-.02em}
.stage-lead{margin:8px 0 16px;color:var(--color-muted);font-size:.9rem}
.field-label{display:block;margin:0 0 8px;font-size:.9rem;font-weight:650}
.dur-row,.chips{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:16px}
.chip{min-height:var(--touch);padding:0 16px;border-radius:var(--radius-pill);border:1px solid var(--color-line);background:var(--color-chip);font-weight:650;font-size:.92rem;transition:transform var(--dur-fast) var(--ease),background var(--dur-fast) var(--ease),border-color var(--dur-fast) var(--ease),color var(--dur-fast) var(--ease)}
.chip:hover{border-color:var(--color-accent)}.chip:active{transform:translateY(1px)}
.chip.is-active{background:var(--color-accent);border-color:var(--color-accent);color:var(--color-accent-ink)}
.chip:disabled{opacity:.45;cursor:not-allowed}
.btn{display:inline-flex;align-items:center;justify-content:center;min-height:var(--touch);padding:0 18px;border-radius:var(--radius-md);font-weight:700;transition:transform var(--dur-fast) var(--ease),opacity var(--dur-fast) var(--ease),background var(--dur-fast) var(--ease)}
.btn:active{transform:translateY(1px)}.btn:disabled{opacity:.45;cursor:not-allowed}
.btn-primary{background:var(--color-accent);color:var(--color-accent-ink)}
.btn-ghost{background:transparent;border:1px solid var(--color-line);color:var(--color-ink)}
.btn-danger{background:var(--color-danger-soft);color:var(--color-danger);border:1px solid color-mix(in oklab,var(--color-danger) 30%,var(--color-line))}
.btn-quiet{background:transparent;color:var(--color-muted);min-height:40px;font-weight:600}
.btn-block{width:100%}.btn-row{display:flex;flex-wrap:wrap;gap:8px}.btn-row .btn{flex:1 1 120px}
.empty{margin:0;padding:20px 12px;text-align:center;color:var(--color-muted);font-size:.92rem}
.empty[hidden],.log[hidden]{display:none!important}
@keyframes fade-up{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:translateY(0)}}
@media (prefers-reduced-motion:reduce){*,*::before,*::after{animation-duration:.01ms!important;transition-duration:.01ms!important}}
.sr-only{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);border:0}
.colophon{margin:0;text-align:center;color:var(--color-muted);font-size:.78rem}
.field{margin-bottom:12px}

.clock-face {
  width: 120px; height: 120px; margin: 8px auto 20px; border-radius: 50%;
  border: 3px solid var(--color-accent); display: grid; place-items: center;
  font-family: var(--font-display); font-weight: 750; font-size: 1.75rem; letter-spacing: -0.03em;
  background:
    radial-gradient(circle at 35% 30%, oklch(100% 0.01 85 / 0.9), transparent 45%),
    var(--color-accent-soft);
  box-shadow: inset 0 0 0 8px var(--color-surface), 0 12px 28px var(--color-shadow);
  transition: transform var(--dur-mid) var(--ease);
}
.clock-face.is-pulse { transform: scale(1.04); }
.log { list-style: none; margin: 12px 0 0; padding: 0; display: flex; flex-direction: column; gap: 8px; }
.log-item {
  display: grid; gap: 2px; padding: 12px 14px; border-radius: var(--radius-md);
  border: 1px solid var(--color-line); background: var(--color-input);
  animation: fade-up var(--dur-mid) var(--ease);
}
.log-item strong { font-size: 0.95rem; }
.log-item span { font-size: 0.82rem; color: var(--color-muted); }

.btn-row.spaced { margin-top: 16px; }
.spaced-top { margin-top: 8px; }
.stage-title-sm { font-size: 1.25rem; }
`}},"demo-reply-chat":{entry:`index.html`,files:{"index.html":`<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover, interactive-widget=resizes-content" />
  <meta name="color-scheme" content="light" />
  <title>本机短答</title>
  <link rel="stylesheet" href="./styles.css" />
</head>
<body>
  <div class="app" id="app">
    <header class="mast">
      <div class="mast-text">
        <p class="brand">本机短答</p>
        <p class="tagline">本机短答</p>
      </div>
      <span class="pill" id="conn-pill" aria-live="polite">检测中</span>
    </header>

    <div class="banner" id="api-banner" hidden></div>
    <div class="toast" id="toast" role="status" aria-live="polite" hidden></div>

    <section class="provider-stage">
      <p class="provider-kicker">本机模型</p>
      <div class="provider-row" id="provider-row" role="tablist" aria-label="本机模型"></div>
      <p class="provider-hint" id="provider-hint" hidden></p>
    </section>

    <section class="stage chat-stage">
      <p class="stage-kicker">对话</p>
      <div class="messages" id="messages" aria-live="polite"></div>
      <p class="empty" id="empty" hidden>还没有消息。点下方快捷问题，或直接输入。</p>

      <p class="field-label" id="quick-label">快捷问题</p>
      <div class="chips" id="quick-chips" role="group" aria-labelledby="quick-label">
        <button type="button" class="chip" data-q="用一句话介绍你自己">自我介绍</button>
        <button type="button" class="chip" data-q="把「记得带伞」改成更客气的一句">改写</button>
        <button type="button" class="chip" data-q="列出三种适合短答的用法">短答用法</button>
      </div>

      <div class="composer">
        <label class="sr-only" for="prompt">问题</label>
        <textarea id="prompt" rows="2" maxlength="800" placeholder="写一个短问题…" autocomplete="off"></textarea>
        <div class="btn-row">
          <button type="button" class="btn btn-primary" id="btn-send">发送</button>
          <button type="button" class="btn btn-ghost" id="btn-clear">清空对话</button>
        </div>
      </div>
    </section>

    <footer class="colophon">本机短答 · 数据仅存本机 · 勿硬编码密钥</footer>
  </div>
  <script src="./reply-provider-ui.js"><\/script>
  <script src="./main.js"><\/script>
</body>
</html>
`,"main.js":`/**
 * 本机短答 — commercial demo: sepzok.reply.chat
 * storage: sepzap-demo-reply-chat-
 */
const PREFIX = 'sepzap-demo-reply-chat-';
const KEYS = { messages: PREFIX + 'messages', draft: PREFIX + 'draft', seeded: PREFIX + 'seeded' };

const SEED = [
  { role: 'user', content: '用一句话介绍你自己' },
  { role: 'assistant', content: '我是装在这台手机里的短答能力，短问短答，不走官方对话。' },
  { role: 'user', content: '那我现在可以问什么？' },
  { role: 'assistant', content: '短问题最合适——改写、列举、一句话说明。模型未下载时会提示，不会假成功。' }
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

function hasChat() {
  return typeof sepzok !== 'undefined' && sepzok.reply && typeof sepzok.reply.chat === 'function';
}
function hasProviderBridge() {
  return typeof sepzok !== 'undefined' && sepzok.reply &&
    typeof sepzok.reply.getProviders === 'function';
}
function selectedSlmProvider(view) {
  if (!view || !Array.isArray(view.options)) return null;
  for (var i = 0; i < view.options.length; i += 1) {
    if (view.options[i].id === view.selectedId) return view.options[i];
  }
  return null;
}
async function refreshChatReadiness() {
  var pill = byId('conn-pill');
  if (!pill) return;
  pill.classList.remove('is-ok', 'is-err');
  if (!hasChat()) {
    showBanner('当前环境无 sepzok.reply.chat。请在安装版设置 → 本机模型下载并加载，再授权 chat_completions。');
    pill.textContent = '未连接';
    pill.classList.add('is-err');
    return;
  }
  if (!hasProviderBridge()) {
    showBanner('');
    pill.textContent = '已连接';
    pill.classList.add('is-ok');
    return;
  }
  try {
    var view = await sepzok.reply.getProviders();
    var selected = selectedSlmProvider(view);
    if (selected && !selected.ready) {
      pill.textContent = '未就绪';
      pill.classList.add('is-err');
      showBanner(selected.hint || '本机模型未就绪。请到设置 → 本机模型下载并加载。');
      return;
    }
    showBanner('');
    pill.textContent = '已连接';
    pill.classList.add('is-ok');
  } catch (err) {
    pill.textContent = '未连接';
    pill.classList.add('is-err');
    showBanner(err && err.message ? err.message : '无法读取本机模型状态');
  }
}
function ensureSeed() {
  if (loadJSON(KEYS.seeded, false)) return loadJSON(KEYS.messages, []);
  var msgs = SEED.slice();
  saveJSON(KEYS.messages, msgs);
  saveJSON(KEYS.seeded, true);
  return msgs;
}
function renderMessages(list) {
  var box = byId('messages');
  var empty = byId('empty');
  box.textContent = '';
  if (!list.length) { empty.hidden = false; return; }
  empty.hidden = true;
  list.forEach(function (m) {
    var el = document.createElement('div');
    el.className = 'bubble ' + (m.role === 'user' ? 'user' : 'assistant');
    el.textContent = m.content;
    box.appendChild(el);
  });
  box.scrollTop = box.scrollHeight;
}
installKeyboardAssist();
var messages = ensureSeed();
if (!Array.isArray(messages)) messages = SEED.slice();
renderMessages(messages);
byId('prompt').value = loadJSON(KEYS.draft, '') || '';
var pill = byId('conn-pill');
if (typeof installReplyProviderSwitcher === 'function') {
  installReplyProviderSwitcher(toast);
}
if (!hasChat()) {
  showBanner('当前环境无 sepzok.reply.chat。请在安装版设置 → 本机模型下载并加载，再授权 chat_completions。');
  pill.textContent = '未连接';
  pill.classList.add('is-err');
} else {
  void refreshChatReadiness();
}
byId('quick-chips').addEventListener('click', function (e) {
  var btn = e.target.closest('.chip');
  if (!btn) return;
  document.querySelectorAll('#quick-chips .chip').forEach(function (c) { c.classList.remove('is-active'); });
  btn.classList.add('is-active');
  byId('prompt').value = btn.getAttribute('data-q') || '';
  saveJSON(KEYS.draft, byId('prompt').value);
});
byId('prompt').addEventListener('input', function () { saveJSON(KEYS.draft, byId('prompt').value); });
byId('btn-clear').onclick = function () {
  if (!confirm('清空全部对话？示例种子也会清除。')) return;
  messages = [];
  saveJSON(KEYS.messages, messages);
  saveJSON(KEYS.seeded, true);
  renderMessages(messages);
  toast('已清空', 'ok');
};
byId('btn-send').onclick = async function () {
  var prompt = byId('prompt').value.trim();
  if (!prompt) { toast('请先输入问题', 'error'); return; }
  saveJSON(KEYS.draft, prompt);
  if (!hasChat()) { toast('无 sepzok.reply.chat，未发送', 'error'); return; }
  messages.push({ role: 'user', content: prompt });
  saveJSON(KEYS.messages, messages);
  byId('prompt').value = '';
  saveJSON(KEYS.draft, '');
  renderMessages(messages);
  var pending = document.createElement('div');
  pending.className = 'bubble assistant is-pending';
  pending.textContent = '正在回答…';
  byId('messages').appendChild(pending);
  byId('empty').hidden = true;
  byId('messages').scrollTop = byId('messages').scrollHeight;
  byId('btn-send').disabled = true;
  toast('请求中…', 'busy');
  try {
    var result = await sepzok.reply.chat({ messages: [{ role: 'user', content: prompt }] });
    var data = (result && result.result && result.result.data) || (result && result.data) || result;
    var text = data && data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content;
    pending.remove();
    if (typeof text === 'string' && text.trim()) {
      messages.push({ role: 'assistant', content: text.trim() });
      saveJSON(KEYS.messages, messages);
      renderMessages(messages);
      toast('已收到答复', 'ok');
    } else {
      messages.push({ role: 'assistant', content: '本机模型返回为空或无法解析。' });
      saveJSON(KEYS.messages, messages);
      renderMessages(messages);
      toast('返回为空', 'error');
    }
  } catch (e) {
    pending.remove();
    var err = e instanceof Error ? e.message : String(e);
    messages.push({ role: 'assistant', content: '出错：' + err });
    saveJSON(KEYS.messages, messages);
    renderMessages(messages);
    toast(err, 'error');
  } finally {
    byId('btn-send').disabled = false;
  }
};
`,"reply-provider-ui.js":`/**
 * Shared model switcher for on-device short reply demos.
 * Requires sepzok.reply.getProviders / selectProvider / onProvidersChange.
 * Do not call sepzok.ai from this file.
 */
(function (global) {
  function byId(id) {
    return document.getElementById(id);
  }

  function renderProviders(view, toast) {
    var row = byId('provider-row');
    var hint = byId('provider-hint');
    if (!row) return;
    row.textContent = '';
    if (!view || !Array.isArray(view.options) || !view.options.length) return;
    view.options.forEach(function (opt) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'provider-chip' + (view.selectedId === opt.id ? ' is-active' : '');
      if (!opt.ready) btn.classList.add('is-muted');
      btn.setAttribute('role', 'tab');
      btn.setAttribute('aria-selected', view.selectedId === opt.id ? 'true' : 'false');
      btn.textContent = opt.label;
      btn.addEventListener('click', function () {
        void selectProvider(opt, toast);
      });
      row.appendChild(btn);
    });
    var selected = null;
    for (var i = 0; i < view.options.length; i += 1) {
      if (view.options[i].id === view.selectedId) selected = view.options[i];
    }
    if (hint) {
      if (selected && !selected.ready && selected.hint) {
        hint.textContent = selected.hint;
        hint.hidden = false;
      } else {
        hint.hidden = true;
        hint.textContent = '';
      }
    }
  }

  function hasProviderBridge() {
    return typeof sepzok !== 'undefined' && sepzok.reply &&
      typeof sepzok.reply.getProviders === 'function' &&
      typeof sepzok.reply.selectProvider === 'function';
  }

  async function refreshProviders(toast) {
    if (!hasProviderBridge()) return;
    try {
      renderProviders(await sepzok.reply.getProviders(), toast);
    } catch (err) {
      var hint = byId('provider-hint');
      if (hint) {
        hint.textContent = err && err.message ? err.message : '无法读取本机模型列表';
        hint.hidden = false;
      }
    }
  }

  async function selectProvider(opt, toast) {
    if (!hasProviderBridge()) return;
    try {
      var view = await sepzok.reply.selectProvider(opt.id);
      renderProviders(view, toast);
      if (toast) toast('已切换为「' + opt.label + '」', 'ok');
    } catch (err) {
      if (toast) toast(err && err.message ? err.message : '切换失败', 'error');
    }
  }

  global.installReplyProviderSwitcher = function (toast) {
    void refreshProviders(toast);
    if (typeof sepzok !== 'undefined' && sepzok.reply &&
      typeof sepzok.reply.onProvidersChange === 'function') {
      sepzok.reply.onProvidersChange(function () {
        void refreshProviders(toast);
      });
    }
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'visible') {
        void refreshProviders(toast);
      }
    });
  };
})(typeof window !== 'undefined' ? window : globalThis);
`,"styles.css":`/* Hallmark · pre-emit critique: P5 H5 E5 S5 R4 V5
 * macrostructure: Compact on-device desk · tone: warm moss · genre: product-minimal
 * theme: Moss Desk · paper: dry-leaf · display: geometric-sans · accent: moss
 * audience: people asking a phone-local model · use: sepzok.reply.chat oneshot product
 */
:root {
  --color-bg: oklch(96% 0.028 95);
  --color-bg-2: oklch(92% 0.038 90);
  --color-ink: oklch(24% 0.045 95);
  --color-muted: oklch(46% 0.03 95);
  --color-line: oklch(84% 0.03 95);
  --color-accent: oklch(42% 0.12 95);
  --color-accent-ink: oklch(99% 0.01 95);
  --color-accent-soft: oklch(93% 0.05 95);
  --color-surface: oklch(99% 0.01 95);
  --color-input: oklch(98% 0.012 95);
  --color-chip: oklch(94% 0.03 95);
  --color-user: oklch(42% 0.12 95);
  --color-assistant: oklch(96% 0.02 95);
  --color-warn: oklch(48% 0.1 70);
  --color-warn-soft: oklch(95% 0.04 85);
  --color-danger: oklch(48% 0.14 25);
  --color-danger-soft: oklch(95% 0.03 25);
  --color-ok: oklch(42% 0.1 160);
  --color-ok-soft: oklch(95% 0.03 160);
  --color-shadow: oklch(24% 0.05 95 / 0.1);

  --space-md: 16px; --space-lg: 24px;
  --radius-sm: 10px; --radius-md: 14px; --radius-lg: 22px; --radius-pill: 999px;
  --touch: 44px; --vvh: 100dvh; --vv-offset-top: 0px;
  --ease: cubic-bezier(0.22, 1, 0.36, 1); --dur-fast: 150ms; --dur-mid: 280ms;
  --font-display: "Avenir Next", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif;
  --font-body: "Avenir Next", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif;
}
html, body {
  background:
    radial-gradient(720px 360px at 90% -10%, var(--color-accent-soft), transparent 55%),
    linear-gradient(165deg, var(--color-bg), var(--color-bg-2));
}

*,*::before,*::after{box-sizing:border-box}
html,body{margin:0;min-height:100%;overflow-x:clip;color:var(--color-ink);font-family:var(--font-body);font-size:16px;line-height:1.5;-webkit-tap-highlight-color:transparent}
button,input,textarea{font:inherit;color:inherit;appearance:none;-webkit-appearance:none}
button{border:0;background:none;cursor:pointer;padding:0}
input,textarea{width:100%;border:1px solid var(--color-line);border-radius:var(--radius-sm);padding:10px 14px;background:var(--color-input);min-height:var(--touch)}
textarea{resize:vertical;line-height:1.45}
input:focus-visible,textarea:focus-visible,button:focus-visible{outline:2px solid var(--color-accent);outline-offset:2px}
.app{min-height:var(--vvh);max-width:440px;margin:0 auto;padding:calc(var(--space-md) + var(--safe-t, env(safe-area-inset-top, 0px))) var(--space-md) calc(var(--space-lg) + env(safe-area-inset-bottom,0px));display:flex;flex-direction:column;gap:var(--space-md)}
.mast{display:grid;grid-template-columns:1fr auto;gap:var(--space-sm);align-items:start}
.brand{margin:0;font-family:var(--font-display);font-weight:750;font-size:clamp(1.65rem,5vw,2.1rem);letter-spacing:-0.03em;line-height:1.15}
.tagline{margin:4px 0 0;color:var(--color-muted);font-size:.9rem}
.pill{display:inline-flex;align-items:center;justify-content:center;min-height:32px;padding:0 12px;border-radius:var(--radius-pill);border:1px solid var(--color-line);background:var(--color-surface);font-size:.78rem;font-weight:650;color:var(--color-muted);white-space:nowrap;align-self:start}
.pill.is-ok{color:var(--color-ok);border-color:color-mix(in oklab,var(--color-ok) 35%,var(--color-line));background:var(--color-ok-soft)}
.pill.is-err{color:var(--color-danger);border-color:color-mix(in oklab,var(--color-danger) 35%,var(--color-line));background:var(--color-danger-soft)}
.banner{padding:12px 14px;border-radius:var(--radius-md);border:1px solid color-mix(in oklab,var(--color-warn) 40%,var(--color-line));background:var(--color-warn-soft);color:var(--color-warn);font-size:.9rem;animation:fade-up var(--dur-mid) var(--ease)}
.banner[hidden]{display:none!important}
.toast{position:sticky;top:calc(8px + var(--safe-t, env(safe-area-inset-top, 0px)));z-index:40;padding:12px 14px;border-radius:var(--radius-md);background:var(--color-ink);color:var(--color-accent-ink);font-size:.9rem;box-shadow:0 10px 28px var(--color-shadow);transition:opacity var(--dur-mid) var(--ease),transform var(--dur-mid) var(--ease)}
.toast[hidden]{display:none!important}
.toast.is-ok{background:var(--color-ok)}.toast.is-err{background:var(--color-danger)}.toast.is-busy{background:var(--color-accent)}
.stage{background:var(--color-surface);border:1px solid var(--color-line);border-radius:var(--radius-lg);box-shadow:0 1px 0 oklch(28% .03 40 / .03),0 14px 36px var(--color-shadow);padding:var(--space-lg) var(--space-md);animation:fade-up var(--dur-mid) var(--ease)}
.stage-kicker{margin:0 0 8px;font-size:.78rem;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:var(--color-accent)}
.field-label{display:block;margin:0 0 8px;font-size:.9rem;font-weight:650}
.chips{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:16px}
.chip{min-height:var(--touch);padding:0 16px;border-radius:var(--radius-pill);border:1px solid var(--color-line);background:var(--color-chip);font-weight:650;font-size:.92rem;transition:transform var(--dur-fast) var(--ease),background var(--dur-fast) var(--ease),border-color var(--dur-fast) var(--ease),color var(--dur-fast) var(--ease)}
.chip:hover{border-color:var(--color-accent)}.chip:active{transform:translateY(1px)}
.chip.is-active{background:var(--color-accent);border-color:var(--color-accent);color:var(--color-accent-ink)}
.btn{display:inline-flex;align-items:center;justify-content:center;min-height:var(--touch);padding:0 18px;border-radius:var(--radius-md);font-weight:700;transition:transform var(--dur-fast) var(--ease),opacity var(--dur-fast) var(--ease),background var(--dur-fast) var(--ease)}
.btn:active{transform:translateY(1px)}.btn:disabled{opacity:.45;cursor:not-allowed}
.btn-primary{background:var(--color-accent);color:var(--color-accent-ink)}
.btn-ghost{background:transparent;border:1px solid var(--color-line);color:var(--color-ink)}
.btn-danger{background:var(--color-danger-soft);color:var(--color-danger);border:1px solid color-mix(in oklab,var(--color-danger) 30%,var(--color-line))}
.btn-row{display:flex;flex-wrap:wrap;gap:8px}.btn-row .btn{flex:1 1 120px}
.empty{margin:0;padding:20px 12px;text-align:center;color:var(--color-muted);font-size:.92rem}
.empty[hidden]{display:none!important}
@keyframes fade-up{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:translateY(0)}}
@media (prefers-reduced-motion:reduce){*,*::before,*::after{animation-duration:.01ms!important;transition-duration:.01ms!important}}
.sr-only{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);border:0}
.colophon{margin:0;text-align:center;color:var(--color-muted);font-size:.78rem}
.chat-stage { display: flex; flex-direction: column; gap: 12px; flex: 1; min-height: 0; }
.messages {
  display: flex; flex-direction: column; gap: 10px;
  min-height: 220px; max-height: min(48vh, 420px);
  overflow-y: auto; padding: 4px 2px;
}
.bubble {
  max-width: 92%; padding: 12px 14px; border-radius: 16px;
  font-size: 0.95rem; line-height: 1.45;
  animation: fade-up var(--dur-mid) var(--ease);
  white-space: pre-wrap; word-break: break-word;
}
.bubble.user {
  align-self: flex-end; background: var(--color-user);
  color: var(--color-accent-ink); border-bottom-right-radius: 6px;
}
.bubble.assistant {
  align-self: flex-start; background: var(--color-assistant);
  border: 1px solid var(--color-line); border-bottom-left-radius: 6px;
}
.bubble.is-pending { opacity: 0.7; }
.bubble.streaming { border-style: dashed; }
.composer { display: flex; flex-direction: column; gap: 10px; }
.composer textarea { min-height: 72px; }
.provider-stage{display:flex;flex-direction:column;gap:8px}
.provider-kicker{margin:0;font-size:.78rem;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:var(--color-accent)}
.provider-row{display:flex;flex-wrap:wrap;gap:8px;align-items:start}
.provider-chip{min-height:var(--touch);padding:0 14px;border-radius:var(--radius-pill);border:1px solid var(--color-line);background:var(--color-chip);font-weight:650;font-size:.88rem;transition:transform var(--dur-fast) var(--ease),background var(--dur-fast) var(--ease),border-color var(--dur-fast) var(--ease),color var(--dur-fast) var(--ease)}
.provider-chip.is-active{background:var(--color-accent);border-color:var(--color-accent);color:var(--color-accent-ink)}
.provider-chip.is-muted{opacity:.55}
.provider-hint{margin:0;font-size:.85rem;color:var(--color-warn)}
.provider-hint[hidden],#provider-row:empty{display:none!important}
`},requestedCapabilities:[{connectionId:`sepzok-reply`,capabilities:[`chat_completions`],description:`本机短答 chat`}]},"demo-reply-chat-stream":{entry:`index.html`,files:{"index.html":`<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover, interactive-widget=resizes-content" />
  <meta name="color-scheme" content="light" />
  <title>本机流式聊</title>
  <link rel="stylesheet" href="./styles.css" />
</head>
<body>
  <div class="app" id="app">
    <header class="mast">
      <div class="mast-text">
        <p class="brand">本机流式聊</p>
        <p class="tagline">边写边出</p>
      </div>
      <span class="pill" id="conn-pill" aria-live="polite">检测中</span>
    </header>
    <div class="banner" id="api-banner" hidden></div>
    <div class="toast" id="toast" role="status" aria-live="polite" hidden></div>
    <section class="provider-stage">
      <p class="provider-kicker">本机模型</p>
      <div class="provider-row" id="provider-row" role="tablist" aria-label="本机模型"></div>
      <p class="provider-hint" id="provider-hint" hidden></p>
    </section>
    <section class="stage chat-stage">
      <p class="stage-kicker">流式</p>
      <div class="messages" id="messages" aria-live="polite"></div>
      <p class="empty" id="empty" hidden>还没有消息。发送后文字会逐段出现。</p>
      <p class="field-label" id="quick-label">快捷开场</p>
      <div class="chips" id="quick-chips" role="group" aria-labelledby="quick-label">
        <button type="button" class="chip" data-q="写三句轻松开场白">开场白</button>
        <button type="button" class="chip" data-q="用短句说明本机流式输出的好处">流式好处</button>
        <button type="button" class="chip" data-q="给一个 30 秒的番茄钟口令">番茄口令</button>
      </div>
      <div class="composer">
        <label class="sr-only" for="prompt">问题</label>
        <textarea id="prompt" rows="2" maxlength="800" placeholder="说点什么，看它边写边出…" autocomplete="off"></textarea>
        <div class="btn-row">
          <button type="button" class="btn btn-primary" id="btn-send">发送</button>
          <button type="button" class="btn btn-danger" id="btn-stop" hidden>停止</button>
          <button type="button" class="btn btn-ghost" id="btn-clear">清空</button>
        </div>
      </div>
    </section>
    <footer class="colophon">本机流式聊 · 生成中可停止 · 勿硬编码密钥</footer>
  </div>
  <script src="./reply-provider-ui.js"><\/script>
  <script src="./main.js"><\/script>
</body>
</html>
`,"main.js":`/**
 * 本机流式聊 — commercial demo: sepzok.reply.chatStream
 * storage: sepzap-demo-reply-chat-stream-
 */
const PREFIX = 'sepzap-demo-reply-chat-stream-';
const KEYS = { messages: PREFIX + 'messages', draft: PREFIX + 'draft', seeded: PREFIX + 'seeded' };

const SEED = [
  { role: 'user', content: '写三句轻松开场白' },
  { role: 'assistant', content: '你好，我在这台手机里。\\n先说一件小事也行。\\n文字会一点点冒出来——不用等整段。' }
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

var handle = null;
function hasStream() {
  return typeof sepzok !== 'undefined' && sepzok.reply && typeof sepzok.reply.chatStream === 'function';
}
function hasProviderBridge() {
  return typeof sepzok !== 'undefined' && sepzok.reply &&
    typeof sepzok.reply.getProviders === 'function';
}
function selectedSlmProvider(view) {
  if (!view || !Array.isArray(view.options)) return null;
  for (var i = 0; i < view.options.length; i += 1) {
    if (view.options[i].id === view.selectedId) return view.options[i];
  }
  return null;
}
async function refreshStreamReadiness() {
  var pill = byId('conn-pill');
  if (!pill) return;
  pill.classList.remove('is-ok', 'is-err');
  if (!hasStream()) {
    showBanner('当前环境无 sepzok.reply.chatStream。请在安装版设置 → 本机模型下载并加载。');
    pill.textContent = '未连接';
    pill.classList.add('is-err');
    return;
  }
  if (!hasProviderBridge()) {
    showBanner('');
    pill.textContent = '已连接';
    pill.classList.add('is-ok');
    return;
  }
  try {
    var view = await sepzok.reply.getProviders();
    var selected = selectedSlmProvider(view);
    if (selected && !selected.ready) {
      pill.textContent = '未就绪';
      pill.classList.add('is-err');
      showBanner(selected.hint || '本机模型未就绪。请到设置 → 本机模型下载并加载。');
      return;
    }
    showBanner('');
    pill.textContent = '已连接';
    pill.classList.add('is-ok');
  } catch (err) {
    pill.textContent = '未连接';
    pill.classList.add('is-err');
    showBanner(err && err.message ? err.message : '无法读取本机模型状态');
  }
}
function ensureSeed() {
  if (loadJSON(KEYS.seeded, false)) return loadJSON(KEYS.messages, []);
  var msgs = SEED.slice();
  saveJSON(KEYS.messages, msgs);
  saveJSON(KEYS.seeded, true);
  return msgs;
}
function renderMessages(list) {
  var box = byId('messages');
  var empty = byId('empty');
  box.textContent = '';
  if (!list.length) { empty.hidden = false; return; }
  empty.hidden = true;
  list.forEach(function (m) {
    var el = document.createElement('div');
    el.className = 'bubble ' + (m.role === 'user' ? 'user' : 'assistant');
    el.textContent = m.content;
    box.appendChild(el);
  });
  box.scrollTop = box.scrollHeight;
}
function setStreamingUI(on) {
  byId('btn-send').disabled = on;
  byId('btn-stop').hidden = !on;
  byId('btn-clear').disabled = on;
}
installKeyboardAssist();
var messages = ensureSeed();
if (!Array.isArray(messages)) messages = SEED.slice();
renderMessages(messages);
byId('prompt').value = loadJSON(KEYS.draft, '') || '';
var pill = byId('conn-pill');
if (typeof installReplyProviderSwitcher === 'function') {
  installReplyProviderSwitcher(toast);
}
if (!hasStream()) {
  showBanner('当前环境无 sepzok.reply.chatStream。请在安装版设置 → 本机模型下载并加载。');
  pill.textContent = '未连接';
  pill.classList.add('is-err');
} else {
  void refreshStreamReadiness();
}
byId('quick-chips').addEventListener('click', function (e) {
  var btn = e.target.closest('.chip');
  if (!btn) return;
  document.querySelectorAll('#quick-chips .chip').forEach(function (c) { c.classList.remove('is-active'); });
  btn.classList.add('is-active');
  byId('prompt').value = btn.getAttribute('data-q') || '';
  saveJSON(KEYS.draft, byId('prompt').value);
});
byId('prompt').addEventListener('input', function () { saveJSON(KEYS.draft, byId('prompt').value); });
byId('btn-clear').onclick = function () {
  if (handle) return;
  if (!confirm('清空全部对话？')) return;
  messages = [];
  saveJSON(KEYS.messages, messages);
  saveJSON(KEYS.seeded, true);
  renderMessages(messages);
  toast('已清空', 'ok');
};
byId('btn-stop').onclick = function () {
  if (handle && typeof handle.cancel === 'function') {
    handle.cancel();
    handle = null;
    var last = byId('messages').querySelector('.bubble.assistant.streaming');
    if (last) {
      last.classList.remove('streaming');
      var text = last.textContent || '';
      if (text) {
        messages.push({ role: 'assistant', content: text + '\\n（已停止）' });
        saveJSON(KEYS.messages, messages);
      }
    }
    setStreamingUI(false);
    toast('已停止生成', 'error');
  }
};
byId('btn-send').onclick = function () {
  var prompt = byId('prompt').value.trim();
  if (!prompt) { toast('请先输入内容', 'error'); return; }
  saveJSON(KEYS.draft, prompt);
  if (!hasStream()) { toast('无 chatStream，未发送', 'error'); return; }
  if (handle && typeof handle.cancel === 'function') handle.cancel();
  messages.push({ role: 'user', content: prompt });
  saveJSON(KEYS.messages, messages);
  byId('prompt').value = '';
  saveJSON(KEYS.draft, '');
  renderMessages(messages);
  var assistant = document.createElement('div');
  assistant.className = 'bubble assistant streaming';
  assistant.textContent = '';
  byId('messages').appendChild(assistant);
  byId('empty').hidden = true;
  setStreamingUI(true);
  toast('流式生成中…', 'busy');
  handle = sepzok.reply.chatStream({
    messages: [{ role: 'user', content: prompt }],
    onDelta: function (t) {
      assistant.textContent += t;
      byId('messages').scrollTop = byId('messages').scrollHeight;
    },
    onDone: function (p) {
      assistant.classList.remove('streaming');
      var text = ((p && p.text) || assistant.textContent || '').trim();
      if (text) {
        messages.push({ role: 'assistant', content: text });
        saveJSON(KEYS.messages, messages);
      }
      handle = null;
      setStreamingUI(false);
      toast('完成 ' + text.length + ' 字', 'ok');
    },
    onError: function (e) {
      assistant.classList.remove('streaming');
      var err = e || '流式错误';
      if (!assistant.textContent) assistant.textContent = '出错：' + err;
      else {
        messages.push({ role: 'assistant', content: assistant.textContent });
        saveJSON(KEYS.messages, messages);
      }
      handle = null;
      setStreamingUI(false);
      toast(String(err), 'error');
    }
  });
};
`,"reply-provider-ui.js":`/**
 * Shared model switcher for on-device short reply demos.
 * Requires sepzok.reply.getProviders / selectProvider / onProvidersChange.
 * Do not call sepzok.ai from this file.
 */
(function (global) {
  function byId(id) {
    return document.getElementById(id);
  }

  function renderProviders(view, toast) {
    var row = byId('provider-row');
    var hint = byId('provider-hint');
    if (!row) return;
    row.textContent = '';
    if (!view || !Array.isArray(view.options) || !view.options.length) return;
    view.options.forEach(function (opt) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'provider-chip' + (view.selectedId === opt.id ? ' is-active' : '');
      if (!opt.ready) btn.classList.add('is-muted');
      btn.setAttribute('role', 'tab');
      btn.setAttribute('aria-selected', view.selectedId === opt.id ? 'true' : 'false');
      btn.textContent = opt.label;
      btn.addEventListener('click', function () {
        void selectProvider(opt, toast);
      });
      row.appendChild(btn);
    });
    var selected = null;
    for (var i = 0; i < view.options.length; i += 1) {
      if (view.options[i].id === view.selectedId) selected = view.options[i];
    }
    if (hint) {
      if (selected && !selected.ready && selected.hint) {
        hint.textContent = selected.hint;
        hint.hidden = false;
      } else {
        hint.hidden = true;
        hint.textContent = '';
      }
    }
  }

  function hasProviderBridge() {
    return typeof sepzok !== 'undefined' && sepzok.reply &&
      typeof sepzok.reply.getProviders === 'function' &&
      typeof sepzok.reply.selectProvider === 'function';
  }

  async function refreshProviders(toast) {
    if (!hasProviderBridge()) return;
    try {
      renderProviders(await sepzok.reply.getProviders(), toast);
    } catch (err) {
      var hint = byId('provider-hint');
      if (hint) {
        hint.textContent = err && err.message ? err.message : '无法读取本机模型列表';
        hint.hidden = false;
      }
    }
  }

  async function selectProvider(opt, toast) {
    if (!hasProviderBridge()) return;
    try {
      var view = await sepzok.reply.selectProvider(opt.id);
      renderProviders(view, toast);
      if (toast) toast('已切换为「' + opt.label + '」', 'ok');
    } catch (err) {
      if (toast) toast(err && err.message ? err.message : '切换失败', 'error');
    }
  }

  global.installReplyProviderSwitcher = function (toast) {
    void refreshProviders(toast);
    if (typeof sepzok !== 'undefined' && sepzok.reply &&
      typeof sepzok.reply.onProvidersChange === 'function') {
      sepzok.reply.onProvidersChange(function () {
        void refreshProviders(toast);
      });
    }
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'visible') {
        void refreshProviders(toast);
      }
    });
  };
})(typeof window !== 'undefined' ? window : globalThis);
`,"styles.css":`/* Hallmark · pre-emit critique: P5 H5 E5 S5 R4 V5
 * macrostructure: Compact on-device desk · tone: warm moss · genre: product-minimal
 * theme: Moss Desk · paper: dry-leaf · display: geometric-sans · accent: moss
 * audience: people asking a phone-local model · use: sepzok.reply.chat oneshot product
 */
:root {
  --color-bg: oklch(96% 0.028 95);
  --color-bg-2: oklch(92% 0.038 90);
  --color-ink: oklch(24% 0.045 95);
  --color-muted: oklch(46% 0.03 95);
  --color-line: oklch(84% 0.03 95);
  --color-accent: oklch(42% 0.12 95);
  --color-accent-ink: oklch(99% 0.01 95);
  --color-accent-soft: oklch(93% 0.05 95);
  --color-surface: oklch(99% 0.01 95);
  --color-input: oklch(98% 0.012 95);
  --color-chip: oklch(94% 0.03 95);
  --color-user: oklch(42% 0.12 95);
  --color-assistant: oklch(96% 0.02 95);
  --color-warn: oklch(48% 0.1 70);
  --color-warn-soft: oklch(95% 0.04 85);
  --color-danger: oklch(48% 0.14 25);
  --color-danger-soft: oklch(95% 0.03 25);
  --color-ok: oklch(42% 0.1 160);
  --color-ok-soft: oklch(95% 0.03 160);
  --color-shadow: oklch(24% 0.05 95 / 0.1);

  --space-md: 16px; --space-lg: 24px;
  --radius-sm: 10px; --radius-md: 14px; --radius-lg: 22px; --radius-pill: 999px;
  --touch: 44px; --vvh: 100dvh; --vv-offset-top: 0px;
  --ease: cubic-bezier(0.22, 1, 0.36, 1); --dur-fast: 150ms; --dur-mid: 280ms;
  --font-display: "Avenir Next", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif;
  --font-body: "Avenir Next", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif;
}
html, body {
  background:
    radial-gradient(720px 360px at 90% -10%, var(--color-accent-soft), transparent 55%),
    linear-gradient(165deg, var(--color-bg), var(--color-bg-2));
}

*,*::before,*::after{box-sizing:border-box}
html,body{margin:0;min-height:100%;overflow-x:clip;color:var(--color-ink);font-family:var(--font-body);font-size:16px;line-height:1.5;-webkit-tap-highlight-color:transparent}
button,input,textarea{font:inherit;color:inherit;appearance:none;-webkit-appearance:none}
button{border:0;background:none;cursor:pointer;padding:0}
input,textarea{width:100%;border:1px solid var(--color-line);border-radius:var(--radius-sm);padding:10px 14px;background:var(--color-input);min-height:var(--touch)}
textarea{resize:vertical;line-height:1.45}
input:focus-visible,textarea:focus-visible,button:focus-visible{outline:2px solid var(--color-accent);outline-offset:2px}
.app{min-height:var(--vvh);max-width:440px;margin:0 auto;padding:calc(var(--space-md) + var(--safe-t, env(safe-area-inset-top, 0px))) var(--space-md) calc(var(--space-lg) + env(safe-area-inset-bottom,0px));display:flex;flex-direction:column;gap:var(--space-md)}
.mast{display:grid;grid-template-columns:1fr auto;gap:var(--space-sm);align-items:start}
.brand{margin:0;font-family:var(--font-display);font-weight:750;font-size:clamp(1.65rem,5vw,2.1rem);letter-spacing:-0.03em;line-height:1.15}
.tagline{margin:4px 0 0;color:var(--color-muted);font-size:.9rem}
.pill{display:inline-flex;align-items:center;justify-content:center;min-height:32px;padding:0 12px;border-radius:var(--radius-pill);border:1px solid var(--color-line);background:var(--color-surface);font-size:.78rem;font-weight:650;color:var(--color-muted);white-space:nowrap;align-self:start}
.pill.is-ok{color:var(--color-ok);border-color:color-mix(in oklab,var(--color-ok) 35%,var(--color-line));background:var(--color-ok-soft)}
.pill.is-err{color:var(--color-danger);border-color:color-mix(in oklab,var(--color-danger) 35%,var(--color-line));background:var(--color-danger-soft)}
.banner{padding:12px 14px;border-radius:var(--radius-md);border:1px solid color-mix(in oklab,var(--color-warn) 40%,var(--color-line));background:var(--color-warn-soft);color:var(--color-warn);font-size:.9rem;animation:fade-up var(--dur-mid) var(--ease)}
.banner[hidden]{display:none!important}
.toast{position:sticky;top:calc(8px + var(--safe-t, env(safe-area-inset-top, 0px)));z-index:40;padding:12px 14px;border-radius:var(--radius-md);background:var(--color-ink);color:var(--color-accent-ink);font-size:.9rem;box-shadow:0 10px 28px var(--color-shadow);transition:opacity var(--dur-mid) var(--ease),transform var(--dur-mid) var(--ease)}
.toast[hidden]{display:none!important}
.toast.is-ok{background:var(--color-ok)}.toast.is-err{background:var(--color-danger)}.toast.is-busy{background:var(--color-accent)}
.stage{background:var(--color-surface);border:1px solid var(--color-line);border-radius:var(--radius-lg);box-shadow:0 1px 0 oklch(28% .03 40 / .03),0 14px 36px var(--color-shadow);padding:var(--space-lg) var(--space-md);animation:fade-up var(--dur-mid) var(--ease)}
.stage-kicker{margin:0 0 8px;font-size:.78rem;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:var(--color-accent)}
.field-label{display:block;margin:0 0 8px;font-size:.9rem;font-weight:650}
.chips{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:16px}
.chip{min-height:var(--touch);padding:0 16px;border-radius:var(--radius-pill);border:1px solid var(--color-line);background:var(--color-chip);font-weight:650;font-size:.92rem;transition:transform var(--dur-fast) var(--ease),background var(--dur-fast) var(--ease),border-color var(--dur-fast) var(--ease),color var(--dur-fast) var(--ease)}
.chip:hover{border-color:var(--color-accent)}.chip:active{transform:translateY(1px)}
.chip.is-active{background:var(--color-accent);border-color:var(--color-accent);color:var(--color-accent-ink)}
.btn{display:inline-flex;align-items:center;justify-content:center;min-height:var(--touch);padding:0 18px;border-radius:var(--radius-md);font-weight:700;transition:transform var(--dur-fast) var(--ease),opacity var(--dur-fast) var(--ease),background var(--dur-fast) var(--ease)}
.btn:active{transform:translateY(1px)}.btn:disabled{opacity:.45;cursor:not-allowed}
.btn-primary{background:var(--color-accent);color:var(--color-accent-ink)}
.btn-ghost{background:transparent;border:1px solid var(--color-line);color:var(--color-ink)}
.btn-danger{background:var(--color-danger-soft);color:var(--color-danger);border:1px solid color-mix(in oklab,var(--color-danger) 30%,var(--color-line))}
.btn-row{display:flex;flex-wrap:wrap;gap:8px}.btn-row .btn{flex:1 1 120px}
.empty{margin:0;padding:20px 12px;text-align:center;color:var(--color-muted);font-size:.92rem}
.empty[hidden]{display:none!important}
@keyframes fade-up{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:translateY(0)}}
@media (prefers-reduced-motion:reduce){*,*::before,*::after{animation-duration:.01ms!important;transition-duration:.01ms!important}}
.sr-only{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);border:0}
.colophon{margin:0;text-align:center;color:var(--color-muted);font-size:.78rem}
.chat-stage { display: flex; flex-direction: column; gap: 12px; flex: 1; min-height: 0; }
.messages {
  display: flex; flex-direction: column; gap: 10px;
  min-height: 220px; max-height: min(48vh, 420px);
  overflow-y: auto; padding: 4px 2px;
}
.bubble {
  max-width: 92%; padding: 12px 14px; border-radius: 16px;
  font-size: 0.95rem; line-height: 1.45;
  animation: fade-up var(--dur-mid) var(--ease);
  white-space: pre-wrap; word-break: break-word;
}
.bubble.user {
  align-self: flex-end; background: var(--color-user);
  color: var(--color-accent-ink); border-bottom-right-radius: 6px;
}
.bubble.assistant {
  align-self: flex-start; background: var(--color-assistant);
  border: 1px solid var(--color-line); border-bottom-left-radius: 6px;
}
.bubble.is-pending { opacity: 0.7; }
.bubble.streaming { border-style: dashed; }
.composer { display: flex; flex-direction: column; gap: 10px; }
.composer textarea { min-height: 72px; }
.provider-stage{display:flex;flex-direction:column;gap:8px}
.provider-kicker{margin:0;font-size:.78rem;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:var(--color-accent)}
.provider-row{display:flex;flex-wrap:wrap;gap:8px;align-items:start}
.provider-chip{min-height:var(--touch);padding:0 14px;border-radius:var(--radius-pill);border:1px solid var(--color-line);background:var(--color-chip);font-weight:650;font-size:.88rem;transition:transform var(--dur-fast) var(--ease),background var(--dur-fast) var(--ease),border-color var(--dur-fast) var(--ease),color var(--dur-fast) var(--ease)}
.provider-chip.is-active{background:var(--color-accent);border-color:var(--color-accent);color:var(--color-accent-ink)}
.provider-chip.is-muted{opacity:.55}
.provider-hint{margin:0;font-size:.85rem;color:var(--color-warn)}
.provider-hint[hidden],#provider-row:empty{display:none!important}
`},requestedCapabilities:[{connectionId:`sepzok-reply`,capabilities:[`chat_completions`],description:`本机短答 chat`}]},"demo-scan-dispatch":{entry:`index.html`,files:{"index.html":`<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover, interactive-widget=resizes-content" />
  <meta name="color-scheme" content="light" />
  <title>扫码打开</title>
  <link rel="stylesheet" href="./styles.css" />
</head>
<body>
  <div class="app" id="app">
    <header class="mast">
      <div>
        <p class="brand">扫码打开</p>
        <p class="tagline">首页扫 demosc: 开头的码</p>
      </div>
      <span class="pill" id="cap-pill">检测中</span>
    </header>
    <div class="banner" id="api-banner" hidden></div>
    <div class="toast" id="toast" role="status" aria-live="polite" hidden></div>
    <section class="stage">
      <p class="stage-kicker">扫到的内容</p>
      <h1 class="stage-title">带过来的内容</h1>
      <p class="stage-lead">设置里没有单独一项。先打开或添加一次本演示，再回首页扫 demosc:后面写内容。投屏和口信那些码仍由宿主先认。</p>
      <label class="field-label" for="scan-payload">码里的字</label>
      <textarea id="scan-payload" rows="4" maxlength="400" autocomplete="off"></textarea>
    </section>
    <footer class="colophon">扫码打开 · 数据只在本机</footer>
  </div>
  <script src="./main.js"><\/script>
</body>
</html>
`,"main.js":`/**
 * 扫码打开 — sepzok.scan.consume + acceptScan prefixes demosc:
 * storage: sepzap-demo-scan-dispatch-
 */
var PREFIX = 'sepzap-demo-scan-dispatch-'
var KEYS = { last: PREFIX + 'last' }

function byId(id) { return document.getElementById(id) }
function loadJSON(key, fallback) {
  try {
    var raw = localStorage.getItem(key)
    if (raw == null) return fallback
    return JSON.parse(raw)
  } catch (e) { return fallback }
}
function saveJSON(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
    return true
  } catch (e) { return false }
}
var toastTimer = null
function toast(msg, kind) {
  var el = byId('toast')
  if (!el) return
  el.hidden = !msg
  el.textContent = msg || ''
  el.classList.remove('is-ok', 'is-err')
  if (kind === 'ok') el.classList.add('is-ok')
  else if (kind === 'error') el.classList.add('is-err')
  if (toastTimer) clearTimeout(toastTimer)
  if (msg) toastTimer = setTimeout(function () { el.hidden = true }, 2400)
}
function showBanner(msg) {
  var el = byId('api-banner')
  if (!el) return
  el.hidden = !msg
  el.textContent = msg || ''
}
function hasScan() {
  return typeof sepzok !== 'undefined' && sepzok.scan && typeof sepzok.scan.consume === 'function'
}

var field = byId('scan-payload')
field.value = loadJSON(KEYS.last, '') || ''
field.addEventListener('input', function () { saveJSON(KEYS.last, field.value) })

var pill = byId('cap-pill')
if (!hasScan()) {
  showBanner('当前环境无法读取扫码。用安装版打开，再回首页扫 demosc: 开头的码。')
  pill.textContent = '未就绪'
  pill.classList.add('is-err')
} else {
  pill.textContent = '可接收'
  pill.classList.add('is-ok')
  sepzok.scan.consume().then(function (pending) {
    if (!pending || !pending.rawValue) {
      showBanner('不是扫码进来的。先打开本页一次，再回首页扫 demosc:你好。')
      return
    }
    field.value = pending.rawValue
    saveJSON(KEYS.last, pending.rawValue)
    toast('已带上扫到的内容', 'ok')
  }).catch(function (err) {
    toast((err && err.message) || '读码失败', 'error')
  })
}
`,"styles.css":`/* Hallmark · pre-emit critique: P4 H4 E4 S4 R4 V4
 * macrostructure: Stamp slip
 * theme: Postmark indigo
 */
:root {
  --color-bg: oklch(96% 0.025 265);
  --color-bg-2: oklch(92% 0.035 260);
  --color-ink: oklch(24% 0.05 265);
  --color-muted: oklch(46% 0.03 265);
  --color-line: oklch(84% 0.03 260);
  --color-accent: oklch(42% 0.14 265);
  --color-accent-ink: oklch(99% 0.01 265);
  --color-surface: oklch(99% 0.01 265);
  --color-input: oklch(98% 0.012 265);
  --color-warn: oklch(48% 0.1 70);
  --color-warn-soft: oklch(95% 0.04 85);
  --color-danger: oklch(48% 0.14 25);
  --color-ok: oklch(42% 0.1 160);
  --color-ok-soft: oklch(95% 0.03 160);
  --color-shadow: oklch(24% 0.05 265 / 0.1);
  --space-md: 16px; --space-lg: 24px;
  --radius-md: 14px; --radius-lg: 8px; --radius-pill: 999px;
  --touch: 44px; --vvh: 100dvh;
  --font-display: "Avenir Next Condensed", "PingFang SC", sans-serif;
  --font-body: "Avenir Next", "PingFang SC", sans-serif;
}
*,*::before,*::after{box-sizing:border-box}
html,body{margin:0;min-height:100%;overflow-x:clip;color:var(--color-ink);font-family:var(--font-body);font-size:16px;line-height:1.5;background:radial-gradient(circle at 88% 8%,oklch(93% 0.04 265),transparent 42%),linear-gradient(180deg,var(--color-bg),var(--color-bg-2));-webkit-tap-highlight-color:transparent}
button,textarea{font:inherit;color:inherit;appearance:none;-webkit-appearance:none}
textarea{width:100%;border:1px dashed var(--color-accent);border-radius:var(--radius-md);padding:10px 14px;background:var(--color-input);min-height:var(--touch);resize:vertical}
textarea:focus-visible{outline:2px solid var(--color-accent);outline-offset:2px}
.app{min-height:var(--vvh);max-width:440px;margin:0 auto;padding:calc(var(--space-md) + var(--safe-t, env(safe-area-inset-top, 0px))) var(--space-md) calc(var(--space-lg) + env(safe-area-inset-bottom,0px));display:flex;flex-direction:column;gap:var(--space-md)}
.mast{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:12px;align-items:start}
.brand{margin:0;font-family:var(--font-display);font-weight:750;font-size:clamp(1.55rem,5vw,2rem);letter-spacing:-.03em;line-height:1.15;font-style:normal;overflow-wrap:anywhere;min-width:0}
.tagline{margin:4px 0 0;color:var(--color-muted);font-size:.9rem}
.pill{display:inline-flex;align-items:center;min-height:32px;padding:0 12px;border-radius:var(--radius-pill);border:1px solid var(--color-line);background:var(--color-surface);font-size:.78rem;font-weight:650;align-self:start}
.pill.is-ok{color:var(--color-ok);background:var(--color-ok-soft)}
.pill.is-err{color:var(--color-danger)}
.banner{padding:12px 14px;border-radius:var(--radius-md);border:1px solid color-mix(in oklab,var(--color-warn) 40%,var(--color-line));background:var(--color-warn-soft);color:var(--color-warn);font-size:.9rem}
.banner[hidden],.toast[hidden]{display:none!important}
.toast{position:sticky;top:calc(8px + var(--safe-t, env(safe-area-inset-top, 0px)));z-index:40;padding:12px 14px;border-radius:var(--radius-md);background:var(--color-ink);color:var(--color-accent-ink)}
.toast.is-ok{background:var(--color-ok)}.toast.is-err{background:var(--color-danger)}
.stage{background:var(--color-surface);border:1px solid var(--color-line);border-radius:var(--radius-lg);padding:var(--space-lg) var(--space-md);box-shadow:0 14px 36px var(--color-shadow)}
.stage-kicker{margin:0 0 8px;font-size:.78rem;font-weight:700;letter-spacing:.12em;text-transform:uppercase;color:var(--color-accent)}
.stage-title{margin:0;font-family:var(--font-display);font-weight:750;font-size:clamp(1.25rem,4vw,1.55rem);font-style:normal}
.stage-lead{margin:8px 0 16px;color:var(--color-muted);font-size:.9rem}
.field-label{display:block;margin:0 0 8px;font-weight:650}
.colophon{margin:0;text-align:center;color:var(--color-muted);font-size:.78rem}
`},acceptScan:{prefixes:[`demosc:`]}},"demo-session-data":{entry:`index.html`,files:{"index.html":`<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover, interactive-widget=resizes-content" />
  <meta name="color-scheme" content="light" />
  <title>会话数据</title>
  <link rel="stylesheet" href="./styles.css" />
</head>
<body>
  <div class="app" id="app">
    <header class="mast">
      <div>
        <p class="brand">会话数据</p>
        <p class="tagline">打开空间，列出或记下一条笔记</p>
      </div>
      <span class="pill" id="cap-pill">检测中</span>
    </header>
    <div class="banner" id="api-banner" hidden></div>
    <div class="toast" id="toast" role="status" aria-live="polite" hidden></div>
    <section class="stage">
      <p class="stage-kicker">空间</p>
      <h1 class="stage-title">打开会话数据</h1>
      <p class="stage-lead">点打开后选择设备与空间。本机或已允许分享的我的设备都可以。</p>
      <div class="btn-row">
        <button type="button" class="btn btn-primary" id="btn-open" data-testid="session-data-demo-open">打开</button>
        <button type="button" class="btn btn-ghost" id="btn-close" data-testid="session-data-demo-close" disabled>关闭</button>
      </div>
      <p class="meta" id="space-meta" data-testid="session-data-demo-meta">还没有打开。</p>
    </section>
    <section class="stage">
      <p class="stage-kicker">查看</p>
      <h2 class="stage-title">笔记列表</h2>
      <button type="button" class="btn btn-ghost btn-block" id="btn-list" data-testid="session-data-demo-list" disabled>列出笔记</button>
      <ul class="list" id="note-list" data-testid="session-data-demo-notes" aria-live="polite">
        <li class="empty">打开空间后再列出。</li>
      </ul>
    </section>
    <section class="stage">
      <p class="stage-kicker">修改</p>
      <h2 class="stage-title">记一条</h2>
      <label class="field-label" for="note-name">标题</label>
      <input type="text" id="note-name" data-testid="session-data-demo-title" maxlength="80" autocomplete="off" placeholder="例如：晚饭采购" />
      <button type="button" class="btn btn-primary btn-block" id="btn-create" data-testid="session-data-demo-create" disabled>写入笔记</button>
    </section>
    <footer class="colophon">会话数据 · sepzok.session</footer>
  </div>
  <script src="./main.js"><\/script>
</body>
</html>
`,"main.js":`/**
 * 会话数据 — builtin demo: sepzok.session
 * storage: sepzap-demo-session-data-（本演示不落会话正文，只记本地草稿标题）
 */
var PREFIX = 'sepzap-demo-session-data-'
var KEYS = { draft: PREFIX + 'draft' }

function byId(id) {
  return document.getElementById(id)
}

function loadJSON(key, fallback) {
  try {
    var raw = localStorage.getItem(key)
    if (raw == null) return fallback
    return JSON.parse(raw)
  } catch (e) {
    return fallback
  }
}

function saveJSON(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
    return true
  } catch (e) {
    return false
  }
}

var toastTimer = null
function toast(msg, kind) {
  var el = byId('toast')
  if (!el) return
  el.hidden = !msg
  el.textContent = msg || ''
  el.classList.remove('is-ok', 'is-err')
  if (kind === 'ok') el.classList.add('is-ok')
  else if (kind === 'error') el.classList.add('is-err')
  if (toastTimer) clearTimeout(toastTimer)
  if (msg) toastTimer = setTimeout(function () {
    el.hidden = true
  }, 2800)
}

function showBanner(msg) {
  var el = byId('api-banner')
  if (!el) return
  el.hidden = !msg
  el.textContent = msg || ''
}

function hasSession() {
  return (
    typeof sepzok !== 'undefined' &&
    sepzok.session &&
    typeof sepzok.session.open === 'function' &&
    typeof sepzok.session.search === 'function' &&
    typeof sepzok.session.create === 'function'
  )
}

var opened = false
var draft = byId('note-name')
draft.value = loadJSON(KEYS.draft, '') || ''
draft.addEventListener('input', function () {
  saveJSON(KEYS.draft, draft.value)
})

var pill = byId('cap-pill')
if (!hasSession()) {
  showBanner('当前没有会话数据桥。用安装版或已接会话数据的宿主再试。')
  pill.textContent = '未就绪'
  pill.classList.add('is-err')
} else {
  pill.textContent = '可打开'
  pill.classList.add('is-ok')
}

function setOpened(next, meta) {
  opened = !!next
  byId('btn-open').disabled = opened
  byId('btn-close').disabled = !opened
  byId('btn-list').disabled = !opened
  byId('btn-create').disabled = !opened
  var el = byId('space-meta')
  if (!opened) {
    el.textContent = '还没有打开。'
    return
  }
  var parts = []
  if (meta && meta.deviceName) parts.push('设备「' + meta.deviceName + '」')
  if (meta && meta.spaceName) parts.push('空间「' + meta.spaceName + '」')
  if (meta && meta.write) parts.push('可修改')
  else parts.push('只读')
  el.textContent = parts.join(' · ') || '已打开。'
}

function noteRows(rows) {
  if (rows && Array.isArray(rows.records)) return rows.records
  if (rows && Array.isArray(rows.items)) return rows.items
  if (Array.isArray(rows)) return rows
  return []
}

function renderNotes(rows, preferName) {
  var list = byId('note-list')
  list.innerHTML = ''
  var items = noteRows(rows).slice()
  // Newest writes tend to land at the end of search pages; show latest first.
  items.reverse()
  var want = preferName ? String(preferName) : ''
  if (want) {
    var idx = -1
    for (var i = 0; i < items.length; i += 1) {
      var row = items[i]
      var vals =
        row && row.values && typeof row.values === 'object' ? row.values : row
      var label =
        (vals && (vals.name || vals.title || vals.subject)) ||
        (row && row.name) ||
        ''
      if (String(label) === want) {
        idx = i
        break
      }
    }
    // Pin only when search actually returned the row — never invent a fake line.
    if (idx > 0) {
      var hit = items.splice(idx, 1)[0]
      items.unshift(hit)
    }
  }
  if (!items.length) {
    var empty = document.createElement('li')
    empty.className = 'empty'
    empty.textContent = '这一空间还没有笔记。'
    list.appendChild(empty)
    return
  }
  items.slice(0, 40).forEach(function (row) {
    var li = document.createElement('li')
    var vals = row && row.values && typeof row.values === 'object' ? row.values : row
    var name =
      (vals && (vals.name || vals.title || vals.subject)) ||
      (row && (row.name || row.id)) ||
      '（无标题）'
    li.textContent = String(name)
    list.appendChild(li)
  })
  list.scrollTop = 0
}

byId('btn-open').addEventListener('click', function () {
  if (!hasSession()) {
    toast('当前无法打开会话数据', 'error')
    return
  }
  toast('正在打开…')
  sepzok.session
    .open({})
    .then(function (res) {
      if (!res || res.ok === false) {
        throw new Error('打开会话数据失败')
      }
      setOpened(true, res)
      toast('已打开', 'ok')
    })
    .catch(function (err) {
      setOpened(false)
      toast((err && err.message) || '打开失败', 'error')
    })
})

byId('btn-close').addEventListener('click', function () {
  if (!hasSession()) return
  sepzok.session
    .close()
    .catch(function () {})
    .then(function () {
      setOpened(false)
      renderNotes([])
      byId('note-list').innerHTML =
        '<li class="empty">打开空间后再列出。</li>'
      toast('已关闭', 'ok')
    })
})

byId('btn-list').addEventListener('click', function () {
  if (!hasSession() || !opened) {
    toast('请先打开空间', 'error')
    return
  }
  toast('正在列出…')
  sepzok.session
    .search({ model: 'note.note', limit: 40 })
    .then(function (rows) {
      renderNotes(rows)
      var total =
        rows && typeof rows.total === 'number'
          ? rows.total
          : noteRows(rows).length
      toast('共 ' + total + ' 条', 'ok')
    })
    .catch(function (err) {
      toast((err && err.message) || '列出失败', 'error')
    })
})

byId('btn-create').addEventListener('click', function () {
  if (!hasSession() || !opened) {
    toast('请先打开空间', 'error')
    return
  }
  var name = String(draft.value || '').trim()
  if (!name) {
    toast('先写一个标题', 'error')
    return
  }
  saveJSON(KEYS.draft, name)
  toast('正在写入…')
  sepzok.session
    .create({ model: 'note.note', values: { name: name } })
    .then(function () {
      toast('已写入', 'ok')
      return sepzok.session.search({ model: 'note.note', limit: 40 })
    })
    .then(function (rows) {
      if (!rows) return
      renderNotes(rows, name)
      var found = noteRows(rows).some(function (row) {
        var vals =
          row && row.values && typeof row.values === 'object' ? row.values : row
        var label =
          (vals && (vals.name || vals.title || vals.subject)) ||
          (row && row.name) ||
          ''
        return String(label) === name
      })
      if (!found) {
        toast('已写入，但列表里还没有这条', 'error')
      }
    })
    .catch(function (err) {
      toast((err && err.message) || '写入失败', 'error')
    })
})
`,"styles.css":`:root {
  --color-bg: #f4f6f8;
  --color-bg-2: #e8eef4;
  --color-ink: #1a2330;
  --color-muted: #5a6a7a;
  --color-line: #d0dae4;
  --color-accent: #2563a8;
  --color-accent-ink: #fff;
  --color-accent-soft: #dbeafe;
  --color-surface: #fff;
  --color-warn: #9a5b12;
  --color-warn-soft: #fff4e5;
  --color-danger: #b42318;
  --color-ok: #0f7a4d;
  --space-md: 16px;
  --space-lg: 24px;
  --radius-sm: 10px;
  --radius-md: 14px;
  --radius-pill: 999px;
  --touch: 44px;
  --vvh: 100dvh;
  --font: "Avenir Next", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif;
}
*, *::before, *::after { box-sizing: border-box; }
html, body {
  margin: 0;
  min-height: 100%;
  color: var(--color-ink);
  font-family: var(--font);
  font-size: 16px;
  line-height: 1.5;
  background: linear-gradient(170deg, var(--color-bg), var(--color-bg-2));
  -webkit-tap-highlight-color: transparent;
}
button {
  font: inherit;
  color: inherit;
  appearance: none;
  -webkit-appearance: none;
  border: 0;
  background: none;
  cursor: pointer;
  padding: 0;
}
button:focus-visible {
  outline: 2px solid var(--color-accent);
  outline-offset: 2px;
}
button:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}
.app {
  min-height: var(--vvh);
  max-width: 440px;
  margin: 0 auto;
  padding: calc(var(--space-md) + var(--safe-t, env(safe-area-inset-top, 0px))) var(--space-md)
    calc(var(--space-lg) + env(safe-area-inset-bottom, 0px));
  display: flex;
  flex-direction: column;
  gap: var(--space-md);
}
.mast {
  display: grid;
  grid-template-columns: 1fr auto;
  gap: 12px;
  align-items: start;
}
.brand {
  margin: 0;
  font-weight: 750;
  font-size: clamp(1.55rem, 5vw, 2rem);
  letter-spacing: -0.03em;
}
.tagline { margin: 4px 0 0; color: var(--color-muted); font-size: 0.95rem; }
.pill {
  align-self: start;
  padding: 6px 12px;
  border-radius: var(--radius-pill);
  background: var(--color-accent-soft);
  color: var(--color-accent);
  font-size: 0.8rem;
  font-weight: 600;
}
.pill.is-ok { background: #d1fae5; color: var(--color-ok); }
.pill.is-err { background: var(--color-warn-soft); color: var(--color-warn); }
.banner {
  padding: 12px 14px;
  border-radius: var(--radius-md);
  background: var(--color-warn-soft);
  color: var(--color-warn);
  font-size: 0.92rem;
}
.toast {
  position: fixed;
  left: 50%;
  bottom: calc(24px + env(safe-area-inset-bottom, 0px));
  transform: translateX(-50%);
  z-index: 20;
  max-width: min(92vw, 360px);
  padding: 10px 14px;
  border-radius: var(--radius-pill);
  background: var(--color-ink);
  color: #fff;
  font-size: 0.9rem;
}
.toast.is-ok { background: var(--color-ok); }
.toast.is-err { background: var(--color-danger); }
.stage {
  background: var(--color-surface);
  border: 1px solid var(--color-line);
  border-radius: var(--radius-md);
  padding: var(--space-md);
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.stage-kicker {
  margin: 0;
  font-size: 0.75rem;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  color: var(--color-muted);
  font-weight: 650;
}
.stage-title { margin: 0; font-size: 1.25rem; letter-spacing: -0.02em; }
.stage-lead { margin: 0; color: var(--color-muted); font-size: 0.95rem; }
.field-label {
  margin: 0;
  font-size: 0.85rem;
  font-weight: 600;
  color: var(--color-muted);
}
textarea, input[type="text"] {
  width: 100%;
  font: inherit;
  color: inherit;
  border: 1px solid var(--color-line);
  border-radius: var(--radius-sm);
  padding: 12px;
  background: #fafbfc;
  resize: vertical;
  min-height: var(--touch);
}
.btn {
  min-height: var(--touch);
  min-width: 7.5rem;
  padding: 0 16px;
  border-radius: var(--radius-pill);
  font-weight: 650;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}
.btn-primary {
  background: var(--color-accent);
  color: var(--color-accent-ink);
}
.btn-ghost {
  background: transparent;
  color: var(--color-accent);
  border: 1px solid var(--color-line);
}
.btn-block { width: 100%; }
.btn-row {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
}
.btn-row .btn { flex: 1 1 7.5rem; }
.meta {
  margin: 0;
  font-size: 0.9rem;
  color: var(--color-muted);
}
.list {
  margin: 0;
  padding: 0;
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.list li {
  padding: 10px 12px;
  border-radius: var(--radius-sm);
  background: #f5f8fb;
  border: 1px solid var(--color-line);
  font-size: 0.95rem;
}
.list .empty {
  color: var(--color-muted);
  border-style: dashed;
  background: transparent;
}
.colophon {
  margin-top: auto;
  padding-top: 8px;
  color: var(--color-muted);
  font-size: 0.8rem;
  text-align: center;
}
`},requestedCapabilities:[{connectionId:`sepzok-session`,capabilities:[`session_data`,`session_data_write`],description:`查看并修改会话数据`}]},"demo-share-receive":{entry:`index.html`,files:{"index.html":`<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover, interactive-widget=resizes-content" />
  <meta name="color-scheme" content="light" />
  <title>接收分享</title>
  <link rel="stylesheet" href="./styles.css" />
</head>
<body>
  <div class="app" id="app">
    <header class="mast">
      <div>
        <p class="brand">接收分享</p>
        <p class="tagline">从系统分享入口读入内容</p>
      </div>
      <span class="pill" id="cap-pill">检测中</span>
    </header>
    <div class="banner" id="api-banner" hidden></div>
    <div class="toast" id="toast" role="status" aria-live="polite" hidden></div>
    <section class="stage">
      <div class="pulse-bar" aria-hidden="true"></div>
      <p class="stage-kicker">收件箱</p>
      <h1 class="stage-title">读取待处理分享</h1>
      <p class="stage-lead">用 sepzok.share 读取系统分享。文本与图片均可；结果写入本机前缀键。</p>
      <div class="meta-row">
        <span class="tag">text / image</span>
        <span class="tag">读取</span>
      </div>
      <div class="btn-row">
        <button type="button" class="btn btn-primary" id="btn-consume">读取分享</button>
        <button type="button" class="btn btn-ghost" id="btn-clear">清空记录</button>
      </div>
    </section>
    <section class="stage">
      <p class="stage-kicker">最近接收</p>
      <h2 class="stage-title" style="font-size:1.2rem">内容预览</h2>
      <div class="inbox-slot" id="slot" style="margin-top:12px"><pre class="result" id="out">尚未读取</pre></div>
      <ul class="log" id="log"></ul>
      <p class="empty" id="log-empty" hidden>还没有接收记录。</p>
    </section>
    <footer class="colophon">接收分享 · sepzok.share · 数据只在本机</footer>
  </div>
  <script src="./main.js"><\/script>
</body>
</html>
`,"main.js":`/**
 * 接收分享 — commercial: sepzok.share consume
 */
var PREFIX = 'sepzap-demo-share-receive-';
var KEYS = { log: PREFIX + 'log', seeded: PREFIX + 'seeded' };
var SEED = [{ id: 'seed-r1', title: '示例分享文本', detail: 'text/plain · 来自示例', at: Date.now() - 3600000, ok: true }];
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

function hasShare() { return typeof sepzok !== 'undefined' && sepzok.share; }
function ensureSeed() {
  if (loadJSON(KEYS.seeded, false)) return loadJSON(KEYS.log, []);
  saveJSON(KEYS.log, SEED);
  saveJSON(KEYS.seeded, true);
  return SEED.slice();
}
function renderLog(list) {
  var ul = byId('log'); var empty = byId('log-empty');
  ul.textContent = '';
  if (!list || !list.length) { ul.hidden = true; empty.hidden = false; return; }
  ul.hidden = false; empty.hidden = true;
  list.slice().reverse().forEach(function (item) {
    var li = document.createElement('li');
    li.className = 'log-item';
    var s = document.createElement('strong'); s.textContent = item.title || '分享';
    var sp = document.createElement('span'); sp.textContent = (item.detail || '') + ' · ' + formatWhen(item.at);
    li.appendChild(s); li.appendChild(sp); ul.appendChild(li);
  });
}
function renderOut(text, hasItem) {
  byId('out').textContent = text;
  byId('slot').classList.toggle('has-item', !!hasItem);
}
installKeyboardAssist();
var log = ensureSeed();
if (!Array.isArray(log)) log = [];
renderLog(log);
var last = log.length ? log[log.length - 1] : null;
if (last && last.payload) renderOut(JSON.stringify(last.payload, null, 2), true);
else if (last) renderOut(last.title + '\\n' + (last.detail || ''), true);
var pill = byId('cap-pill');
if (!hasShare()) {
  showBanner('当前环境无 sepzok.share。复制到真机 RunView 后再测接收。');
  pill.textContent = '无 share'; pill.classList.add('is-err');
  toast('分享桥不可用', 'error');
} else {
  pill.textContent = 'share 就绪'; pill.classList.add('is-ok');
  toast('可以读取待处理分享', 'ok');
}
byId('btn-consume').onclick = async function () {
  if (!hasShare()) { toast('无 sepzok.share', 'error'); return; }
  try {
    toast('读取中…', 'busy');
    var pending = typeof sepzok.share.consume === 'function'
      ? await sepzok.share.consume()
      : await sepzok.share.getPending();
    if (!pending) {
      toast('没有待处理分享', 'error');
      renderOut('空', false);
      return;
    }
    var entry = { id: uid(), title: '已接收', detail: (pending.mimeType || pending.type || 'share'), at: Date.now(), ok: true, payload: pending };
    log = loadJSON(KEYS.log, []); if (!Array.isArray(log)) log = [];
    log.push(entry); if (log.length > 20) log = log.slice(-20);
    saveJSON(KEYS.log, log);
    renderLog(log);
    renderOut(JSON.stringify(pending, null, 2), true);
    toast('已接收并保存', 'ok');
  } catch (e) { toast(e instanceof Error ? e.message : String(e), 'error'); }
};
byId('btn-clear').onclick = function () {
  localStorage.removeItem(KEYS.log);
  log = [];
  renderLog(log);
  renderOut('已清空', false);
  toast('已清空本地记录', 'ok');
};
`,"styles.css":`/* Hallmark · pre-emit critique: P5 H5 E5 S5 R5 V5
 * macrostructure: Mast + inbox tray · theme: Cool Inbox · accent: receive-blue
 */
:root {
  --color-bg: oklch(96% 0.02 245);
  --color-bg-2: oklch(92% 0.03 240);
  --color-ink: oklch(24% 0.04 250);
  --color-muted: oklch(46% 0.03 250);
  --color-line: oklch(84% 0.025 245);
  --color-accent: oklch(45% 0.13 250);
  --color-accent-ink: oklch(99% 0.01 240);
  --color-accent-soft: oklch(93% 0.04 245);
  --color-surface: oklch(99% 0.008 250);
  --color-input: oklch(98% 0.01 250);
  --color-chip: oklch(94% 0.02 245);
  --color-result: oklch(96% 0.015 245);
  --color-warn: oklch(48% 0.1 70);
  --color-warn-soft: oklch(95% 0.04 85);
  --color-danger: oklch(48% 0.14 25);
  --color-danger-soft: oklch(95% 0.03 25);
  --color-ok: oklch(42% 0.09 160);
  --color-ok-soft: oklch(95% 0.03 160);
  --color-shadow: oklch(24% 0.04 250 / 0.1);
  --space-md: 16px; --space-lg: 24px;
  --radius-sm: 10px; --radius-md: 14px; --radius-lg: 22px; --radius-pill: 999px;
  --touch: 44px; --vvh: 100dvh; --vv-offset-top: 0px;
  --ease: cubic-bezier(0.22, 1, 0.36, 1); --dur-fast: 150ms; --dur-mid: 280ms;
  --font-display: "Avenir Next", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif;
  --font-body: "Avenir Next", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif;
  --font-mono: "SF Mono", "Menlo", "Consolas", "PingFang SC", monospace;
}
*,*::before,*::after{box-sizing:border-box}
html,body{margin:0;min-height:100%;overflow-x:clip;color:var(--color-ink);font-family:var(--font-body);font-size:16px;line-height:1.5;-webkit-tap-highlight-color:transparent;
background:radial-gradient(800px 380px at 100% 0%,var(--color-accent-soft),transparent 55%),linear-gradient(165deg,var(--color-bg),var(--color-bg-2))}
button,input,textarea{font:inherit;color:inherit;appearance:none;-webkit-appearance:none}
button{border:0;background:none;cursor:pointer;padding:0}
input,textarea{width:100%;border:1px solid var(--color-line);border-radius:var(--radius-sm);padding:10px 14px;background:var(--color-input);min-height:var(--touch)}
textarea{resize:vertical;line-height:1.45}
input:focus-visible,textarea:focus-visible,button:focus-visible{outline:2px solid var(--color-accent);outline-offset:2px}
.app{min-height:var(--vvh);max-width:440px;margin:0 auto;padding:calc(var(--space-md) + var(--safe-t, env(safe-area-inset-top, 0px))) var(--space-md) calc(var(--space-lg) + env(safe-area-inset-bottom,0px));display:flex;flex-direction:column;gap:var(--space-md)}
.mast{display:grid;grid-template-columns:1fr auto;gap:12px;align-items:start}
.brand{margin:0;font-family:var(--font-display);font-weight:750;font-size:clamp(1.55rem,5vw,2rem);letter-spacing:-.03em;line-height:1.15;font-style:normal;overflow-wrap:anywhere;min-width:0}
.tagline{margin:4px 0 0;color:var(--color-muted);font-size:.9rem}
.pill{display:inline-flex;align-items:center;justify-content:center;min-height:32px;padding:0 12px;border-radius:var(--radius-pill);border:1px solid var(--color-line);background:var(--color-surface);font-size:.78rem;font-weight:650;color:var(--color-muted);white-space:nowrap;align-self:start}
.pill.is-ok{color:var(--color-ok);border-color:color-mix(in oklab,var(--color-ok) 35%,var(--color-line));background:var(--color-ok-soft)}
.pill.is-err{color:var(--color-danger);border-color:color-mix(in oklab,var(--color-danger) 35%,var(--color-line));background:var(--color-danger-soft)}
.banner{padding:12px 14px;border-radius:var(--radius-md);border:1px solid color-mix(in oklab,var(--color-warn) 40%,var(--color-line));background:var(--color-warn-soft);color:var(--color-warn);font-size:.9rem;animation:fade-up var(--dur-mid) var(--ease)}
.banner[hidden]{display:none!important}
.toast{position:sticky;top:calc(8px + var(--safe-t, env(safe-area-inset-top, 0px)));z-index:40;padding:12px 14px;border-radius:var(--radius-md);background:var(--color-ink);color:var(--color-accent-ink);font-size:.9rem;box-shadow:0 10px 28px var(--color-shadow);transition:opacity var(--dur-mid) var(--ease),transform var(--dur-mid) var(--ease)}
.toast[hidden]{display:none!important}
.toast.is-ok{background:var(--color-ok)}.toast.is-err{background:var(--color-danger)}.toast.is-busy{background:var(--color-accent)}
.stage{background:var(--color-surface);border:1px solid var(--color-line);border-radius:var(--radius-lg);box-shadow:0 1px 0 oklch(28% .03 40 / .03),0 14px 36px var(--color-shadow);padding:var(--space-lg) var(--space-md);animation:fade-up var(--dur-mid) var(--ease)}
.stage-kicker{margin:0 0 8px;font-size:.78rem;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:var(--color-accent)}
.stage-title{margin:0;font-family:var(--font-display);font-weight:750;font-size:clamp(1.25rem,4vw,1.55rem);letter-spacing:-.02em;font-style:normal}
.stage-lead{margin:8px 0 16px;color:var(--color-muted);font-size:.9rem}
.field-label{display:block;margin:0 0 8px;font-size:.9rem;font-weight:650}
.field{margin-bottom:12px}
.chips{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:16px}
.chip{min-height:var(--touch);padding:0 16px;border-radius:var(--radius-pill);border:1px solid var(--color-line);background:var(--color-chip);font-weight:650;font-size:.92rem;transition:transform var(--dur-fast) var(--ease),background var(--dur-fast) var(--ease),border-color var(--dur-fast) var(--ease),color var(--dur-fast) var(--ease)}
.chip:hover{border-color:var(--color-accent)}.chip:active{transform:translateY(1px)}
.chip.is-active{background:var(--color-accent);border-color:var(--color-accent);color:var(--color-accent-ink)}
.btn{display:inline-flex;align-items:center;justify-content:center;min-height:var(--touch);padding:0 18px;border-radius:var(--radius-md);font-weight:700;transition:transform var(--dur-fast) var(--ease),opacity var(--dur-fast) var(--ease),background var(--dur-fast) var(--ease)}
.btn:active{transform:translateY(1px)}.btn:disabled{opacity:.45;cursor:not-allowed}
.btn-primary{background:var(--color-accent);color:var(--color-accent-ink)}
.btn-ghost{background:transparent;border:1px solid var(--color-line);color:var(--color-ink)}
.btn-danger{background:var(--color-danger-soft);color:var(--color-danger);border:1px solid color-mix(in oklab,var(--color-danger) 30%,var(--color-line))}
.btn-quiet{background:transparent;color:var(--color-muted);min-height:40px;font-weight:600}
.btn-block{width:100%}.btn-row{display:flex;flex-wrap:wrap;gap:8px}.btn-row .btn{flex:1 1 120px}
.empty{margin:0;padding:20px 12px;text-align:center;color:var(--color-muted);font-size:.92rem}
.result{margin:0;padding:12px 14px;border-radius:var(--radius-md);border:1px solid var(--color-line);background:var(--color-result);font-family:var(--font-mono);font-size:.8rem;line-height:1.45;white-space:pre-wrap;word-break:break-word;max-height:40vh;overflow:auto}
.log{list-style:none;margin:12px 0 0;padding:0;display:flex;flex-direction:column;gap:8px}
.log-item{display:grid;gap:2px;padding:12px 14px;border-radius:var(--radius-md);border:1px solid var(--color-line);background:var(--color-input);animation:fade-up var(--dur-mid) var(--ease)}
.log-item strong{font-size:.95rem}.log-item span{font-size:.82rem;color:var(--color-muted)}
.meta-row{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:12px}
.tag{display:inline-flex;align-items:center;min-height:28px;padding:0 10px;border-radius:var(--radius-pill);border:1px solid var(--color-line);background:var(--color-chip);font-size:.75rem;font-weight:700;color:var(--color-muted)}
.conn{display:flex;align-items:center;gap:10px;margin:0 0 12px}
.conn-dot{width:10px;height:10px;border-radius:50%;background:var(--color-muted);flex-shrink:0}
.conn-dot.on{background:var(--color-ok);box-shadow:0 0 0 4px color-mix(in oklab,var(--color-ok) 20%,transparent)}
.conn-dot.off{background:var(--color-danger)}
.pulse-bar{height:4px;border-radius:var(--radius-pill);margin:0 0 16px;background:linear-gradient(90deg,transparent,var(--color-accent),transparent);background-size:200% 100%;animation:pulse-slide 1.8s var(--ease) infinite}
@keyframes pulse-slide{0%{background-position:100% 0;opacity:.55}50%{opacity:1}100%{background-position:-100% 0;opacity:.55}}
@keyframes fade-up{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:translateY(0)}}
@media (prefers-reduced-motion:reduce){*,*::before,*::after{animation-duration:.01ms!important;transition-duration:.01ms!important}}
.colophon{margin:0;text-align:center;color:var(--color-muted);font-size:.78rem}
.inbox-slot.has-item .result{border-color:color-mix(in oklab,var(--color-accent) 40%,var(--color-line))}
.stage-visual{min-height:140px;border-radius:var(--radius-md);border:1px dashed var(--color-line);display:grid;place-items:center;margin-bottom:14px;background:linear-gradient(135deg,var(--color-accent-soft),var(--color-surface));color:var(--color-muted);font-size:.9rem;text-align:center;padding:16px}
.swatches{display:flex;flex-wrap:wrap;gap:10px;margin:12px 0}
.swatch{width:44px;height:44px;border-radius:50%;border:2px solid transparent;box-shadow:inset 0 0 0 1px oklch(0% 0 0 / .15)}
.swatch.is-on{border-color:var(--color-ink);transform:scale(1.06)}
.phone-bar{height:28px;border-radius:var(--radius-sm) var(--radius-sm) 0 0;background:var(--preview-bar, var(--color-accent));color:var(--preview-ink, #fff);display:flex;align-items:center;justify-content:center;font-size:.72rem;font-weight:700;letter-spacing:.08em}
.preview-body{padding:14px;border:1px solid var(--color-line);border-top:0;border-radius:0 0 var(--radius-md) var(--radius-md);background:var(--color-input);margin-bottom:12px}
.safe-demo{border:1px solid var(--color-line);border-radius:var(--radius-lg);overflow:hidden;background:var(--color-surface)}
.safe-band{padding:10px 12px;font-size:.78rem;font-weight:700;color:var(--color-accent-ink);background:var(--color-accent);text-align:center}
.safe-band.bottom{background:color-mix(in oklab,var(--color-accent) 75%,var(--color-ink))}
.safe-body{padding:14px}
.metrics{margin:0 0 12px;padding:10px 12px;border-radius:var(--radius-sm);background:var(--color-chip);font-family:var(--font-mono);font-size:.78rem;line-height:1.45}
.composer-fixed{position:sticky;bottom:0;padding-top:8px;background:linear-gradient(180deg,transparent,var(--color-bg-2) 30%)}
`},acceptShare:{mimeTypes:[`text/plain`,`text/*`]}},"demo-share-send":{entry:`index.html`,files:{"index.html":`<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover, interactive-widget=resizes-content" />
  <meta name="color-scheme" content="light" />
  <title>发出分享</title>
  <link rel="stylesheet" href="./styles.css" />
</head>
<body>
  <div class="app" id="app">
    <header class="mast">
      <div>
        <p class="brand">发出分享</p>
        <p class="tagline">统一出口，交给系统分享</p>
      </div>
      <span class="pill" id="cap-pill">检测中</span>
    </header>
    <div class="banner" id="api-banner" hidden></div>
    <div class="toast" id="toast" role="status" aria-live="polite" hidden></div>
    <section class="stage">
      <div class="pulse-bar" aria-hidden="true"></div>
      <p class="stage-kicker">撰写</p>
      <h1 class="stage-title">分享一段文本</h1>
      <p class="stage-lead">经 sepzok.share.send 发出。勿绕过宿主直接调 navigator.share。</p>
      <label class="field-label" for="text">分享文本</label>
      <textarea id="text" rows="6" maxlength="4000"></textarea>
      <div class="btn-row" style="margin-top:14px">
        <button type="button" class="btn btn-primary" id="btn-send">分享</button>
        <button type="button" class="btn btn-ghost" id="btn-sample">填入示例</button>
      </div>
    </section>
    <section class="stage">
      <p class="stage-kicker">结果</p>
      <h2 class="stage-title" style="font-size:1.2rem">出口记录</h2>
      <pre class="result" id="out" style="margin-top:12px">等待分享…</pre>
      <ul class="log" id="log"></ul>
      <p class="empty" id="log-empty" hidden>还没有分享记录。</p>
    </section>
    <footer class="colophon">发出分享 · sepzok.share.send · 数据只在本机</footer>
  </div>
  <script src="./main.js"><\/script>
</body>
</html>
`,"main.js":`/**
 * 发出分享 — commercial: sepzok.share.send
 */
var PREFIX = 'sepzap-demo-share-send-';
var KEYS = { draft: PREFIX + 'draft', log: PREFIX + 'log', seeded: PREFIX + 'seeded' };
var SEED_TEXT = '来自随造的分享：今天把模板打磨到可商用。';
var SEED_LOG = [{ id: 'seed-s1', title: '示例发出', detail: 'text/plain · 未真正调用', at: Date.now() - 5400000, ok: true }];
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

function hasShare() {
  return typeof sepzok !== 'undefined' && sepzok.share && typeof sepzok.share.send === 'function';
}
function ensureSeed() {
  if (!loadJSON(KEYS.seeded, false)) {
    if (!loadJSON(KEYS.draft, null)) saveJSON(KEYS.draft, SEED_TEXT);
    if (!loadJSON(KEYS.log, null)) saveJSON(KEYS.log, SEED_LOG);
    saveJSON(KEYS.seeded, true);
  }
}
function renderLog(list) {
  var ul = byId('log'); var empty = byId('log-empty');
  ul.textContent = '';
  if (!list || !list.length) { ul.hidden = true; empty.hidden = false; return; }
  ul.hidden = false; empty.hidden = true;
  list.slice().reverse().forEach(function (item) {
    var li = document.createElement('li'); li.className = 'log-item';
    var s = document.createElement('strong'); s.textContent = item.title;
    var sp = document.createElement('span'); sp.textContent = (item.detail || '') + ' · ' + formatWhen(item.at) + (item.ok === false ? ' · 失败' : '');
    li.appendChild(s); li.appendChild(sp); ul.appendChild(li);
  });
}
installKeyboardAssist();
ensureSeed();
byId('text').value = loadJSON(KEYS.draft, SEED_TEXT) || SEED_TEXT;
var log = loadJSON(KEYS.log, []);
if (!Array.isArray(log)) log = [];
renderLog(log);
var pill = byId('cap-pill');
if (!hasShare()) {
  showBanner('当前环境无 sepzok.share.send。预览可编辑，真机 RunView / APK 才会真正分享。');
  pill.textContent = '无 share'; pill.classList.add('is-err');
  toast('分享桥不可用', 'error');
} else {
  pill.textContent = 'send 就绪'; pill.classList.add('is-ok');
  toast('可以发出分享', 'ok');
}
byId('btn-sample').onclick = function () {
  byId('text').value = SEED_TEXT + '\\n时间：' + new Date().toLocaleString('zh-CN');
  saveJSON(KEYS.draft, byId('text').value);
  toast('已填入示例', 'ok');
};
byId('btn-send').onclick = async function () {
  var text = byId('text').value;
  saveJSON(KEYS.draft, text);
  if (!hasShare()) {
    toast('无 sepzok.share.send', 'error');
    log.push({ id: uid(), title: '未发出', detail: '无桥 · ' + text.length + ' 字', at: Date.now(), ok: false });
    saveJSON(KEYS.log, log.slice(-20)); renderLog(log);
    return;
  }
  try {
    toast('打开分享出口…', 'busy');
    await sepzok.share.send({ mimeType: 'text/plain', text: text });
    byId('out').textContent = '已调用 share.send\\n长度 ' + text.length + ' 字';
    log.push({ id: uid(), title: '已分享', detail: 'text/plain · ' + text.length + ' 字', at: Date.now(), ok: true });
    saveJSON(KEYS.log, log.slice(-20)); renderLog(log);
    toast('已调用分享', 'ok');
  } catch (e) {
    byId('out').textContent = String(e);
    toast(e instanceof Error ? e.message : String(e), 'error');
  }
};
`,"styles.css":`/* Hallmark · pre-emit critique: P5 H5 E5 S5 R5 V5
 * macrostructure: Compose desk · theme: Copper Outbound · accent: warm-copper
 */
:root {
  --color-bg: oklch(97% 0.02 70);
  --color-bg-2: oklch(93% 0.035 60);
  --color-ink: oklch(26% 0.04 50);
  --color-muted: oklch(48% 0.03 55);
  --color-line: oklch(86% 0.03 65);
  --color-accent: oklch(52% 0.12 50);
  --color-accent-ink: oklch(99% 0.01 80);
  --color-accent-soft: oklch(94% 0.05 60);
  --color-surface: oklch(99.5% 0.008 80);
  --color-input: oklch(98% 0.012 75);
  --color-chip: oklch(95% 0.03 65);
  --color-result: oklch(97% 0.015 70);
  --color-warn: oklch(48% 0.1 70);
  --color-warn-soft: oklch(95% 0.04 85);
  --color-danger: oklch(48% 0.14 25);
  --color-danger-soft: oklch(95% 0.03 25);
  --color-ok: oklch(42% 0.09 160);
  --color-ok-soft: oklch(95% 0.03 160);
  --color-shadow: oklch(26% 0.04 50 / 0.1);
  --space-md: 16px; --space-lg: 24px;
  --radius-sm: 10px; --radius-md: 14px; --radius-lg: 22px; --radius-pill: 999px;
  --touch: 44px; --vvh: 100dvh; --vv-offset-top: 0px;
  --ease: cubic-bezier(0.22, 1, 0.36, 1); --dur-fast: 150ms; --dur-mid: 280ms;
  --font-display: "Avenir Next", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif;
  --font-body: "Avenir Next", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif;
  --font-mono: "SF Mono", "Menlo", "Consolas", "PingFang SC", monospace;
}
*,*::before,*::after{box-sizing:border-box}
html,body{margin:0;min-height:100%;overflow-x:clip;color:var(--color-ink);font-family:var(--font-body);font-size:16px;line-height:1.5;-webkit-tap-highlight-color:transparent;
background:radial-gradient(800px 380px at 100% 0%,var(--color-accent-soft),transparent 55%),linear-gradient(165deg,var(--color-bg),var(--color-bg-2))}
button,input,textarea{font:inherit;color:inherit;appearance:none;-webkit-appearance:none}
button{border:0;background:none;cursor:pointer;padding:0}
input,textarea{width:100%;border:1px solid var(--color-line);border-radius:var(--radius-sm);padding:10px 14px;background:var(--color-input);min-height:var(--touch)}
textarea{resize:vertical;line-height:1.45}
input:focus-visible,textarea:focus-visible,button:focus-visible{outline:2px solid var(--color-accent);outline-offset:2px}
.app{min-height:var(--vvh);max-width:440px;margin:0 auto;padding:calc(var(--space-md) + var(--safe-t, env(safe-area-inset-top, 0px))) var(--space-md) calc(var(--space-lg) + env(safe-area-inset-bottom,0px));display:flex;flex-direction:column;gap:var(--space-md)}
.mast{display:grid;grid-template-columns:1fr auto;gap:12px;align-items:start}
.brand{margin:0;font-family:var(--font-display);font-weight:750;font-size:clamp(1.55rem,5vw,2rem);letter-spacing:-.03em;line-height:1.15;font-style:normal;overflow-wrap:anywhere;min-width:0}
.tagline{margin:4px 0 0;color:var(--color-muted);font-size:.9rem}
.pill{display:inline-flex;align-items:center;justify-content:center;min-height:32px;padding:0 12px;border-radius:var(--radius-pill);border:1px solid var(--color-line);background:var(--color-surface);font-size:.78rem;font-weight:650;color:var(--color-muted);white-space:nowrap;align-self:start}
.pill.is-ok{color:var(--color-ok);border-color:color-mix(in oklab,var(--color-ok) 35%,var(--color-line));background:var(--color-ok-soft)}
.pill.is-err{color:var(--color-danger);border-color:color-mix(in oklab,var(--color-danger) 35%,var(--color-line));background:var(--color-danger-soft)}
.banner{padding:12px 14px;border-radius:var(--radius-md);border:1px solid color-mix(in oklab,var(--color-warn) 40%,var(--color-line));background:var(--color-warn-soft);color:var(--color-warn);font-size:.9rem;animation:fade-up var(--dur-mid) var(--ease)}
.banner[hidden]{display:none!important}
.toast{position:sticky;top:calc(8px + var(--safe-t, env(safe-area-inset-top, 0px)));z-index:40;padding:12px 14px;border-radius:var(--radius-md);background:var(--color-ink);color:var(--color-accent-ink);font-size:.9rem;box-shadow:0 10px 28px var(--color-shadow);transition:opacity var(--dur-mid) var(--ease),transform var(--dur-mid) var(--ease)}
.toast[hidden]{display:none!important}
.toast.is-ok{background:var(--color-ok)}.toast.is-err{background:var(--color-danger)}.toast.is-busy{background:var(--color-accent)}
.stage{background:var(--color-surface);border:1px solid var(--color-line);border-radius:var(--radius-lg);box-shadow:0 1px 0 oklch(28% .03 40 / .03),0 14px 36px var(--color-shadow);padding:var(--space-lg) var(--space-md);animation:fade-up var(--dur-mid) var(--ease)}
.stage-kicker{margin:0 0 8px;font-size:.78rem;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:var(--color-accent)}
.stage-title{margin:0;font-family:var(--font-display);font-weight:750;font-size:clamp(1.25rem,4vw,1.55rem);letter-spacing:-.02em;font-style:normal}
.stage-lead{margin:8px 0 16px;color:var(--color-muted);font-size:.9rem}
.field-label{display:block;margin:0 0 8px;font-size:.9rem;font-weight:650}
.field{margin-bottom:12px}
.chips{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:16px}
.chip{min-height:var(--touch);padding:0 16px;border-radius:var(--radius-pill);border:1px solid var(--color-line);background:var(--color-chip);font-weight:650;font-size:.92rem;transition:transform var(--dur-fast) var(--ease),background var(--dur-fast) var(--ease),border-color var(--dur-fast) var(--ease),color var(--dur-fast) var(--ease)}
.chip:hover{border-color:var(--color-accent)}.chip:active{transform:translateY(1px)}
.chip.is-active{background:var(--color-accent);border-color:var(--color-accent);color:var(--color-accent-ink)}
.btn{display:inline-flex;align-items:center;justify-content:center;min-height:var(--touch);padding:0 18px;border-radius:var(--radius-md);font-weight:700;transition:transform var(--dur-fast) var(--ease),opacity var(--dur-fast) var(--ease),background var(--dur-fast) var(--ease)}
.btn:active{transform:translateY(1px)}.btn:disabled{opacity:.45;cursor:not-allowed}
.btn-primary{background:var(--color-accent);color:var(--color-accent-ink)}
.btn-ghost{background:transparent;border:1px solid var(--color-line);color:var(--color-ink)}
.btn-danger{background:var(--color-danger-soft);color:var(--color-danger);border:1px solid color-mix(in oklab,var(--color-danger) 30%,var(--color-line))}
.btn-quiet{background:transparent;color:var(--color-muted);min-height:40px;font-weight:600}
.btn-block{width:100%}.btn-row{display:flex;flex-wrap:wrap;gap:8px}.btn-row .btn{flex:1 1 120px}
.empty{margin:0;padding:20px 12px;text-align:center;color:var(--color-muted);font-size:.92rem}
.result{margin:0;padding:12px 14px;border-radius:var(--radius-md);border:1px solid var(--color-line);background:var(--color-result);font-family:var(--font-mono);font-size:.8rem;line-height:1.45;white-space:pre-wrap;word-break:break-word;max-height:40vh;overflow:auto}
.log{list-style:none;margin:12px 0 0;padding:0;display:flex;flex-direction:column;gap:8px}
.log-item{display:grid;gap:2px;padding:12px 14px;border-radius:var(--radius-md);border:1px solid var(--color-line);background:var(--color-input);animation:fade-up var(--dur-mid) var(--ease)}
.log-item strong{font-size:.95rem}.log-item span{font-size:.82rem;color:var(--color-muted)}
.meta-row{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:12px}
.tag{display:inline-flex;align-items:center;min-height:28px;padding:0 10px;border-radius:var(--radius-pill);border:1px solid var(--color-line);background:var(--color-chip);font-size:.75rem;font-weight:700;color:var(--color-muted)}
.conn{display:flex;align-items:center;gap:10px;margin:0 0 12px}
.conn-dot{width:10px;height:10px;border-radius:50%;background:var(--color-muted);flex-shrink:0}
.conn-dot.on{background:var(--color-ok);box-shadow:0 0 0 4px color-mix(in oklab,var(--color-ok) 20%,transparent)}
.conn-dot.off{background:var(--color-danger)}
.pulse-bar{height:4px;border-radius:var(--radius-pill);margin:0 0 16px;background:linear-gradient(90deg,transparent,var(--color-accent),transparent);background-size:200% 100%;animation:pulse-slide 1.8s var(--ease) infinite}
@keyframes pulse-slide{0%{background-position:100% 0;opacity:.55}50%{opacity:1}100%{background-position:-100% 0;opacity:.55}}
@keyframes fade-up{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:translateY(0)}}
@media (prefers-reduced-motion:reduce){*,*::before,*::after{animation-duration:.01ms!important;transition-duration:.01ms!important}}
.colophon{margin:0;text-align:center;color:var(--color-muted);font-size:.78rem}
.inbox-slot.has-item .result{border-color:color-mix(in oklab,var(--color-accent) 40%,var(--color-line))}
.stage-visual{min-height:140px;border-radius:var(--radius-md);border:1px dashed var(--color-line);display:grid;place-items:center;margin-bottom:14px;background:linear-gradient(135deg,var(--color-accent-soft),var(--color-surface));color:var(--color-muted);font-size:.9rem;text-align:center;padding:16px}
.swatches{display:flex;flex-wrap:wrap;gap:10px;margin:12px 0}
.swatch{width:44px;height:44px;border-radius:50%;border:2px solid transparent;box-shadow:inset 0 0 0 1px oklch(0% 0 0 / .15)}
.swatch.is-on{border-color:var(--color-ink);transform:scale(1.06)}
.phone-bar{height:28px;border-radius:var(--radius-sm) var(--radius-sm) 0 0;background:var(--preview-bar, var(--color-accent));color:var(--preview-ink, #fff);display:flex;align-items:center;justify-content:center;font-size:.72rem;font-weight:700;letter-spacing:.08em}
.preview-body{padding:14px;border:1px solid var(--color-line);border-top:0;border-radius:0 0 var(--radius-md) var(--radius-md);background:var(--color-input);margin-bottom:12px}
.safe-demo{border:1px solid var(--color-line);border-radius:var(--radius-lg);overflow:hidden;background:var(--color-surface)}
.safe-band{padding:10px 12px;font-size:.78rem;font-weight:700;color:var(--color-accent-ink);background:var(--color-accent);text-align:center}
.safe-band.bottom{background:color-mix(in oklab,var(--color-accent) 75%,var(--color-ink))}
.safe-body{padding:14px}
.metrics{margin:0 0 12px;padding:10px 12px;border-radius:var(--radius-sm);background:var(--color-chip);font-family:var(--font-mono);font-size:.78rem;line-height:1.45}
.composer-fixed{position:sticky;bottom:0;padding-top:8px;background:linear-gradient(180deg,transparent,var(--color-bg-2) 30%)}
`}},"demo-speech-asr":{entry:`index.html`,files:{"index.html":`<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover, interactive-widget=resizes-content" />
  <meta name="color-scheme" content="light" />
  <title>语音输入</title>
  <link rel="stylesheet" href="./styles.css" />
</head>
<body>
  <div class="app" id="app">
    <header class="mast">
      <div>
        <p class="brand">语音输入</p>
        <p class="tagline">宿主采集，识别成文字</p>
      </div>
      <span class="pill" id="cap-pill">检测中</span>
    </header>
    <section class="provider-stage">
      <p class="provider-kicker">识别供应商</p>
      <div class="provider-row" id="provider-row" role="tablist" aria-label="识别供应商"></div>
      <p class="provider-hint" id="provider-hint" hidden></p>
    </section>
    <div class="banner" id="api-banner" hidden></div>
    <div class="toast" id="toast" role="status" aria-live="polite" hidden></div>
    <section class="stage">
      <p class="stage-kicker">采集</p>
      <h1 class="stage-title" id="stage-title">按住说话</h1>
      <p class="stage-lead">松开后由 sepzok.speech.record 交出 16 kHz WAV，再交给 recognize。安装版 Android 走原生麦。短点一下可锁定录音。勿在轻应用里 getUserMedia。</p>
      <button type="button" class="hold" id="btn-hold">按住说话</button>
      <button type="button" class="btn btn-ghost btn-block" id="btn-settings" hidden>去系统设置</button>
    </section>
    <section class="stage">
      <p class="stage-kicker">结果</p>
      <h2 class="stage-title stage-title-sm">识别文字</h2>
      <p class="transcript" id="transcript">还没有识别结果。</p>
      <ul class="log" id="log"></ul>
      <p class="empty" id="log-empty">还没有记录。</p>
    </section>
    <footer class="colophon">语音输入 · sepzok.speech.record · 勿硬编码密钥</footer>
  </div>
  <script src="./speech-provider-ui.js"><\/script>
  <script src="./main.js"><\/script>
</body>
</html>
`,"main.js":`/**
 * 语音输入 — sepzok.speech.record + recognize（宿主采集）
 * storage: sepzap-demo-speech-asr-
 */
var PREFIX = 'sepzap-demo-speech-asr-';
var KEYS = { log: PREFIX + 'log' };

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
    toast('本地保存失败', 'error');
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
      return;
    }
    root.style.setProperty('--vvh', vv.height + 'px');
  }
  apply();
  if (window.visualViewport) window.visualViewport.addEventListener('resize', apply);
  window.addEventListener('resize', apply);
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
function hasRecord() {
  return typeof sepzok !== 'undefined' && sepzok.speech && typeof sepzok.speech.record === 'function';
}
function hasRecognize() {
  return typeof sepzok !== 'undefined' && sepzok.speech && typeof sepzok.speech.recognize === 'function';
}
function hasRecordedAudio(wav) {
  return !!(wav && typeof wav.audioBase64 === 'string' && wav.audioBase64.trim());
}
function renderLog(list) {
  var ul = byId('log');
  var empty = byId('log-empty');
  ul.textContent = '';
  if (!list.length) { empty.hidden = false; return; }
  empty.hidden = true;
  list.slice(0, 8).forEach(function (row) {
    var li = document.createElement('li');
    li.className = 'log-item';
    var strong = document.createElement('strong');
    strong.textContent = row.text;
    var span = document.createElement('span');
    span.textContent = row.at;
    li.appendChild(strong);
    li.appendChild(span);
    ul.appendChild(li);
  });
}
function pushLog(text) {
  var list = loadJSON(KEYS.log, []);
  if (!Array.isArray(list)) list = [];
  list.unshift({ text: text, at: new Date().toLocaleString('zh-CN') });
  saveJSON(KEYS.log, list.slice(0, 20));
  renderLog(list.slice(0, 8));
}

installKeyboardAssist();
var pill = byId('cap-pill');
var holdBtn = byId('btn-hold');
var settingsBtn = byId('btn-settings');
var rec = null;
var preparing = false;
var busy = false;
var sessionGen = 0;
var pendingAfterStart = 'none';
var liveText = '';
var liveTimer = 0;
var liveBusy = false;
var liveLastPcm = 0;
var LIVE_MIN_PCM = 12800;
var LIVE_GROW_PCM = 5760;
var stageTitle = byId('stage-title');

if (!hasRecognize() || !hasRecord()) {
  showBanner('当前无语音采集/识别桥。请登录线上服务、配对网关并授权 sepzok-speech；勿硬编码 Key。');
  pill.textContent = '未连接';
  pill.classList.add('is-err');
} else {
  showBanner('');
  pill.textContent = '已连接';
  pill.classList.add('is-ok');
}
renderLog(loadJSON(KEYS.log, []));
if (typeof installSpeechProviderSwitcher === 'function') {
  installSpeechProviderSwitcher('asr', toast);
}

function stopLivePump() {
  if (liveTimer) clearInterval(liveTimer);
  liveTimer = 0;
  liveBusy = false;
  liveLastPcm = 0;
}

function startLivePump(session) {
  stopLivePump();
  liveText = '';
  if (!session || typeof session.snapshot !== 'function' || !hasRecognize()) return;
  function tick() {
    if (liveBusy || !rec) return;
    liveBusy = true;
    Promise.resolve(session.snapshot()).then(function (wav) {
      if (!rec || !wav || !wav.audioBase64) return;
      var pcm = typeof wav.pcmBytes === 'number' ? wav.pcmBytes : 0;
      if (pcm && pcm < LIVE_MIN_PCM) return;
      if (pcm && liveLastPcm && pcm - liveLastPcm < LIVE_GROW_PCM) return;
      return sepzok.speech.recognize({
        audioBase64: wav.audioBase64,
        format: wav.format || 'wav',
        sampleRate: wav.sampleRate || 16000,
      }).then(function (result) {
        if (!rec) return;
        if (pcm) liveLastPcm = pcm;
        var text = (result && result.text ? String(result.text) : '').trim();
        if (text) {
          liveText = text;
          byId('transcript').textContent = text;
          setHoldLabel();
        }
      });
    }).catch(function () {
      /* live preview must not surface mid-utterance errors */
    }).then(function () {
      liveBusy = false;
    });
  }
  liveTimer = setInterval(tick, 650);
  tick();
}

function setHoldLabel() {
  var live = String(liveText || '').trim();
  if (busy) holdBtn.textContent = live || '识别中…';
  else if (rec) holdBtn.textContent = live || '松开结束';
  else holdBtn.textContent = '按住说话';
  holdBtn.classList.toggle('is-on', !!rec);
  holdBtn.classList.toggle('has-live', !!live && (!!rec || busy));
  holdBtn.classList.remove('is-preparing');
  if (stageTitle) stageTitle.textContent = '按住说话';
}

async function beginRec(gen) {
  if (busy) return;
  settingsBtn.hidden = true;
  try {
    if (!hasRecord()) throw new Error('无 sepzok.speech.record');
    var session = await sepzok.speech.record();
    var pending = pendingAfterStart;
    if (sessionGen !== gen || pending === 'cancel') {
      if (session && session.cancel) void session.cancel();
      preparing = false;
      setHoldLabel();
      return;
    }
    rec = session;
    preparing = false;
    startLivePump(session);
    setHoldLabel();
    if (pending === 'stop') void finishRec();
  } catch (err) {
    if (sessionGen !== gen) return;
    rec = null;
    preparing = false;
    var msg = err && err.message ? err.message : '无法打开麦克风';
    if (/麦克风|允许|占用/.test(msg) && typeof window.openHostAppSettings === 'function') {
      settingsBtn.hidden = false;
    }
    toast(msg, 'error');
    setHoldLabel();
  }
}

async function finishRec() {
  if (!rec || busy) return;
  var session = rec;
  rec = null;
  stopLivePump();
  busy = true;
  setHoldLabel();
  holdBtn.disabled = true;
  try {
    var wav = await session.stop();
    if (!hasRecordedAudio(wav)) {
      toast('录音太短，请按住多说一会儿', 'error');
      return;
    }
    if (!hasRecognize()) throw new Error('无 sepzok.speech.recognize');
    var result = await sepzok.speech.recognize({
      audioBase64: wav.audioBase64,
      format: wav.format || 'wav',
      sampleRate: wav.sampleRate || 16000,
    });
    var text = (result && result.text ? String(result.text) : '').trim();
    if (!text) {
      toast('听写未识别，请再说一次', 'error');
      return;
    }
    byId('transcript').textContent = text;
    pushLog(text);
    toast('已识别', 'ok');
  } catch (err) {
    toast(err && err.message ? err.message : '识别失败', 'error');
  } finally {
    busy = false;
    liveText = '';
    holdBtn.disabled = false;
    setHoldLabel();
  }
}

holdBtn.addEventListener('pointerdown', function (e) {
  e.preventDefault();
  holdBtn.setPointerCapture(e.pointerId);
  sessionGen += 1;
  pendingAfterStart = 'none';
  preparing = true;
  setHoldLabel();
  void beginRec(sessionGen);
});
holdBtn.addEventListener('pointerup', function () {
  if (!rec) {
    pendingAfterStart = 'stop';
    return;
  }
  void finishRec();
});
holdBtn.addEventListener('pointercancel', function () {
  pendingAfterStart = 'cancel';
  sessionGen += 1;
  if (rec && rec.cancel) void rec.cancel();
  rec = null;
  preparing = false;
  stopLivePump();
  liveText = '';
  setHoldLabel();
});
settingsBtn.addEventListener('click', function () {
  if (typeof window.openHostAppSettings === 'function') window.openHostAppSettings();
});
`,"speech-provider-ui.js":`/**
 * Shared supplier switcher for speech demos.
 * Requires sepzok.speech.getProviders / selectProvider / onProvidersChange.
 */
(function (global) {
  function byId(id) {
    return document.getElementById(id);
  }

  function renderProviders(view, toast) {
    var row = byId('provider-row');
    var hint = byId('provider-hint');
    if (!row) return;
    row.textContent = '';
    if (!view || !Array.isArray(view.options) || !view.options.length) return;
    view.options.forEach(function (opt) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'provider-chip' + (view.selectedId === opt.id ? ' is-active' : '');
      if (!opt.ready) btn.classList.add('is-muted');
      btn.setAttribute('role', 'tab');
      btn.setAttribute('aria-selected', view.selectedId === opt.id ? 'true' : 'false');
      btn.textContent = opt.label;
      btn.addEventListener('click', function () {
        void selectProvider(opt, toast);
      });
      row.appendChild(btn);
    });
    var selected = null;
    for (var i = 0; i < view.options.length; i += 1) {
      if (view.options[i].id === view.selectedId) selected = view.options[i];
    }
    if (hint) {
      if (selected && !selected.ready && selected.hint) {
        hint.textContent = selected.hint;
        hint.hidden = false;
      } else {
        hint.hidden = true;
        hint.textContent = '';
      }
    }
  }

  function hasProviderBridge() {
    return typeof sepzok !== 'undefined' && sepzok.speech &&
      typeof sepzok.speech.getProviders === 'function' &&
      typeof sepzok.speech.selectProvider === 'function';
  }

  async function refreshProviders(kind, toast) {
    if (!hasProviderBridge()) return;
    try {
      renderProviders(await sepzok.speech.getProviders(kind), toast);
    } catch (err) {
      var hint = byId('provider-hint');
      if (hint) {
        hint.textContent = err && err.message ? err.message : '无法读取供应商列表';
        hint.hidden = false;
      }
    }
  }

  async function selectProvider(opt, toast) {
    if (!hasProviderBridge()) return;
    try {
      var view = await sepzok.speech.selectProvider(window.__sepzokSpeechProviderKind, opt.id);
      renderProviders(view, toast);
      if (toast) toast('已切换为「' + opt.label + '」', 'ok');
    } catch (err) {
      if (toast) toast(err && err.message ? err.message : '切换失败', 'error');
    }
  }

  global.installSpeechProviderSwitcher = function (kind, toast) {
    window.__sepzokSpeechProviderKind = kind === 'tts' ? 'tts' : 'asr';
    void refreshProviders(window.__sepzokSpeechProviderKind, toast);
    if (typeof sepzok !== 'undefined' && sepzok.speech &&
      typeof sepzok.speech.onProvidersChange === 'function') {
      sepzok.speech.onProvidersChange(function () {
        void refreshProviders(window.__sepzokSpeechProviderKind, toast);
      });
    }
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'visible') {
        void refreshProviders(window.__sepzokSpeechProviderKind, toast);
      }
    });
  };
})(typeof window !== 'undefined' ? window : globalThis);
`,"styles.css":`/* Hallmark · voice-in · Recital Teal · light paper */
@import url('./voice-listening.css');
:root {
  --color-bg: oklch(96.5% 0.02 190);
  --color-bg-2: oklch(92% 0.03 185);
  --color-ink: oklch(24% 0.03 220);
  --color-muted: oklch(46% 0.03 210);
  --color-line: oklch(86% 0.02 200);
  --color-accent: oklch(44% 0.09 195);
  --color-accent-ink: oklch(99% 0.01 190);
  --color-accent-soft: oklch(94% 0.04 190);
  --color-surface: oklch(99.5% 0.006 200);
  --color-input: oklch(98% 0.01 195);
  --color-result: oklch(97% 0.012 190);
  --color-warn: oklch(48% 0.1 70);
  --color-warn-soft: oklch(95% 0.04 85);
  --color-danger: oklch(48% 0.14 25);
  --color-danger-soft: oklch(95% 0.03 25);
  --color-ok: oklch(42% 0.09 160);
  --color-ok-soft: oklch(95% 0.03 160);
  --color-shadow: oklch(24% 0.03 220 / 0.1);
  --space-md: 16px; --space-lg: 24px;
  --radius-sm: 10px; --radius-md: 14px; --radius-lg: 22px; --radius-pill: 999px;
  --touch: 44px; --vvh: 100dvh;
  --ease: cubic-bezier(0.22, 1, 0.36, 1); --dur-fast: 150ms; --dur-mid: 280ms;
  --font-display: "Avenir Next", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif;
  --font-body: "Avenir Next", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif;
}
*,*::before,*::after{box-sizing:border-box}
html,body{margin:0;min-height:100%;overflow-x:clip;color:var(--color-ink);font-family:var(--font-body);font-size:16px;line-height:1.5;-webkit-tap-highlight-color:transparent;
background:radial-gradient(800px 380px at 100% 0%,var(--color-accent-soft),transparent 55%),linear-gradient(165deg,var(--color-bg),var(--color-bg-2))}
button{font:inherit;color:inherit;appearance:none;-webkit-appearance:none;border:0;background:none;cursor:pointer;padding:0}
button:focus-visible{outline:2px solid var(--color-accent);outline-offset:2px}
.app{min-height:var(--vvh);max-width:440px;margin:0 auto;padding:calc(var(--space-md) + var(--safe-t, env(safe-area-inset-top, 0px))) var(--space-md) calc(var(--space-lg) + env(safe-area-inset-bottom,0px));display:flex;flex-direction:column;gap:var(--space-md)}
.mast{display:grid;grid-template-columns:1fr auto;gap:12px;align-items:start}
.brand{margin:0;font-family:var(--font-display);font-weight:750;font-size:clamp(1.55rem,5vw,2rem);letter-spacing:-.03em;line-height:1.15;overflow-wrap:anywhere;min-width:0}
.tagline{margin:4px 0 0;color:var(--color-muted);font-size:.9rem}
.pill{display:inline-flex;align-items:center;justify-content:center;min-height:32px;padding:0 12px;border-radius:var(--radius-pill);border:1px solid var(--color-line);background:var(--color-surface);font-size:.78rem;font-weight:650;color:var(--color-muted);white-space:nowrap;align-self:start}
.pill.is-ok{color:var(--color-ok);border-color:color-mix(in oklab,var(--color-ok) 35%,var(--color-line));background:var(--color-ok-soft)}
.pill.is-err{color:var(--color-danger);border-color:color-mix(in oklab,var(--color-danger) 35%,var(--color-line));background:var(--color-danger-soft)}
.provider-stage{background:var(--color-surface);border:1px solid var(--color-line);border-radius:var(--radius-lg);padding:14px var(--space-md);box-shadow:0 8px 24px var(--color-shadow)}
.provider-kicker{margin:0 0 10px;font-size:.78rem;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:var(--color-accent)}
.provider-row{display:flex;flex-wrap:wrap;gap:8px;align-items:start}
.provider-chip{min-height:var(--touch);padding:0 14px;border-radius:var(--radius-pill);border:1px solid var(--color-line);background:var(--color-input);font-weight:700;font-size:.88rem;transition:background var(--dur-fast) var(--ease),border-color var(--dur-fast) var(--ease),color var(--dur-fast) var(--ease)}
.provider-chip.is-active{background:var(--color-accent);border-color:var(--color-accent);color:var(--color-accent-ink)}
.provider-chip.is-muted{opacity:.72}
.provider-hint{margin:10px 0 0;color:var(--color-warn);font-size:.86rem}
.banner{padding:12px 14px;border-radius:var(--radius-md);border:1px solid color-mix(in oklab,var(--color-warn) 40%,var(--color-line));background:var(--color-warn-soft);color:var(--color-warn);font-size:.9rem}
.banner[hidden],.toast[hidden],#btn-settings[hidden],#log-empty[hidden],#provider-hint[hidden],#provider-row:empty{display:none!important}
.toast{position:sticky;top:calc(8px + var(--safe-t, env(safe-area-inset-top, 0px)));z-index:40;padding:12px 14px;border-radius:var(--radius-md);background:var(--color-ink);color:var(--color-accent-ink);font-size:.9rem;box-shadow:0 10px 28px var(--color-shadow)}
.toast.is-ok{background:var(--color-ok)}.toast.is-err{background:var(--color-danger)}.toast.is-busy{background:var(--color-accent)}
.stage{background:var(--color-surface);border:1px solid var(--color-line);border-radius:var(--radius-lg);box-shadow:0 14px 36px var(--color-shadow);padding:var(--space-lg) var(--space-md)}
.stage-kicker{margin:0 0 8px;font-size:.78rem;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:var(--color-accent)}
.stage-title{margin:0;font-family:var(--font-display);font-weight:750;font-size:clamp(1.25rem,4vw,1.55rem);letter-spacing:-.02em}
.stage-title-sm{font-size:1.2rem}
.stage-lead{margin:8px 0 16px;color:var(--color-muted);font-size:.9rem}
.hold{width:100%;min-height:72px;border-radius:var(--radius-lg);background:var(--color-accent);color:var(--color-accent-ink);font-weight:750;font-size:1.05rem;touch-action:none;user-select:none;transition:background var(--dur-fast) var(--ease),box-shadow var(--dur-fast) var(--ease)}
.hold.is-on{background:var(--color-danger);color:#fff;box-shadow:0 0 0 4px color-mix(in oklab,var(--color-danger) 22%,transparent);animation:pocket-voice-hold-pulse 1.2s ease infinite}
.hold.is-preparing{background:var(--color-warn);color:#fff;box-shadow:none;animation:none}
.hold:disabled{opacity:.45;cursor:not-allowed}
.btn{display:inline-flex;align-items:center;justify-content:center;min-height:var(--touch);padding:0 18px;border-radius:var(--radius-md);font-weight:700;margin-top:10px}
.btn-ghost{background:transparent;border:1px solid var(--color-line);color:var(--color-ink)}
.btn-block{width:100%}
.transcript{margin:12px 0 0;padding:14px;border-radius:var(--radius-md);border:1px solid var(--color-line);background:var(--color-result);font-size:1.05rem;min-height:72px}
.log{list-style:none;margin:12px 0 0;padding:0;display:flex;flex-direction:column;gap:8px}
.log-item{display:grid;gap:2px;padding:12px 14px;border-radius:var(--radius-md);border:1px solid var(--color-line);background:var(--color-input)}
.log-item strong{font-size:.95rem}.log-item span{font-size:.82rem;color:var(--color-muted)}
.empty{margin:12px 0 0;text-align:center;color:var(--color-muted);font-size:.92rem}
.colophon{margin:0;text-align:center;color:var(--color-muted);font-size:.78rem}
`,"voice-listening.css":`/* Shared hold-to-talk pulse + leftover strip styles (status copy lives on the button). */
.voice-listening-strip {
  display: none;
  align-items: center;
  gap: 10px;
  min-height: 44px;
  padding: 10px 14px;
  border-radius: 8px;
  border: 1px solid
    color-mix(
      in srgb,
      var(--voice-listen-accent, var(--color-danger, #c0392b)) 30%,
      var(--voice-listen-border, var(--color-border, var(--color-line, #ccc)))
    );
  background: color-mix(
    in srgb,
    var(--voice-listen-accent, var(--color-danger, #c0392b)) 8%,
    var(--voice-listen-bg, var(--color-bg-panel, var(--color-danger-soft, #fdecea)))
  );
  color: var(--voice-listen-accent, var(--color-danger, #c0392b));
  font-size: 0.9rem;
  font-weight: 650;
}

.voice-listening-strip.is-visible,
.voice-listening-strip:not([hidden]) {
  display: flex;
}

.voice-listening-strip[hidden] {
  display: none !important;
}

/* Spectrum only while actively recording — see .is-listening on the strip. */
.voice-listening-strip:not(.is-listening) .voice-listening-dot,
.voice-listening-strip:not(.is-listening) .voice-listening-bars {
  display: none;
}

.voice-listening-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: currentColor;
  flex-shrink: 0;
  animation: pocket-voice-listen-pulse 900ms ease infinite;
}

.voice-listening-bars {
  display: inline-flex;
  align-items: flex-end;
  gap: 3px;
  height: 18px;
  flex-shrink: 0;
}

.voice-listening-bars span {
  display: block;
  width: 3px;
  border-radius: 2px;
  background: currentColor;
  transform-origin: bottom center;
  animation: pocket-voice-listen-bar 680ms ease-in-out infinite;
}

.voice-listening-bars span:nth-child(1) {
  height: 8px;
  animation-delay: 0ms;
}

.voice-listening-bars span:nth-child(2) {
  height: 14px;
  animation-delay: 120ms;
}

.voice-listening-bars span:nth-child(3) {
  height: 10px;
  animation-delay: 240ms;
}

.voice-listening-bars span:nth-child(4) {
  height: 16px;
  animation-delay: 360ms;
}

.voice-listening-bars span:nth-child(5) {
  height: 9px;
  animation-delay: 480ms;
}

.voice-listening-spinner {
  display: none;
  width: 16px;
  height: 16px;
  border: 2px solid color-mix(in srgb, currentColor 24%, transparent);
  border-top-color: currentColor;
  border-radius: 50%;
  flex-shrink: 0;
  animation: pocket-voice-listen-spin 0.7s linear infinite;
}

.voice-listening-strip.is-recognizing .voice-listening-spinner {
  display: block;
}

.voice-listening-text {
  min-width: 0;
  flex: 1 1 auto;
}

.voice-listening-live {
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  overflow: hidden;
  font-weight: 650;
}

.voice-listening-hint {
  margin: 0;
  font-size: 0.78rem;
  font-weight: 500;
  opacity: 0.85;
}

@keyframes pocket-voice-listen-pulse {
  0%,
  100% {
    opacity: 0.4;
    transform: scale(0.85);
  }

  50% {
    opacity: 1;
    transform: scale(1);
  }
}

@keyframes pocket-voice-listen-bar {
  0%,
  100% {
    transform: scaleY(0.45);
    opacity: 0.55;
  }

  50% {
    transform: scaleY(1);
    opacity: 1;
  }
}

@keyframes pocket-voice-listen-spin {
  to {
    transform: rotate(360deg);
  }
}

.voice-first-hold.has-live,
.vf-hold.has-live,
.speech-test-hold.has-live,
.hold.has-live {
  letter-spacing: 0;
  padding: 8px 12px;
  line-height: 1.35;
  white-space: normal;
  max-height: 4.2em;
  overflow: hidden;
}

@keyframes pocket-voice-hold-pulse {
  0%,
  100% {
    box-shadow: 0 0 0 3px
      color-mix(in srgb, var(--color-danger, #c0392b) 18%, transparent);
  }

  50% {
    box-shadow: 0 0 0 6px color-mix(in srgb, var(--color-danger, #c0392b) 6%, transparent);
  }
}

@media (prefers-reduced-motion: reduce) {
  .voice-listening-dot,
  .voice-listening-bars span,
  .voice-listening-spinner,
  .voice-first-hold.is-recording,
  .voice-first-hold.is-busy,
  .vf-hold.is-recording,
  .vf-hold.is-busy,
  .speech-test-hold.is-on,
  .hold.is-on {
    animation: none !important;
  }
}
`},requestedCapabilities:[{connectionId:`sepzok-speech`,capabilities:[`speech_recognize`],description:`语音识别`}]},"demo-speech-asr-webaudio":{entry:`index.html`,files:{"index.html":`<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover, interactive-widget=resizes-content" />
  <meta name="color-scheme" content="light" />
  <title>语音输入</title>
  <link rel="stylesheet" href="./styles.css" />
</head>
<body>
  <div class="app" id="app">
    <header class="mast">
      <div>
        <p class="brand">语音输入</p>
        <p class="tagline">与「语音输入演示」同一条路</p>
      </div>
      <span class="pill" id="cap-pill">检测中</span>
    </header>
    <div class="banner" id="api-banner" hidden></div>
    <div class="toast" id="toast" role="status" aria-live="polite" hidden></div>
    <section class="stage">
      <p class="stage-kicker">采集</p>
      <h1 class="stage-title" id="stage-title">按住说话</h1>
      <p class="stage-lead">按住说话，松开后识别成文字。安装版用本机麦克风。</p>
      <button type="button" class="hold" id="btn-hold">按住说话</button>
      <button type="button" class="btn btn-ghost btn-block" id="btn-settings" hidden>去系统设置</button>
    </section>
    <section class="stage">
      <p class="stage-kicker">结果</p>
      <h2 class="stage-title" style="font-size:1.2rem">识别文字</h2>
      <p class="transcript" id="transcript">还没有识别结果。</p>
      <ul class="log" id="log"></ul>
      <p class="empty" id="log-empty">还没有记录。</p>
    </section>
    <footer class="colophon">语音输入 · sepzok.speech.record · 勿硬编码密钥</footer>
  </div>
  <script src="./speech-provider-ui.js"><\/script>
  <script src="./main.js"><\/script>
</body>
</html>
`,"main.js":`/**
 * 语音输入（原 WebView 对照已改宿主采集）— sepzok.speech.record + recognize（宿主采集）
 * storage: sepzap-demo-speech-asr-webaudio-
 */
var PREFIX = 'sepzap-demo-speech-asr-webaudio-';
var KEYS = { log: PREFIX + 'log' };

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
    toast('本地保存失败', 'error');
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
      return;
    }
    root.style.setProperty('--vvh', vv.height + 'px');
  }
  apply();
  if (window.visualViewport) window.visualViewport.addEventListener('resize', apply);
  window.addEventListener('resize', apply);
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
function hasRecord() {
  return typeof sepzok !== 'undefined' && sepzok.speech && typeof sepzok.speech.record === 'function';
}
function hasRecognize() {
  return typeof sepzok !== 'undefined' && sepzok.speech && typeof sepzok.speech.recognize === 'function';
}
function hasRecordedAudio(wav) {
  return !!(wav && typeof wav.audioBase64 === 'string' && wav.audioBase64.trim());
}
function renderLog(list) {
  var ul = byId('log');
  var empty = byId('log-empty');
  ul.textContent = '';
  if (!list.length) { empty.hidden = false; return; }
  empty.hidden = true;
  list.slice(0, 8).forEach(function (row) {
    var li = document.createElement('li');
    li.className = 'log-item';
    var strong = document.createElement('strong');
    strong.textContent = row.text;
    var span = document.createElement('span');
    span.textContent = row.at;
    li.appendChild(strong);
    li.appendChild(span);
    ul.appendChild(li);
  });
}
function pushLog(text) {
  var list = loadJSON(KEYS.log, []);
  if (!Array.isArray(list)) list = [];
  list.unshift({ text: text, at: new Date().toLocaleString('zh-CN') });
  saveJSON(KEYS.log, list.slice(0, 20));
  renderLog(list.slice(0, 8));
}

installKeyboardAssist();
var pill = byId('cap-pill');
var holdBtn = byId('btn-hold');
var settingsBtn = byId('btn-settings');
var rec = null;
var preparing = false;
var busy = false;
var sessionGen = 0;
var pendingAfterStart = 'none';
var liveText = '';
var liveTimer = 0;
var liveBusy = false;
var liveLastPcm = 0;
var LIVE_MIN_PCM = 12800;
var LIVE_GROW_PCM = 5760;
var stageTitle = byId('stage-title');

if (!hasRecognize() || !hasRecord()) {
  showBanner('当前无语音采集/识别桥。请登录线上服务、配对网关并授权 sepzok-speech；勿硬编码 Key。');
  pill.textContent = '未连接';
  pill.classList.add('is-err');
} else {
  showBanner('');
  pill.textContent = '已连接';
  pill.classList.add('is-ok');
}
renderLog(loadJSON(KEYS.log, []));
if (typeof installSpeechProviderSwitcher === 'function') {
  installSpeechProviderSwitcher('asr', toast);
}

function stopLivePump() {
  if (liveTimer) clearInterval(liveTimer);
  liveTimer = 0;
  liveBusy = false;
  liveLastPcm = 0;
}

function startLivePump(session) {
  stopLivePump();
  liveText = '';
  if (!session || typeof session.snapshot !== 'function' || !hasRecognize()) return;
  function tick() {
    if (liveBusy || !rec) return;
    liveBusy = true;
    Promise.resolve(session.snapshot()).then(function (wav) {
      if (!rec || !wav || !wav.audioBase64) return;
      var pcm = typeof wav.pcmBytes === 'number' ? wav.pcmBytes : 0;
      if (pcm && pcm < LIVE_MIN_PCM) return;
      if (pcm && liveLastPcm && pcm - liveLastPcm < LIVE_GROW_PCM) return;
      return sepzok.speech.recognize({
        audioBase64: wav.audioBase64,
        format: wav.format || 'wav',
        sampleRate: wav.sampleRate || 16000,
      }).then(function (result) {
        if (!rec) return;
        if (pcm) liveLastPcm = pcm;
        var text = (result && result.text ? String(result.text) : '').trim();
        if (text) {
          liveText = text;
          byId('transcript').textContent = text;
          setHoldLabel();
        }
      });
    }).catch(function () {
      /* live preview must not surface mid-utterance errors */
    }).then(function () {
      liveBusy = false;
    });
  }
  liveTimer = setInterval(tick, 650);
  tick();
}

function setHoldLabel() {
  var live = String(liveText || '').trim();
  if (busy) holdBtn.textContent = live || '识别中…';
  else if (rec) holdBtn.textContent = live || '松开结束';
  else holdBtn.textContent = '按住说话';
  holdBtn.classList.toggle('is-on', !!rec);
  holdBtn.classList.toggle('has-live', !!live && (!!rec || busy));
  holdBtn.classList.remove('is-preparing');
  if (stageTitle) stageTitle.textContent = '按住说话';
}

async function beginRec(gen) {
  if (busy) return;
  settingsBtn.hidden = true;
  try {
    if (!hasRecord()) throw new Error('无 sepzok.speech.record');
    var session = await sepzok.speech.record();
    var pending = pendingAfterStart;
    if (sessionGen !== gen || pending === 'cancel') {
      if (session && session.cancel) void session.cancel();
      preparing = false;
      setHoldLabel();
      return;
    }
    rec = session;
    preparing = false;
    startLivePump(session);
    setHoldLabel();
    if (pending === 'stop') void finishRec();
  } catch (err) {
    if (sessionGen !== gen) return;
    rec = null;
    preparing = false;
    var msg = err && err.message ? err.message : '无法打开麦克风';
    if (/麦克风|允许|占用/.test(msg) && typeof window.openHostAppSettings === 'function') {
      settingsBtn.hidden = false;
    }
    toast(msg, 'error');
    setHoldLabel();
  }
}

async function finishRec() {
  if (!rec || busy) return;
  var session = rec;
  rec = null;
  stopLivePump();
  busy = true;
  setHoldLabel();
  holdBtn.disabled = true;
  try {
    var wav = await session.stop();
    if (!hasRecordedAudio(wav)) {
      toast('录音太短，请按住多说一会儿', 'error');
      return;
    }
    if (!hasRecognize()) throw new Error('无 sepzok.speech.recognize');
    var result = await sepzok.speech.recognize({
      audioBase64: wav.audioBase64,
      format: wav.format || 'wav',
      sampleRate: wav.sampleRate || 16000,
    });
    var text = (result && result.text ? String(result.text) : '').trim();
    if (!text) {
      toast('听写未识别，请再说一次', 'error');
      return;
    }
    byId('transcript').textContent = text;
    pushLog(text);
    toast('已识别', 'ok');
  } catch (err) {
    toast(err && err.message ? err.message : '识别失败', 'error');
  } finally {
    busy = false;
    liveText = '';
    holdBtn.disabled = false;
    setHoldLabel();
  }
}

holdBtn.addEventListener('pointerdown', function (e) {
  e.preventDefault();
  holdBtn.setPointerCapture(e.pointerId);
  sessionGen += 1;
  pendingAfterStart = 'none';
  preparing = true;
  setHoldLabel();
  void beginRec(sessionGen);
});
holdBtn.addEventListener('pointerup', function () {
  if (!rec) {
    pendingAfterStart = 'stop';
    return;
  }
  void finishRec();
});
holdBtn.addEventListener('pointercancel', function () {
  pendingAfterStart = 'cancel';
  sessionGen += 1;
  if (rec && rec.cancel) void rec.cancel();
  rec = null;
  preparing = false;
  stopLivePump();
  liveText = '';
  setHoldLabel();
});
settingsBtn.addEventListener('click', function () {
  if (typeof window.openHostAppSettings === 'function') window.openHostAppSettings();
});
`,"styles.css":`/* Hallmark · voice-in-webaudio · Ink Amber · light paper */
@import url('./voice-listening.css');
:root {
  --color-bg: oklch(96.8% 0.018 80);
  --color-bg-2: oklch(93% 0.024 75);
  --color-ink: oklch(24% 0.03 50);
  --color-muted: oklch(46% 0.03 60);
  --color-line: oklch(86% 0.02 70);
  --color-accent: oklch(48% 0.12 55);
  --color-accent-ink: oklch(99% 0.01 90);
  --color-accent-soft: oklch(94% 0.045 75);
  --color-surface: oklch(99.5% 0.006 85);
  --color-input: oklch(98% 0.01 80);
  --color-result: oklch(97% 0.012 80);
  --color-warn: oklch(48% 0.1 70);
  --color-warn-soft: oklch(95% 0.04 85);
  --color-danger: oklch(48% 0.14 25);
  --color-danger-soft: oklch(95% 0.03 25);
  --color-ok: oklch(42% 0.09 160);
  --color-ok-soft: oklch(95% 0.03 160);
  --color-shadow: oklch(24% 0.03 50 / 0.1);
  --space-md: 16px; --space-lg: 24px;
  --radius-sm: 10px; --radius-md: 14px; --radius-lg: 22px; --radius-pill: 999px;
  --touch: 44px; --vvh: 100dvh;
  --ease: cubic-bezier(0.22, 1, 0.36, 1); --dur-fast: 150ms; --dur-mid: 280ms;
  --font-display: "Avenir Next", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif;
  --font-body: "Avenir Next", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif;
}
*,*::before,*::after{box-sizing:border-box}
html,body{margin:0;min-height:100%;overflow-x:clip;color:var(--color-ink);font-family:var(--font-body);font-size:16px;line-height:1.5;-webkit-tap-highlight-color:transparent;
background:radial-gradient(800px 380px at 100% 0%,var(--color-accent-soft),transparent 55%),linear-gradient(165deg,var(--color-bg),var(--color-bg-2))}
button{font:inherit;color:inherit;appearance:none;-webkit-appearance:none;border:0;background:none;cursor:pointer;padding:0}
button:focus-visible{outline:2px solid var(--color-accent);outline-offset:2px}
.app{min-height:var(--vvh);max-width:440px;margin:0 auto;padding:calc(var(--space-md) + var(--safe-t, env(safe-area-inset-top, 0px))) var(--space-md) calc(var(--space-lg) + env(safe-area-inset-bottom,0px));display:flex;flex-direction:column;gap:var(--space-md)}
.mast{display:grid;grid-template-columns:1fr auto;gap:12px;align-items:start}
.brand{margin:0;font-family:var(--font-display);font-weight:750;font-size:clamp(1.55rem,5vw,2rem);letter-spacing:-.03em;line-height:1.15;overflow-wrap:anywhere;min-width:0}
.tagline{margin:4px 0 0;color:var(--color-muted);font-size:.9rem}
.pill{display:inline-flex;align-items:center;justify-content:center;min-height:32px;padding:0 12px;border-radius:var(--radius-pill);border:1px solid var(--color-line);background:var(--color-surface);font-size:.78rem;font-weight:650;color:var(--color-muted);white-space:nowrap;align-self:start}
.pill.is-ok{color:var(--color-ok);border-color:color-mix(in oklab,var(--color-ok) 35%,var(--color-line));background:var(--color-ok-soft)}
.pill.is-err{color:var(--color-danger);border-color:color-mix(in oklab,var(--color-danger) 35%,var(--color-line));background:var(--color-danger-soft)}
.banner{padding:12px 14px;border-radius:var(--radius-md);border:1px solid color-mix(in oklab,var(--color-warn) 40%,var(--color-line));background:var(--color-warn-soft);color:var(--color-warn);font-size:.9rem}
.banner[hidden],.toast[hidden],#btn-settings[hidden],#log-empty[hidden]{display:none!important}
.toast{position:sticky;top:calc(8px + var(--safe-t, env(safe-area-inset-top, 0px)));z-index:40;padding:12px 14px;border-radius:var(--radius-md);background:var(--color-ink);color:var(--color-accent-ink);font-size:.9rem;box-shadow:0 10px 28px var(--color-shadow)}
.toast.is-ok{background:var(--color-ok)}.toast.is-err{background:var(--color-danger)}.toast.is-busy{background:var(--color-accent)}
.stage{background:var(--color-surface);border:1px solid var(--color-line);border-radius:var(--radius-lg);box-shadow:0 14px 36px var(--color-shadow);padding:var(--space-lg) var(--space-md)}
.stage-kicker{margin:0 0 8px;font-size:.78rem;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:var(--color-accent)}
.stage-title{margin:0;font-family:var(--font-display);font-weight:750;font-size:clamp(1.25rem,4vw,1.55rem);letter-spacing:-.02em}
.stage-lead{margin:8px 0 16px;color:var(--color-muted);font-size:.9rem}
.hold{width:100%;min-height:72px;border-radius:var(--radius-lg);background:var(--color-accent);color:var(--color-accent-ink);font-weight:750;font-size:1.05rem;touch-action:none;user-select:none;transition:background var(--dur-fast) var(--ease),box-shadow var(--dur-fast) var(--ease)}
.hold.is-on{background:var(--color-danger);color:#fff;box-shadow:0 0 0 4px color-mix(in oklab,var(--color-danger) 22%,transparent);animation:pocket-voice-hold-pulse 1.2s ease infinite}
.hold.is-preparing{background:var(--color-warn);color:#fff;box-shadow:none;animation:none}
.hold:disabled{opacity:.45;cursor:not-allowed}
.btn{display:inline-flex;align-items:center;justify-content:center;min-height:var(--touch);padding:0 18px;border-radius:var(--radius-md);font-weight:700;margin-top:10px}
.btn-ghost{background:transparent;border:1px solid var(--color-line);color:var(--color-ink)}
.btn-block{width:100%}
.transcript{margin:12px 0 0;padding:14px;border-radius:var(--radius-md);border:1px solid var(--color-line);background:var(--color-result);font-size:1.05rem;min-height:72px}
.log{list-style:none;margin:12px 0 0;padding:0;display:flex;flex-direction:column;gap:8px}
.log-item{display:grid;gap:2px;padding:12px 14px;border-radius:var(--radius-md);border:1px solid var(--color-line);background:var(--color-input)}
.log-item strong{font-size:.95rem}.log-item span{font-size:.82rem;color:var(--color-muted)}
.empty{margin:12px 0 0;text-align:center;color:var(--color-muted);font-size:.92rem}
.colophon{margin:0;text-align:center;color:var(--color-muted);font-size:.78rem}
`,"voice-listening.css":`/* Shared hold-to-talk pulse + leftover strip styles (status copy lives on the button). */
.voice-listening-strip {
  display: none;
  align-items: center;
  gap: 10px;
  min-height: 44px;
  padding: 10px 14px;
  border-radius: 8px;
  border: 1px solid
    color-mix(
      in srgb,
      var(--voice-listen-accent, var(--color-danger, #c0392b)) 30%,
      var(--voice-listen-border, var(--color-border, var(--color-line, #ccc)))
    );
  background: color-mix(
    in srgb,
    var(--voice-listen-accent, var(--color-danger, #c0392b)) 8%,
    var(--voice-listen-bg, var(--color-bg-panel, var(--color-danger-soft, #fdecea)))
  );
  color: var(--voice-listen-accent, var(--color-danger, #c0392b));
  font-size: 0.9rem;
  font-weight: 650;
}

.voice-listening-strip.is-visible,
.voice-listening-strip:not([hidden]) {
  display: flex;
}

.voice-listening-strip[hidden] {
  display: none !important;
}

/* Spectrum only while actively recording — see .is-listening on the strip. */
.voice-listening-strip:not(.is-listening) .voice-listening-dot,
.voice-listening-strip:not(.is-listening) .voice-listening-bars {
  display: none;
}

.voice-listening-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: currentColor;
  flex-shrink: 0;
  animation: pocket-voice-listen-pulse 900ms ease infinite;
}

.voice-listening-bars {
  display: inline-flex;
  align-items: flex-end;
  gap: 3px;
  height: 18px;
  flex-shrink: 0;
}

.voice-listening-bars span {
  display: block;
  width: 3px;
  border-radius: 2px;
  background: currentColor;
  transform-origin: bottom center;
  animation: pocket-voice-listen-bar 680ms ease-in-out infinite;
}

.voice-listening-bars span:nth-child(1) {
  height: 8px;
  animation-delay: 0ms;
}

.voice-listening-bars span:nth-child(2) {
  height: 14px;
  animation-delay: 120ms;
}

.voice-listening-bars span:nth-child(3) {
  height: 10px;
  animation-delay: 240ms;
}

.voice-listening-bars span:nth-child(4) {
  height: 16px;
  animation-delay: 360ms;
}

.voice-listening-bars span:nth-child(5) {
  height: 9px;
  animation-delay: 480ms;
}

.voice-listening-spinner {
  display: none;
  width: 16px;
  height: 16px;
  border: 2px solid color-mix(in srgb, currentColor 24%, transparent);
  border-top-color: currentColor;
  border-radius: 50%;
  flex-shrink: 0;
  animation: pocket-voice-listen-spin 0.7s linear infinite;
}

.voice-listening-strip.is-recognizing .voice-listening-spinner {
  display: block;
}

.voice-listening-text {
  min-width: 0;
  flex: 1 1 auto;
}

.voice-listening-live {
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  overflow: hidden;
  font-weight: 650;
}

.voice-listening-hint {
  margin: 0;
  font-size: 0.78rem;
  font-weight: 500;
  opacity: 0.85;
}

@keyframes pocket-voice-listen-pulse {
  0%,
  100% {
    opacity: 0.4;
    transform: scale(0.85);
  }

  50% {
    opacity: 1;
    transform: scale(1);
  }
}

@keyframes pocket-voice-listen-bar {
  0%,
  100% {
    transform: scaleY(0.45);
    opacity: 0.55;
  }

  50% {
    transform: scaleY(1);
    opacity: 1;
  }
}

@keyframes pocket-voice-listen-spin {
  to {
    transform: rotate(360deg);
  }
}

.voice-first-hold.has-live,
.vf-hold.has-live,
.speech-test-hold.has-live,
.hold.has-live {
  letter-spacing: 0;
  padding: 8px 12px;
  line-height: 1.35;
  white-space: normal;
  max-height: 4.2em;
  overflow: hidden;
}

@keyframes pocket-voice-hold-pulse {
  0%,
  100% {
    box-shadow: 0 0 0 3px
      color-mix(in srgb, var(--color-danger, #c0392b) 18%, transparent);
  }

  50% {
    box-shadow: 0 0 0 6px color-mix(in srgb, var(--color-danger, #c0392b) 6%, transparent);
  }
}

@media (prefers-reduced-motion: reduce) {
  .voice-listening-dot,
  .voice-listening-bars span,
  .voice-listening-spinner,
  .voice-first-hold.is-recording,
  .voice-first-hold.is-busy,
  .vf-hold.is-recording,
  .vf-hold.is-busy,
  .speech-test-hold.is-on,
  .hold.is-on {
    animation: none !important;
  }
}
`},requestedCapabilities:[{connectionId:`sepzok-speech`,capabilities:[`speech_recognize`],description:`语音识别`}]},"demo-speech-tts":{entry:`index.html`,files:{"index.html":`<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover, interactive-widget=resizes-content" />
  <meta name="color-scheme" content="light" />
  <title>语音输出</title>
  <link rel="stylesheet" href="./styles.css" />
</head>
<body>
  <div class="app" id="app">
    <header class="mast">
      <div>
        <p class="brand">语音输出</p>
        <p class="tagline">把文字合成语音并播放</p>
      </div>
      <span class="pill" id="cap-pill">检测中</span>
    </header>
    <section class="provider-stage">
      <p class="provider-kicker">合成供应商</p>
      <div class="provider-row" id="provider-row" role="tablist" aria-label="合成供应商"></div>
      <p class="provider-hint" id="provider-hint" hidden></p>
    </section>
    <section class="provider-stage" id="speaker-stage" hidden>
      <p class="provider-kicker">音色</p>
      <div class="provider-row" id="speaker-groups" role="tablist" aria-label="音色分组"></div>
      <div class="provider-row speaker-row" id="speaker-row" role="radiogroup" aria-label="音色"></div>
      <p class="provider-hint" id="speaker-hint" hidden></p>
    </section>
    <div class="banner" id="api-banner" hidden></div>
    <div class="toast" id="toast" role="status" aria-live="polite" hidden></div>
    <section class="stage">
      <p class="stage-kicker">合成</p>
      <h1 class="stage-title">朗读这段话</h1>
      <p class="stage-lead">走宿主 sepzok.speech.speak。可在上方切换供应商和音色。未配对或未授权时诚实失败。</p>
      <label class="field-label" for="text">文本</label>
      <textarea id="text" rows="4" maxlength="400" autocomplete="off">你好，这是语音输出演示。</textarea>
      <div class="btn-row">
        <button type="button" class="btn btn-primary" id="btn-speak">朗读</button>
        <button type="button" class="btn btn-ghost" id="btn-stop">停止</button>
      </div>
    </section>
    <section class="stage">
      <p class="stage-kicker">播放</p>
      <h2 class="stage-title stage-title-sm">状态</h2>
      <p class="transcript" id="status">尚未合成。</p>
      <ul class="log" id="log"></ul>
      <p class="empty" id="log-empty">还没有记录。</p>
    </section>
    <footer class="colophon">语音输出 · sepzok.speech.speak · 勿硬编码密钥</footer>
  </div>
  <script src="./speech-surface-errors.js"><\/script>
  <script src="./speech-provider-ui.js"><\/script>
  <script src="./speech-speaker-ui.js"><\/script>
  <script src="./main.js"><\/script>
</body>
</html>
`,"main.js":`/**
 * 语音输出 — sepzok.speech.speak
 * storage: sepzap-demo-speech-tts-
 */
var PREFIX = 'sepzap-demo-speech-tts-';
var KEYS = { draft: PREFIX + 'draft', log: PREFIX + 'log' };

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
    toast('本地保存失败', 'error');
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
      return;
    }
    root.style.setProperty('--vvh', vv.height + 'px');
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
    if (!t.matches('textarea')) return;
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
function hasSpeak() {
  return typeof sepzok !== 'undefined' && sepzok.speech && typeof sepzok.speech.speak === 'function';
}
function hasProviderBridge() {
  return typeof sepzok !== 'undefined' && sepzok.speech &&
    typeof sepzok.speech.getProviders === 'function';
}
function formatSpeakError(err) {
  if (typeof formatSpeechSurfaceError === 'function') {
    return formatSpeechSurfaceError(err, 'tts');
  }
  return err && err.message ? err.message : '合成失败';
}
function selectedTtsProvider(view) {
  if (!view || !Array.isArray(view.options)) return null;
  for (var i = 0; i < view.options.length; i += 1) {
    if (view.options[i].id === view.selectedId) return view.options[i];
  }
  return null;
}
async function refreshSpeakReadiness() {
  var pill = byId('cap-pill');
  if (!pill) return;
  pill.classList.remove('is-ok', 'is-err');
  if (!hasSpeak()) {
    showBanner('当前无语音合成桥。请登录线上服务、配对网关并授权 sepzok-speech；勿硬编码 Key。');
    pill.textContent = '未连接';
    pill.classList.add('is-err');
    return;
  }
  if (!hasProviderBridge()) {
    showBanner('');
    pill.textContent = '已连接';
    pill.classList.add('is-ok');
    return;
  }
  try {
    var view = await sepzok.speech.getProviders('tts');
    var selected = selectedTtsProvider(view);
    if (selected && !selected.ready) {
      pill.textContent = '未就绪';
      pill.classList.add('is-err');
      showBanner(
        selected.hint ||
          '当前合成供应商未就绪。请到设置 → 语音下载朗读模型，或切换为豆包云合成。',
      );
      return;
    }
    showBanner('');
    pill.textContent = '已连接';
    pill.classList.add('is-ok');
  } catch (err) {
    showBanner('');
    pill.textContent = '已连接';
    pill.classList.add('is-ok');
  }
}
function renderLog(list) {
  var ul = byId('log');
  var empty = byId('log-empty');
  ul.textContent = '';
  if (!list.length) { empty.hidden = false; return; }
  empty.hidden = true;
  list.slice(0, 8).forEach(function (row) {
    var li = document.createElement('li');
    li.className = 'log-item';
    var strong = document.createElement('strong');
    strong.textContent = row.text;
    var span = document.createElement('span');
    span.textContent = row.at;
    li.appendChild(strong);
    li.appendChild(span);
    ul.appendChild(li);
  });
}
function pushLog(text) {
  var list = loadJSON(KEYS.log, []);
  if (!Array.isArray(list)) list = [];
  list.unshift({ text: text, at: new Date().toLocaleString('zh-CN') });
  saveJSON(KEYS.log, list.slice(0, 20));
  renderLog(list.slice(0, 8));
}

installKeyboardAssist();
var player = new Audio();
var speaking = false;
var textEl = byId('text');
var speakBtn = byId('btn-speak');
var stopBtn = byId('btn-stop');
var statusEl = byId('status');

textEl.value = loadJSON(KEYS.draft, textEl.value) || textEl.value;
void refreshSpeakReadiness();
renderLog(loadJSON(KEYS.log, []));
if (typeof installSpeechProviderSwitcher === 'function') {
  installSpeechProviderSwitcher('tts', toast);
  if (typeof sepzok !== 'undefined' && sepzok.speech &&
    typeof sepzok.speech.onProvidersChange === 'function') {
    sepzok.speech.onProvidersChange(function () {
      void refreshSpeakReadiness();
    });
  }
}
if (typeof installSpeechSpeakerSwitcher === 'function') {
  installSpeechSpeakerSwitcher(toast);
}

textEl.addEventListener('input', function () {
  saveJSON(KEYS.draft, textEl.value);
});

function stopPlayback() {
  try { player.pause(); } catch (e) { /* ignore */ }
  player.removeAttribute('src');
  speaking = false;
  speakBtn.disabled = false;
}

stopBtn.addEventListener('click', function () {
  stopPlayback();
  statusEl.textContent = '已停止。';
  toast('已停止', 'ok');
});

speakBtn.addEventListener('click', async function () {
  var text = textEl.value.trim();
  if (!text) { toast('请先输入要朗读的文字', 'error'); return; }
  saveJSON(KEYS.draft, text);
  if (!hasSpeak()) { toast('无 sepzok.speech.speak', 'error'); return; }
  if (hasProviderBridge()) {
    try {
      var view = await sepzok.speech.getProviders('tts');
      var selected = selectedTtsProvider(view);
      if (selected && !selected.ready) {
        var blocked = selected.hint ||
          '当前合成供应商未就绪。请到设置 → 语音下载朗读模型，或切换为豆包云合成。';
        statusEl.textContent = '合成失败。';
        toast(blocked, 'error');
        return;
      }
    } catch (err) {
      /* proceed — invoke will surface a mapped error */
    }
  }
  stopPlayback();
  speaking = true;
  speakBtn.disabled = true;
  statusEl.textContent = '正在合成…';
  toast('正在合成', 'busy');
  try {
    var result = await sepzok.speech.speak({ text: text });
    var url = result && result.dataUrl;
    if (!url) throw new Error('语音合成未返回音频');
    player.src = url;
    await player.play();
    statusEl.textContent = '正在播放。';
    pushLog(text.length > 40 ? text.slice(0, 40) + '…' : text);
    toast('开始播放', 'ok');
    player.onended = function () {
      speaking = false;
      speakBtn.disabled = false;
      statusEl.textContent = '播放结束。';
    };
  } catch (err) {
    speaking = false;
    speakBtn.disabled = false;
    statusEl.textContent = '合成失败。';
    toast(formatSpeakError(err), 'error');
    void refreshSpeakReadiness();
  }
});
`,"speech-provider-ui.js":`/**
 * Shared supplier switcher for speech demos.
 * Requires sepzok.speech.getProviders / selectProvider / onProvidersChange.
 */
(function (global) {
  function byId(id) {
    return document.getElementById(id);
  }

  function renderProviders(view, toast) {
    var row = byId('provider-row');
    var hint = byId('provider-hint');
    if (!row) return;
    row.textContent = '';
    if (!view || !Array.isArray(view.options) || !view.options.length) return;
    view.options.forEach(function (opt) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'provider-chip' + (view.selectedId === opt.id ? ' is-active' : '');
      if (!opt.ready) btn.classList.add('is-muted');
      btn.setAttribute('role', 'tab');
      btn.setAttribute('aria-selected', view.selectedId === opt.id ? 'true' : 'false');
      btn.textContent = opt.label;
      btn.addEventListener('click', function () {
        void selectProvider(opt, toast);
      });
      row.appendChild(btn);
    });
    var selected = null;
    for (var i = 0; i < view.options.length; i += 1) {
      if (view.options[i].id === view.selectedId) selected = view.options[i];
    }
    if (hint) {
      if (selected && !selected.ready && selected.hint) {
        hint.textContent = selected.hint;
        hint.hidden = false;
      } else {
        hint.hidden = true;
        hint.textContent = '';
      }
    }
  }

  function hasProviderBridge() {
    return typeof sepzok !== 'undefined' && sepzok.speech &&
      typeof sepzok.speech.getProviders === 'function' &&
      typeof sepzok.speech.selectProvider === 'function';
  }

  async function refreshProviders(kind, toast) {
    if (!hasProviderBridge()) return;
    try {
      renderProviders(await sepzok.speech.getProviders(kind), toast);
    } catch (err) {
      var hint = byId('provider-hint');
      if (hint) {
        hint.textContent = err && err.message ? err.message : '无法读取供应商列表';
        hint.hidden = false;
      }
    }
  }

  async function selectProvider(opt, toast) {
    if (!hasProviderBridge()) return;
    try {
      var view = await sepzok.speech.selectProvider(window.__sepzokSpeechProviderKind, opt.id);
      renderProviders(view, toast);
      if (toast) toast('已切换为「' + opt.label + '」', 'ok');
    } catch (err) {
      if (toast) toast(err && err.message ? err.message : '切换失败', 'error');
    }
  }

  global.installSpeechProviderSwitcher = function (kind, toast) {
    window.__sepzokSpeechProviderKind = kind === 'tts' ? 'tts' : 'asr';
    void refreshProviders(window.__sepzokSpeechProviderKind, toast);
    if (typeof sepzok !== 'undefined' && sepzok.speech &&
      typeof sepzok.speech.onProvidersChange === 'function') {
      sepzok.speech.onProvidersChange(function () {
        void refreshProviders(window.__sepzokSpeechProviderKind, toast);
      });
    }
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'visible') {
        void refreshProviders(window.__sepzokSpeechProviderKind, toast);
      }
    });
  };
})(typeof window !== 'undefined' ? window : globalThis);
`,"speech-speaker-ui.js":`/**
 * Shared voice switcher for speech TTS demos.
 * Requires sepzok.speech.getSpeakers / selectSpeaker / onProvidersChange.
 */
(function (global) {
  function byId(id) {
    return document.getElementById(id);
  }

  function hasSpeakerBridge() {
    return typeof sepzok !== 'undefined' && sepzok.speech &&
      typeof sepzok.speech.getSpeakers === 'function' &&
      typeof sepzok.speech.selectSpeaker === 'function';
  }

  function renderSpeakers(view, toast) {
    var groupsEl = byId('speaker-groups');
    var row = byId('speaker-row');
    var hint = byId('speaker-hint');
    var stage = byId('speaker-stage');
    if (!row) return;
    row.textContent = '';
    if (groupsEl) groupsEl.textContent = '';
    if (!view || !Array.isArray(view.options) || !view.options.length) {
      if (stage) stage.hidden = true;
      if (hint) {
        hint.textContent = '当前朗读方式还没有可选音色。';
        hint.hidden = false;
      }
      return;
    }
    if (stage) stage.hidden = false;
    var groups = Array.isArray(view.groups) ? view.groups : [];
    var selected = null;
    for (var i = 0; i < view.options.length; i += 1) {
      if (view.options[i].id === view.selectedId) selected = view.options[i];
    }
    var group = window.__sepzokSpeechSpeakerGroup || '';
    if (!groups.some(function (g) { return g.id === group; })) {
      group = (selected && selected.group) || (groups[0] && groups[0].id) || '';
      window.__sepzokSpeechSpeakerGroup = group;
    }
    if (groups.length > 1 && groupsEl) {
      groups.forEach(function (g) {
        var tab = document.createElement('button');
        tab.type = 'button';
        tab.className = 'provider-chip' + (g.id === group ? ' is-active' : '');
        tab.setAttribute('role', 'tab');
        tab.setAttribute('aria-selected', g.id === group ? 'true' : 'false');
        tab.textContent = g.label;
        tab.addEventListener('click', function () {
          window.__sepzokSpeechSpeakerGroup = g.id;
          renderSpeakers(view, toast);
        });
        groupsEl.appendChild(tab);
      });
    }
    view.options.forEach(function (opt) {
      if (group && opt.group && opt.group !== group) return;
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'provider-chip' + (view.selectedId === opt.id ? ' is-active' : '');
      btn.setAttribute('role', 'radio');
      btn.setAttribute('aria-checked', view.selectedId === opt.id ? 'true' : 'false');
      btn.textContent = opt.label;
      btn.addEventListener('click', function () {
        void selectSpeaker(opt, toast);
      });
      row.appendChild(btn);
    });
    if (hint) {
      hint.hidden = true;
      hint.textContent = '';
    }
  }

  async function refreshSpeakers(toast) {
    if (!hasSpeakerBridge()) return;
    try {
      renderSpeakers(await sepzok.speech.getSpeakers(), toast);
    } catch (err) {
      var hint = byId('speaker-hint');
      if (hint) {
        hint.textContent = err && err.message ? err.message : '无法读取音色列表';
        hint.hidden = false;
      }
    }
  }

  async function selectSpeaker(opt, toast) {
    if (!hasSpeakerBridge()) return;
    try {
      var view = await sepzok.speech.selectSpeaker(opt.id);
      renderSpeakers(view, toast);
      if (toast) toast('已切换为「' + opt.label + '」', 'ok');
    } catch (err) {
      if (toast) toast(err && err.message ? err.message : '切换音色失败', 'error');
    }
  }

  global.installSpeechSpeakerSwitcher = function (toast) {
    void refreshSpeakers(toast);
    if (typeof sepzok !== 'undefined' && sepzok.speech &&
      typeof sepzok.speech.onProvidersChange === 'function') {
      sepzok.speech.onProvidersChange(function () {
        void refreshSpeakers(toast);
      });
    }
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'visible') void refreshSpeakers(toast);
    });
  };
})(typeof window !== 'undefined' ? window : globalThis);
`,"styles.css":`/* Hallmark · voice-out · Recital Amber · light paper */
:root {
  --color-bg: oklch(96.8% 0.025 85);
  --color-bg-2: oklch(93% 0.035 80);
  --color-ink: oklch(25% 0.04 55);
  --color-muted: oklch(46% 0.03 60);
  --color-line: oklch(86% 0.03 80);
  --color-accent: oklch(52% 0.13 55);
  --color-accent-ink: oklch(99% 0.01 90);
  --color-accent-soft: oklch(94% 0.05 80);
  --color-surface: oklch(99.5% 0.008 90);
  --color-input: oklch(98% 0.012 85);
  --color-result: oklch(97% 0.015 80);
  --color-warn: oklch(48% 0.1 70);
  --color-warn-soft: oklch(95% 0.04 85);
  --color-danger: oklch(48% 0.14 25);
  --color-danger-soft: oklch(95% 0.03 25);
  --color-ok: oklch(42% 0.09 160);
  --color-ok-soft: oklch(95% 0.03 160);
  --color-shadow: oklch(25% 0.04 55 / 0.1);
  --space-md: 16px; --space-lg: 24px;
  --radius-sm: 10px; --radius-md: 14px; --radius-lg: 22px; --radius-pill: 999px;
  --touch: 44px; --vvh: 100dvh;
  --ease: cubic-bezier(0.22, 1, 0.36, 1); --dur-fast: 150ms; --dur-mid: 280ms;
  --font-display: "Avenir Next", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif;
  --font-body: "Avenir Next", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif;
}
*,*::before,*::after{box-sizing:border-box}
html,body{margin:0;min-height:100%;overflow-x:clip;color:var(--color-ink);font-family:var(--font-body);font-size:16px;line-height:1.5;-webkit-tap-highlight-color:transparent;
background:radial-gradient(800px 380px at 100% 0%,var(--color-accent-soft),transparent 55%),linear-gradient(165deg,var(--color-bg),var(--color-bg-2))}
button,textarea{font:inherit;color:inherit;appearance:none;-webkit-appearance:none}
button{border:0;background:none;cursor:pointer;padding:0}
textarea{width:100%;border:1px solid var(--color-line);border-radius:var(--radius-sm);padding:10px 14px;background:var(--color-input);min-height:var(--touch);resize:vertical;line-height:1.45}
textarea:focus-visible,button:focus-visible{outline:2px solid var(--color-accent);outline-offset:2px}
.app{min-height:var(--vvh);max-width:440px;margin:0 auto;padding:calc(var(--space-md) + var(--safe-t, env(safe-area-inset-top, 0px))) var(--space-md) calc(var(--space-lg) + env(safe-area-inset-bottom,0px));display:flex;flex-direction:column;gap:var(--space-md)}
.mast{display:grid;grid-template-columns:1fr auto;gap:12px;align-items:start}
.brand{margin:0;font-family:var(--font-display);font-weight:750;font-size:clamp(1.55rem,5vw,2rem);letter-spacing:-.03em;line-height:1.15;overflow-wrap:anywhere;min-width:0}
.tagline{margin:4px 0 0;color:var(--color-muted);font-size:.9rem}
.pill{display:inline-flex;align-items:center;justify-content:center;min-height:32px;padding:0 12px;border-radius:var(--radius-pill);border:1px solid var(--color-line);background:var(--color-surface);font-size:.78rem;font-weight:650;color:var(--color-muted);white-space:nowrap;align-self:start}
.pill.is-ok{color:var(--color-ok);border-color:color-mix(in oklab,var(--color-ok) 35%,var(--color-line));background:var(--color-ok-soft)}
.pill.is-err{color:var(--color-danger);border-color:color-mix(in oklab,var(--color-danger) 35%,var(--color-line));background:var(--color-danger-soft)}
.provider-stage{background:var(--color-surface);border:1px solid var(--color-line);border-radius:var(--radius-lg);padding:14px var(--space-md);box-shadow:0 8px 24px var(--color-shadow)}
.provider-kicker{margin:0 0 10px;font-size:.78rem;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:var(--color-accent)}
.provider-row{display:flex;flex-wrap:wrap;gap:8px;align-items:start}
.provider-chip{min-height:var(--touch);padding:0 14px;border-radius:var(--radius-pill);border:1px solid var(--color-line);background:var(--color-input);font-weight:700;font-size:.88rem;transition:background var(--dur-fast) var(--ease),border-color var(--dur-fast) var(--ease),color var(--dur-fast) var(--ease)}
.provider-chip.is-active{background:var(--color-accent);border-color:var(--color-accent);color:var(--color-accent-ink)}
.provider-chip.is-muted{opacity:.72}
.provider-hint{margin:10px 0 0;color:var(--color-warn);font-size:.86rem}
.speaker-row{max-height:calc(var(--touch) * 4.5);overflow:auto;overscroll-behavior:contain}
.banner{padding:12px 14px;border-radius:var(--radius-md);border:1px solid color-mix(in oklab,var(--color-warn) 40%,var(--color-line));background:var(--color-warn-soft);color:var(--color-warn);font-size:.9rem}
.banner[hidden],.toast[hidden],#log-empty[hidden],#provider-hint[hidden],#provider-row:empty,#speaker-hint[hidden],#speaker-stage[hidden],#speaker-groups:empty{display:none!important}
.toast{position:sticky;top:calc(8px + var(--safe-t, env(safe-area-inset-top, 0px)));z-index:40;padding:12px 14px;border-radius:var(--radius-md);background:var(--color-ink);color:var(--color-accent-ink);font-size:.9rem;box-shadow:0 10px 28px var(--color-shadow)}
.toast.is-ok{background:var(--color-ok)}.toast.is-err{background:var(--color-danger)}.toast.is-busy{background:var(--color-accent)}
.stage{background:var(--color-surface);border:1px solid var(--color-line);border-radius:var(--radius-lg);box-shadow:0 14px 36px var(--color-shadow);padding:var(--space-lg) var(--space-md)}
.stage-kicker{margin:0 0 8px;font-size:.78rem;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:var(--color-accent)}
.stage-title{margin:0;font-family:var(--font-display);font-weight:750;font-size:clamp(1.25rem,4vw,1.55rem);letter-spacing:-.02em}
.stage-title-sm{font-size:1.2rem}
.stage-lead{margin:8px 0 16px;color:var(--color-muted);font-size:.9rem}
.field-label{display:block;margin:0 0 8px;font-size:.9rem;font-weight:650}
.btn{display:inline-flex;align-items:center;justify-content:center;min-height:var(--touch);padding:0 18px;border-radius:var(--radius-md);font-weight:700}
.btn:disabled{opacity:.45;cursor:not-allowed}
.btn-primary{background:var(--color-accent);color:var(--color-accent-ink)}
.btn-ghost{background:transparent;border:1px solid var(--color-line);color:var(--color-ink)}
.btn-row{display:flex;flex-wrap:wrap;gap:8px;margin-top:14px}.btn-row .btn{flex:1 1 120px}
.transcript{margin:12px 0 0;padding:14px;border-radius:var(--radius-md);border:1px solid var(--color-line);background:var(--color-result);font-size:1.05rem;min-height:56px}
.log{list-style:none;margin:12px 0 0;padding:0;display:flex;flex-direction:column;gap:8px}
.log-item{display:grid;gap:2px;padding:12px 14px;border-radius:var(--radius-md);border:1px solid var(--color-line);background:var(--color-input)}
.log-item strong{font-size:.95rem}.log-item span{font-size:.82rem;color:var(--color-muted)}
.empty{margin:12px 0 0;text-align:center;color:var(--color-muted);font-size:.92rem}
.colophon{margin:0;text-align:center;color:var(--color-muted);font-size:.78rem}
`},requestedCapabilities:[{connectionId:`sepzok-speech`,capabilities:[`speech_synthesis`],description:`语音播放`}]},"demo-status-bar":{entry:`index.html`,files:{"index.html":`<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover, interactive-widget=resizes-content" />
  <meta name="color-scheme" content="dark" />
  <title>状态栏主题</title>
  <link rel="stylesheet" href="./styles.css" />
</head>
<body>
  <div class="app" id="app">
    <header class="mast">
      <div>
        <p class="brand">状态栏主题</p>
        <p class="tagline">颜色跟随 themeColor</p>
      </div>
      <span class="pill" id="cap-pill">预览</span>
    </header>
    <div class="banner" id="api-banner" hidden></div>
    <div class="toast" id="toast" role="status" aria-live="polite" hidden></div>
    <section class="stage">
      <div class="pulse-bar" aria-hidden="true"></div>
      <p class="stage-kicker">预览</p>
      <h1 class="stage-title">本页背景与主题色连续</h1>
      <p class="stage-lead">状态栏颜色跟随应用 themeColor / colorScheme。勿从 iframe 调系统 UI；须包元数据声明。</p>
      <div class="phone-bar" id="bar-label">STATUS BAR</div>
      <div class="preview-body">
        <p style="margin:0 0 8px;font-weight:700">本地色板预览</p>
        <p class="tagline" id="theme-hint" style="margin:0">themeColor #0b6e4f · colorScheme dark</p>
      </div>
      <p class="field-label">点选色板</p>
      <div class="swatches" id="swatches" role="group" aria-label="主题色">
        <button type="button" class="swatch is-on" data-color="#0b6e4f" data-scheme="dark" style="background:#0b6e4f" aria-label="青绿"></button>
        <button type="button" class="swatch" data-color="#1d3557" data-scheme="dark" style="background:#1d3557" aria-label="深蓝"></button>
        <button type="button" class="swatch" data-color="#f4f6fa" data-scheme="light" style="background:#f4f6fa" aria-label="浅色"></button>
        <button type="button" class="swatch" data-color="#7c2d12" data-scheme="dark" style="background:#7c2d12" aria-label="赭石"></button>
      </div>
      <button type="button" class="btn btn-primary btn-block" id="btn-note">记下说明</button>
      <ul class="log" id="log"></ul>
      <p class="empty" id="log-empty" hidden>还没有记录。</p>
    </section>
    <footer class="colophon">状态栏主题 · themeColor · 数据只在本机</footer>
  </div>
  <script src="./main.js"><\/script>
</body>
</html>
`,"main.js":`/** 状态栏主题 — commercial */
var PREFIX = 'sepzap-demo-status-bar-';
var KEYS = { draft: PREFIX + 'draft', log: PREFIX + 'log', seeded: PREFIX + 'seeded' };
var theme = { themeColor: '#0b6e4f', colorScheme: 'dark' };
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

function applyPreview() {
  var ink = theme.colorScheme === 'dark' ? '#f4fff9' : '#1a2430';
  document.documentElement.style.setProperty('--preview-bar', theme.themeColor);
  document.documentElement.style.setProperty('--preview-ink', ink);
  document.body.style.background = theme.themeColor;
  byId('theme-hint').textContent = 'themeColor ' + theme.themeColor + ' · colorScheme ' + theme.colorScheme;
  document.querySelectorAll('#swatches .swatch').forEach(function (btn) {
    btn.classList.toggle('is-on', btn.getAttribute('data-color') === theme.themeColor);
  });
  byId('cap-pill').textContent = theme.colorScheme;
  byId('cap-pill').classList.add('is-ok');
}
installKeyboardAssist();
if (!loadJSON(KEYS.seeded, false)) {
  saveJSON(KEYS.draft, theme);
  saveJSON(KEYS.log, [{ id: 'seed-sb1', title: '示例主题', detail: '#0b6e4f · dark', at: Date.now() - 3000000, ok: true }]);
  saveJSON(KEYS.seeded, true);
}
theme = loadJSON(KEYS.draft, theme) || theme;
renderLog(loadJSON(KEYS.log, []));
showBanner('点选色板仅本地预览；真机状态栏仍靠包元数据 themeColor / colorScheme。');
applyPreview();
toast('本地预览已更新', 'ok');
byId('swatches').addEventListener('click', function (e) {
  var btn = e.target.closest('.swatch');
  if (!btn) return;
  theme = {
    themeColor: btn.getAttribute('data-color') || '#0b6e4f',
    colorScheme: btn.getAttribute('data-scheme') || 'dark',
  };
  applyPreview();
  toast('已切换预览色', 'ok');
});
byId('btn-note').onclick = function () {
  saveJSON(KEYS.draft, theme);
  pushLog({ id: uid(), title: '已记下主题', detail: theme.themeColor + ' · ' + theme.colorScheme, at: Date.now(), ok: true });
  toast('已写入本地说明', 'ok');
};
`,"styles.css":`/* Hallmark · pre-emit critique: P5 H5 E5 S5 R5 V5
 * macrostructure: Theme preview · theme: Forest Bar · accent: deep-teal
 */
:root {
  --color-bg: oklch(18% 0.04 160);
  --color-bg-2: oklch(14% 0.04 155);
  --color-ink: oklch(96% 0.02 150);
  --color-muted: oklch(74% 0.03 155);
  --color-line: oklch(32% 0.04 155);
  --color-accent: oklch(62% 0.12 160);
  --color-accent-ink: oklch(14% 0.03 160);
  --color-accent-soft: oklch(28% 0.05 160);
  --color-surface: oklch(22% 0.035 155);
  --color-input: oklch(20% 0.03 155);
  --color-chip: oklch(26% 0.035 155);
  --color-result: oklch(17% 0.03 155);
  --color-warn: oklch(78% 0.12 80);
  --color-warn-soft: oklch(28% 0.05 80);
  --color-danger: oklch(70% 0.16 25);
  --color-danger-soft: oklch(28% 0.05 25);
  --color-ok: oklch(75% 0.12 160);
  --color-ok-soft: oklch(28% 0.05 160);
  --color-shadow: oklch(0% 0 0 / 0.35);
  --space-md: 16px; --space-lg: 24px;
  --radius-sm: 10px; --radius-md: 14px; --radius-lg: 22px; --radius-pill: 999px;
  --touch: 44px; --vvh: 100dvh; --vv-offset-top: 0px;
  --ease: cubic-bezier(0.22, 1, 0.36, 1); --dur-fast: 150ms; --dur-mid: 280ms;
  --font-display: "Avenir Next", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif;
  --font-body: "Avenir Next", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif;
  --font-mono: "SF Mono", "Menlo", "Consolas", "PingFang SC", monospace;
}
*,*::before,*::after{box-sizing:border-box}
html,body{margin:0;min-height:100%;overflow-x:clip;color:var(--color-ink);font-family:var(--font-body);font-size:16px;line-height:1.5;-webkit-tap-highlight-color:transparent;
background:radial-gradient(800px 380px at 100% 0%,var(--color-accent-soft),transparent 55%),linear-gradient(165deg,var(--color-bg),var(--color-bg-2))}
button,input,textarea{font:inherit;color:inherit;appearance:none;-webkit-appearance:none}
button{border:0;background:none;cursor:pointer;padding:0}
input,textarea{width:100%;border:1px solid var(--color-line);border-radius:var(--radius-sm);padding:10px 14px;background:var(--color-input);min-height:var(--touch)}
textarea{resize:vertical;line-height:1.45}
input:focus-visible,textarea:focus-visible,button:focus-visible{outline:2px solid var(--color-accent);outline-offset:2px}
.app{min-height:var(--vvh);max-width:440px;margin:0 auto;padding:calc(var(--space-md) + var(--safe-t, env(safe-area-inset-top, 0px))) var(--space-md) calc(var(--space-lg) + env(safe-area-inset-bottom,0px));display:flex;flex-direction:column;gap:var(--space-md)}
.app.is-wide{max-width:720px}
.mast{display:grid;grid-template-columns:1fr auto;gap:12px;align-items:start}
.brand{margin:0;font-family:var(--font-display);font-weight:750;font-size:clamp(1.55rem,5vw,2rem);letter-spacing:-.03em;line-height:1.15;font-style:normal;overflow-wrap:anywhere;min-width:0}
.tagline{margin:4px 0 0;color:var(--color-muted);font-size:.9rem}
.pill{display:inline-flex;align-items:center;justify-content:center;min-height:32px;padding:0 12px;border-radius:var(--radius-pill);border:1px solid var(--color-line);background:var(--color-surface);font-size:.78rem;font-weight:650;color:var(--color-muted);white-space:nowrap;align-self:start}
.pill.is-ok{color:var(--color-ok);border-color:color-mix(in oklab,var(--color-ok) 35%,var(--color-line));background:var(--color-ok-soft)}
.pill.is-err{color:var(--color-danger);border-color:color-mix(in oklab,var(--color-danger) 35%,var(--color-line));background:var(--color-danger-soft)}
.banner{padding:12px 14px;border-radius:var(--radius-md);border:1px solid color-mix(in oklab,var(--color-warn) 40%,var(--color-line));background:var(--color-warn-soft);color:var(--color-warn);font-size:.9rem;animation:fade-up var(--dur-mid) var(--ease)}
.banner[hidden]{display:none!important}
.toast{position:sticky;top:calc(8px + var(--safe-t, env(safe-area-inset-top, 0px)));z-index:40;padding:12px 14px;border-radius:var(--radius-md);background:var(--color-ink);color:var(--color-accent-ink);font-size:.9rem;box-shadow:0 10px 28px var(--color-shadow);transition:opacity var(--dur-mid) var(--ease),transform var(--dur-mid) var(--ease)}
.toast[hidden]{display:none!important}
.toast.is-ok{background:var(--color-ok)}.toast.is-err{background:var(--color-danger)}.toast.is-busy{background:var(--color-accent)}
.stage{background:var(--color-surface);border:1px solid var(--color-line);border-radius:var(--radius-lg);box-shadow:0 1px 0 oklch(28% .03 40 / .03),0 14px 36px var(--color-shadow);padding:var(--space-lg) var(--space-md);animation:fade-up var(--dur-mid) var(--ease)}
.stage-kicker{margin:0 0 8px;font-size:.78rem;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:var(--color-accent)}
.stage-title{margin:0;font-family:var(--font-display);font-weight:750;font-size:clamp(1.25rem,4vw,1.55rem);letter-spacing:-.02em;font-style:normal}
.stage-lead{margin:8px 0 16px;color:var(--color-muted);font-size:.9rem}
.field-label{display:block;margin:0 0 8px;font-size:.9rem;font-weight:650}
.btn{display:inline-flex;align-items:center;justify-content:center;min-height:var(--touch);padding:0 18px;border-radius:var(--radius-md);font-weight:700;transition:transform var(--dur-fast) var(--ease),opacity var(--dur-fast) var(--ease)}
.btn:active{transform:translateY(1px)}.btn:disabled{opacity:.45;cursor:not-allowed}
.btn-primary{background:var(--color-accent);color:var(--color-accent-ink)}
.btn-ghost{background:transparent;border:1px solid var(--color-line);color:var(--color-ink)}
.btn-danger{background:var(--color-danger-soft);color:var(--color-danger);border:1px solid color-mix(in oklab,var(--color-danger) 30%,var(--color-line))}
.btn-quiet{background:transparent;color:var(--color-muted);min-height:40px;font-weight:600}
.btn-block{width:100%}.btn-row{display:flex;flex-wrap:wrap;gap:8px}.btn-row .btn{flex:1 1 120px}
.empty{margin:0;padding:20px 12px;text-align:center;color:var(--color-muted);font-size:.92rem}
.result{margin:0;padding:12px 14px;border-radius:var(--radius-md);border:1px solid var(--color-line);background:var(--color-result);font-family:var(--font-mono);font-size:.8rem;line-height:1.45;white-space:pre-wrap;word-break:break-word;max-height:40vh;overflow:auto}
.log{list-style:none;margin:12px 0 0;padding:0;display:flex;flex-direction:column;gap:8px}
.log-item{display:grid;gap:2px;padding:12px 14px;border-radius:var(--radius-md);border:1px solid var(--color-line);background:var(--color-input);animation:fade-up var(--dur-mid) var(--ease)}
.log-item strong{font-size:.95rem}.log-item span{font-size:.82rem;color:var(--color-muted)}
.pulse-bar{height:4px;border-radius:var(--radius-pill);margin:0 0 16px;background:linear-gradient(90deg,transparent,var(--color-accent),transparent);background-size:200% 100%;animation:pulse-slide 1.8s var(--ease) infinite}
@keyframes pulse-slide{0%{background-position:100% 0;opacity:.55}50%{opacity:1}100%{background-position:-100% 0;opacity:.55}}
@keyframes fade-up{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:translateY(0)}}
@media (prefers-reduced-motion:reduce){*,*::before,*::after{animation-duration:.01ms!important;transition-duration:.01ms!important}}
.colophon{margin:0;text-align:center;color:var(--color-muted);font-size:.78rem}
.swatches{display:flex;flex-wrap:wrap;gap:10px;margin:12px 0}
.swatch{width:44px;height:44px;border-radius:50%;border:2px solid transparent;box-shadow:inset 0 0 0 1px oklch(0% 0 0 / .15)}
.swatch.is-on{border-color:var(--color-ink);transform:scale(1.06)}
.phone-bar{height:28px;border-radius:var(--radius-sm) var(--radius-sm) 0 0;background:var(--preview-bar, var(--color-accent));color:var(--preview-ink, #fff);display:flex;align-items:center;justify-content:center;font-size:.72rem;font-weight:700;letter-spacing:.08em}
.preview-body{padding:14px;border:1px solid var(--color-line);border-top:0;border-radius:0 0 var(--radius-md) var(--radius-md);background:var(--color-input);margin-bottom:12px}
.safe-demo{border:1px solid var(--color-line);border-radius:var(--radius-lg);overflow:hidden;background:var(--color-surface)}
.safe-band{padding:10px 12px;font-size:.78rem;font-weight:700;color:var(--color-accent-ink);background:var(--color-accent);text-align:center}
.safe-band.bottom{background:color-mix(in oklab,var(--color-accent) 75%,var(--color-ink))}
.safe-body{padding:14px}
.metrics{margin:0 0 12px;padding:10px 12px;border-radius:var(--radius-sm);background:var(--color-chip);font-family:var(--font-mono);font-size:.78rem;line-height:1.45}
.composer-fixed{position:sticky;bottom:0;padding-top:8px;background:linear-gradient(180deg,transparent,var(--color-bg-2) 30%)}
.port-jack{width:48px;height:48px;border-radius:50%;border:3px solid var(--color-accent);margin:0 auto 12px;box-shadow:inset 0 0 0 8px var(--color-accent-soft)}
.signal{height:6px;border-radius:999px;margin:0 0 14px;background:repeating-linear-gradient(90deg,var(--color-accent) 0 12px,transparent 12px 18px);animation:pulse-slide 1.6s var(--ease) infinite}
.archive-box{border:1px solid var(--color-line);border-radius:var(--radius-md);padding:16px;margin-bottom:14px;background:linear-gradient(180deg,var(--color-accent-soft),var(--color-surface))}
.archive-box .lid{font-weight:750;margin-bottom:6px}
.stage-panel{min-height:180px;border-radius:var(--radius-lg);border:1px solid var(--color-line);background:linear-gradient(120deg,var(--color-accent-soft),var(--color-surface));display:flex;align-items:flex-end;padding:16px;box-shadow:0 14px 36px var(--color-shadow)}
.hud{font-family:var(--font-mono);font-size:.82rem;white-space:pre-wrap;color:var(--color-ink)}
`}},"demo-translate":{entry:`index.html`,files:{"index.html":`<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover, interactive-widget=resizes-content" />
  <meta name="color-scheme" content="light" />
  <title>中英互译</title>
  <link rel="stylesheet" href="./styles.css" />
</head>
<body>
  <div class="app" id="app">
    <header class="mast">
      <div>
        <p class="brand">中英互译</p>
        <p class="tagline">选方向，点翻译</p>
      </div>
      <span class="pill" id="cap-pill">检测中</span>
    </header>
    <div class="banner" id="api-banner" hidden></div>
    <div class="toast" id="toast" role="status" aria-live="polite" hidden></div>
    <section class="stage">
      <p class="stage-kicker">原文</p>
      <h1 class="stage-title">译这一段</h1>
      <p class="stage-lead">设置里没有单独一项。选方向，点翻译。没准备好会说明，不会假装已经译好。</p>
      <div class="chips" id="dir-row" role="tablist" aria-label="方向">
        <button type="button" class="chip is-active" data-from="auto" data-to="en">自动 → 英</button>
        <button type="button" class="chip" data-from="zh" data-to="en">中 → 英</button>
        <button type="button" class="chip" data-from="en" data-to="zh">英 → 中</button>
      </div>
      <label class="field-label" for="src">要译的字</label>
      <textarea id="src" rows="4" maxlength="400" autocomplete="off">今天天气不错。</textarea>
      <button type="button" class="btn btn-primary btn-block" id="btn-go">翻译</button>
    </section>
    <section class="stage">
      <p class="stage-kicker">译文</p>
      <p class="result" id="out">还没有译。</p>
    </section>
    <footer class="colophon">中英互译 · 数据只在本机</footer>
  </div>
  <script src="./main.js"><\/script>
</body>
</html>
`,"main.js":`/**
 * 中英互译 — sepzok.translate
 * storage: sepzap-demo-translate-
 */
var PREFIX = 'sepzap-demo-translate-'
var KEYS = { draft: PREFIX + 'draft', dir: PREFIX + 'dir' }

function byId(id) { return document.getElementById(id) }
function loadJSON(key, fallback) {
  try {
    var raw = localStorage.getItem(key)
    if (raw == null) return fallback
    return JSON.parse(raw)
  } catch (e) { return fallback }
}
function saveJSON(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
    return true
  } catch (e) {
    toast('本地保存失败', 'error')
    return false
  }
}
var toastTimer = null
function toast(msg, kind) {
  var el = byId('toast')
  if (!el) return
  el.hidden = !msg
  el.textContent = msg || ''
  el.classList.remove('is-ok', 'is-err', 'is-busy')
  if (kind === 'ok') el.classList.add('is-ok')
  else if (kind === 'error') el.classList.add('is-err')
  else if (kind === 'busy') el.classList.add('is-busy')
  if (toastTimer) clearTimeout(toastTimer)
  if (msg) toastTimer = setTimeout(function () { el.hidden = true }, 2800)
}
function showBanner(msg) {
  var el = byId('api-banner')
  if (!el) return
  el.hidden = !msg
  el.textContent = msg || ''
}
function hasTranslate() {
  return typeof sepzok !== 'undefined' && typeof sepzok.translate === 'function'
}

var dir = loadJSON(KEYS.dir, { from: 'auto', to: 'en' })
var src = byId('src')
src.value = loadJSON(KEYS.draft, src.value) || src.value
document.querySelectorAll('#dir-row .chip').forEach(function (btn) {
  btn.classList.toggle(
    'is-active',
    btn.getAttribute('data-from') === dir.from && btn.getAttribute('data-to') === dir.to,
  )
})
var pill = byId('cap-pill')
if (!hasTranslate()) {
  showBanner('当前环境还不能翻译。用安装版打开，或先登录线上服务。')
  pill.textContent = '未就绪'
  pill.classList.add('is-err')
} else {
  pill.textContent = '可翻译'
  pill.classList.add('is-ok')
}

byId('dir-row').addEventListener('click', function (e) {
  var btn = e.target.closest('.chip')
  if (!btn) return
  dir = {
    from: btn.getAttribute('data-from') || 'auto',
    to: btn.getAttribute('data-to') || 'en',
  }
  saveJSON(KEYS.dir, dir)
  document.querySelectorAll('#dir-row .chip').forEach(function (c) {
    c.classList.toggle('is-active', c === btn)
  })
})
src.addEventListener('input', function () { saveJSON(KEYS.draft, src.value) })

byId('btn-go').addEventListener('click', function () {
  var text = src.value.trim()
  if (!text) { toast('先写要译的字', 'error'); return }
  saveJSON(KEYS.draft, src.value)
  if (!hasTranslate()) {
    toast('当前环境还不能翻译', 'error')
    return
  }
  var btn = byId('btn-go')
  btn.disabled = true
  toast('正在译…', 'busy')
  sepzok.translate({ text: text, from: dir.from, to: dir.to }).then(function (result) {
    var out = result && typeof result.text === 'string' ? result.text.trim() : ''
    if (!out) throw new Error('翻译失败，请再试一次。')
    byId('out').textContent = out
    toast('已译好', 'ok')
  }).catch(function (err) {
    byId('out').textContent = '翻译失败。'
    toast((err && err.message) || '翻译失败，请再试一次。', 'error')
  }).then(function () {
    btn.disabled = false
  })
})
`,"styles.css":`/* Hallmark · pre-emit critique: P4 H5 E4 S4 R4 V4
 * macrostructure: Source card + slip result
 * theme: Seal Ink · accent: cinnabar
 */
:root {
  --color-bg: oklch(96.8% 0.02 70);
  --color-bg-2: oklch(93% 0.03 55);
  --color-ink: oklch(24% 0.04 40);
  --color-muted: oklch(46% 0.03 50);
  --color-line: oklch(84% 0.03 60);
  --color-accent: oklch(48% 0.14 28);
  --color-accent-ink: oklch(99% 0.01 80);
  --color-accent-soft: oklch(94% 0.04 50);
  --color-surface: oklch(99% 0.008 80);
  --color-input: oklch(98% 0.01 75);
  --color-chip: oklch(95% 0.025 60);
  --color-result: oklch(97% 0.015 70);
  --color-warn: oklch(48% 0.1 70);
  --color-warn-soft: oklch(95% 0.04 85);
  --color-danger: oklch(48% 0.14 25);
  --color-danger-soft: oklch(95% 0.03 25);
  --color-ok: oklch(40% 0.08 155);
  --color-ok-soft: oklch(95% 0.03 155);
  --color-shadow: oklch(24% 0.04 40 / 0.1);
  --space-md: 16px; --space-lg: 24px;
  --radius-sm: 10px; --radius-md: 14px; --radius-lg: 8px; --radius-pill: 999px;
  --touch: 44px; --vvh: 100dvh;
  --font-display: "Songti SC", "Source Han Serif SC", "Noto Serif SC", "PingFang SC", serif;
  --font-body: "PingFang SC", "Hiragino Sans GB", "Segoe UI", sans-serif;
}
*,*::before,*::after{box-sizing:border-box}
html,body{margin:0;min-height:100%;overflow-x:clip;color:var(--color-ink);font-family:var(--font-body);font-size:16px;line-height:1.5;-webkit-tap-highlight-color:transparent;
background:linear-gradient(180deg,var(--color-bg),var(--color-bg-2))}
button,textarea{font:inherit;color:inherit;appearance:none;-webkit-appearance:none}
button{border:0;background:none;cursor:pointer;padding:0}
textarea{width:100%;border:1px solid var(--color-line);border-radius:var(--radius-sm);padding:10px 14px;background:var(--color-input);min-height:var(--touch);resize:vertical}
textarea:focus-visible,button:focus-visible{outline:2px solid var(--color-accent);outline-offset:2px}
.app{min-height:var(--vvh);max-width:440px;margin:0 auto;padding:calc(var(--space-md) + var(--safe-t, env(safe-area-inset-top, 0px))) var(--space-md) calc(var(--space-lg) + env(safe-area-inset-bottom,0px));display:flex;flex-direction:column;gap:var(--space-md)}
.mast{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:12px;align-items:start}
.brand{margin:0;font-family:var(--font-display);font-weight:750;font-size:clamp(1.55rem,5vw,2rem);letter-spacing:-.02em;line-height:1.15;font-style:normal;overflow-wrap:anywhere;min-width:0}
.tagline{margin:4px 0 0;color:var(--color-muted);font-size:.9rem}
.pill{display:inline-flex;align-items:center;justify-content:center;min-height:32px;padding:0 12px;border-radius:var(--radius-pill);border:1px solid var(--color-line);background:var(--color-surface);font-size:.78rem;font-weight:650;color:var(--color-muted);white-space:nowrap;align-self:start}
.pill.is-ok{color:var(--color-ok);border-color:color-mix(in oklab,var(--color-ok) 35%,var(--color-line));background:var(--color-ok-soft)}
.pill.is-err{color:var(--color-danger);border-color:color-mix(in oklab,var(--color-danger) 35%,var(--color-line));background:var(--color-danger-soft)}
.banner{padding:12px 14px;border-radius:var(--radius-md);border:1px solid color-mix(in oklab,var(--color-warn) 40%,var(--color-line));background:var(--color-warn-soft);color:var(--color-warn);font-size:.9rem}
.banner[hidden],.toast[hidden]{display:none!important}
.toast{position:sticky;top:calc(8px + var(--safe-t, env(safe-area-inset-top, 0px)));z-index:40;padding:12px 14px;border-radius:var(--radius-md);background:var(--color-ink);color:var(--color-accent-ink);font-size:.9rem;box-shadow:0 10px 28px var(--color-shadow)}
.toast.is-ok{background:var(--color-ok)}.toast.is-err{background:var(--color-danger)}.toast.is-busy{background:var(--color-accent)}
.stage{background:var(--color-surface);border:1px solid var(--color-line);border-radius:var(--radius-lg);box-shadow:0 14px 36px var(--color-shadow);padding:var(--space-lg) var(--space-md)}
.stage-kicker{margin:0 0 8px;font-size:.78rem;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:var(--color-accent)}
.stage-title{margin:0;font-family:var(--font-display);font-weight:750;font-size:clamp(1.25rem,4vw,1.55rem);letter-spacing:-.02em;font-style:normal}
.stage-lead{margin:8px 0 16px;color:var(--color-muted);font-size:.9rem}
.field-label{display:block;margin:0 0 8px;font-size:.9rem;font-weight:650}
.chips{display:flex;flex-wrap:wrap;gap:8px;margin:0 0 16px}
.chip{min-height:var(--touch);padding:0 16px;border-radius:var(--radius-pill);border:1px solid var(--color-line);background:var(--color-chip);font-weight:650}
.chip.is-active{background:var(--color-accent);border-color:var(--color-accent);color:var(--color-accent-ink)}
.btn{display:inline-flex;align-items:center;justify-content:center;min-height:var(--touch);padding:0 18px;border-radius:var(--radius-md);font-weight:700}
.btn:disabled{opacity:.45;cursor:not-allowed}
.btn-primary{background:var(--color-accent);color:var(--color-accent-ink);margin-top:14px}
.btn-block{width:100%}
.result{margin:0;padding:14px;border-radius:var(--radius-md);border:1px solid var(--color-line);background:var(--color-result);min-height:72px;white-space:pre-wrap;overflow-wrap:anywhere}
.colophon{margin:0;text-align:center;color:var(--color-muted);font-size:.78rem}
@media (prefers-reduced-motion:reduce){*,*::before,*::after{animation-duration:.01ms!important;transition-duration:.01ms!important}}
`},requestedCapabilities:[{connectionId:`sepzok-translate`,capabilities:[`translate`],description:`中英互译`}]},"demo-wait-pet":{entry:`index.html`,files:{"index.html":`<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover, interactive-widget=resizes-content" />
  <meta name="color-scheme" content="light" />
  <title>等待小游戏</title>
  <link rel="stylesheet" href="./styles.css" />
</head>
<body>
  <div class="app" id="app">
    <header class="mast">
      <div>
        <p class="brand">等待小游戏</p>
        <p class="tagline">点一下跳过石头</p>
      </div>
      <span class="pill" id="score-pill">分 0</span>
    </header>
    <p class="lead">创作等待时曾内嵌在宿主里的跑跳小游戏，现作为示例轻应用。</p>
    <div class="stage" id="stage" role="button" tabindex="0" aria-label="点一下跳过石头"></div>
    <footer class="colophon">等待小游戏 · 最高分只在本机</footer>
  </div>
  <script src="./main.js"><\/script>
</body>
</html>
`,"main.js":`/**
 * 等待小游戏 — 跑跳躲石头
 * storage: sepzap-demo-wait-pet-best
 */
var KEY = 'sepzap-demo-wait-pet-best'
var GROUND = 0
var JUMP_VY = 320
var GRAVITY = 900
var SPEED_BASE = 90
var SPEED_MAX = 160
var LANE_W = 200
var HIT_PAD = 4
var BODY_X = 16
var BODY_W = 32
var BODY_H = 32
var ROCK_W = 12
var ROCK_H = 18

function loadBest() {
  try {
    var n = parseInt(localStorage.getItem(KEY) || '0', 10)
    return Number.isFinite(n) && n > 0 ? n : 0
  } catch (e) {
    return 0
  }
}

function saveBest(n) {
  try {
    localStorage.setItem(KEY, String(n))
  } catch (e) {}
}

function initialLane() {
  return {
    phase: 'running',
    y: GROUND,
    vy: 0,
    obstacleX: LANE_W + 24,
    score: 0,
    scored: false,
  }
}

function canJump(s) {
  return s.phase === 'running' && s.y <= GROUND + 0.01 && s.vy <= 0
}

function applyJump(s) {
  if (s.phase === 'dead') return initialLane()
  if (!canJump(s)) return s
  return Object.assign({}, s, { vy: JUMP_VY })
}

function obstacleSpeed(score) {
  return Math.min(SPEED_MAX, SPEED_BASE + Math.max(0, score) * 4)
}

function overlap(ax, ay, aw, ah, bx, by, bw, bh) {
  return ax < bx + bw && ax + aw > bx && ay < by + bh && ay + ah > by
}

function hits(s) {
  var pad = HIT_PAD
  return overlap(
    BODY_X + pad,
    s.y + pad,
    Math.max(1, BODY_W - pad * 2),
    Math.max(1, BODY_H - pad * 2),
    s.obstacleX + pad,
    GROUND + pad,
    Math.max(1, ROCK_W - pad * 2),
    Math.max(1, ROCK_H - pad * 2),
  )
}

function step(s, dtSec) {
  if (s.phase === 'dead') return s
  var dt = Math.max(0, Math.min(0.05, dtSec))
  var y = s.y
  var vy = s.vy
  var obstacleX = s.obstacleX
  var score = s.score
  var scored = s.scored
  vy -= GRAVITY * dt
  y += vy * dt
  if (y <= GROUND) {
    y = GROUND
    vy = 0
  }
  obstacleX -= obstacleSpeed(score) * dt
  if (obstacleX + ROCK_W < BODY_X && !scored) {
    score += 1
    scored = true
  }
  if (obstacleX < -ROCK_W - 8) {
    obstacleX = LANE_W + 40 + (score % 4) * 16
    scored = false
  }
  var next = {
    phase: 'running',
    y: y,
    vy: vy,
    obstacleX: obstacleX,
    score: score,
    scored: scored,
  }
  if (hits(next)) {
    return Object.assign({}, next, { phase: 'dead', vy: 0 })
  }
  return next
}

var root = document.getElementById('stage')
var pill = document.getElementById('score-pill')
var canvas = document.createElement('canvas')
var ctx = canvas.getContext('2d')
if (!ctx) {
  root.textContent = '当前环境无法创建 Canvas 2D'
} else {
  canvas.setAttribute('aria-label', '等待小游戏舞台')
  root.appendChild(canvas)
  var lane = initialLane()
  var best = loadBest()
  var run = true
  var last = performance.now()

  function size() {
    canvas.width = root.clientWidth || 320
    canvas.height = Math.max(140, Math.round((canvas.width * 9) / 28))
  }
  size()
  window.addEventListener('resize', size)

  function paintScore() {
    var label = '分 ' + lane.score + ' · 最高 ' + best
    if (lane.phase === 'dead') label = '撞到了 · ' + label + ' · 点一下再来'
    pill.textContent = label
  }
  paintScore()

  function onTap() {
    lane = applyJump(lane)
    paintScore()
  }
  canvas.addEventListener('pointerdown', onTap)
  root.addEventListener('keydown', function (ev) {
    if (ev.key === ' ' || ev.key === 'Enter') {
      ev.preventDefault()
      onTap()
    }
  })
  document.addEventListener('visibilitychange', function () {
    run = document.visibilityState === 'visible'
  })

  function frame(now) {
    var dt = Math.min(0.05, (now - last) / 1000)
    last = now
    if (run) {
      var prevScore = lane.score
      lane = step(lane, dt)
      if (lane.score > best) {
        best = lane.score
        saveBest(best)
      }
      if (lane.score !== prevScore || lane.phase === 'dead') paintScore()
    }
    var w = canvas.width
    var h = canvas.height
    var groundY = h - 28
    var scale = Math.min(w / LANE_W, (h - 40) / 80)
    ctx.fillStyle = '#e8eef4'
    ctx.fillRect(0, 0, w, h)
    ctx.fillStyle = '#c5d0dc'
    ctx.fillRect(0, groundY, w, 28)
    var faceX = 24 * scale
    var faceY = groundY - (BODY_H + lane.y) * scale
    ctx.fillStyle = lane.phase === 'dead' ? '#a0a8b0' : '#2b6cb0'
    ctx.fillRect(faceX, faceY, BODY_W * scale, BODY_H * scale)
    var rockX = (lane.obstacleX / LANE_W) * (w - 48) + 24
    var rockY = groundY - ROCK_H * scale
    ctx.fillStyle = '#6b7280'
    ctx.fillRect(rockX, rockY, ROCK_W * scale, ROCK_H * scale)
    requestAnimationFrame(frame)
  }
  requestAnimationFrame(frame)
}
`,"styles.css":`/* Hallmark · pre-emit critique: P4 H5 E4 S4 R4 V4
 * macrostructure: Playfield card
 * theme: Recess blue
 */
:root {
  --color-bg: oklch(96% 0.025 230);
  --color-bg-2: oklch(91% 0.04 225);
  --color-ink: oklch(24% 0.04 240);
  --color-muted: oklch(45% 0.03 230);
  --color-line: oklch(84% 0.03 230);
  --color-accent: oklch(45% 0.12 250);
  --color-accent-ink: oklch(99% 0.01 230);
  --color-surface: oklch(99% 0.01 230);
  --color-shadow: oklch(24% 0.04 240 / 0.12);
  --space-md: 16px; --space-lg: 24px;
  --radius-lg: 18px; --radius-pill: 999px;
  --vvh: 100dvh;
  --font-display: "Avenir Next Condensed", "PingFang SC", sans-serif;
  --font-body: "Avenir Next", "PingFang SC", sans-serif;
}
*,*::before,*::after{box-sizing:border-box}
html,body{margin:0;min-height:100%;overflow-x:clip;color:var(--color-ink);font-family:var(--font-body);font-size:16px;line-height:1.5;background:linear-gradient(180deg,var(--color-bg),var(--color-bg-2));-webkit-tap-highlight-color:transparent}
.app{min-height:var(--vvh);max-width:440px;margin:0 auto;padding:calc(var(--space-md) + var(--safe-t, env(safe-area-inset-top, 0px))) var(--space-md) calc(var(--space-lg) + env(safe-area-inset-bottom,0px));display:flex;flex-direction:column;gap:12px}
.mast{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:12px;align-items:start}
.brand{margin:0;font-family:var(--font-display);font-weight:750;font-size:clamp(1.55rem,5vw,2rem);letter-spacing:-.03em;line-height:1.15;font-style:normal;overflow-wrap:anywhere;min-width:0}
.tagline{margin:4px 0 0;color:var(--color-muted);font-size:.9rem}
.pill{display:inline-flex;align-items:center;min-height:32px;padding:0 12px;border-radius:var(--radius-pill);border:1px solid var(--color-line);background:var(--color-surface);font-size:.78rem;font-weight:650;align-self:start}
.lead{margin:0;color:var(--color-muted);font-size:.9rem}
.stage{border-radius:var(--radius-lg);overflow:hidden;border:2px solid var(--color-ink);background:var(--color-surface);box-shadow:0 12px 0 oklch(78% 0.04 230);min-height:180px}
.stage canvas{display:block;width:100%;height:auto;touch-action:none}
.colophon{margin:0;text-align:center;color:var(--color-muted);font-size:.78rem}
`}},"demo-web-search":{entry:`index.html`,files:{"index.html":`<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover, interactive-widget=resizes-content" />
  <meta name="color-scheme" content="light" />
  <title>联网搜索</title>
  <link rel="stylesheet" href="./styles.css" />
</head>
<body>
  <div class="app" id="app">
    <header class="mast">
      <div>
        <p class="brand">联网搜索</p>
        <p class="tagline">登录后再搜</p>
      </div>
      <span class="pill" id="cap-pill">检测中</span>
    </header>
    <div class="banner" id="api-banner" hidden></div>
    <div class="toast" id="toast" role="status" aria-live="polite" hidden></div>
    <section class="stage">
      <p class="stage-kicker">搜一下</p>
      <h1 class="stage-title">网上的说法</h1>
      <p class="stage-lead">设置里没有单独一项。要先登录。没登录或没允许时会说明，不会假装搜到了。</p>
      <label class="field-label" for="query">关键词</label>
      <textarea id="query" rows="2" maxlength="80" autocomplete="off">今日天气</textarea>
      <button type="button" class="btn btn-primary btn-block" id="btn-search">搜索</button>
      <div class="result" id="out">还没有搜过。</div>
    </section>
    <footer class="colophon">联网搜索 · 先登录</footer>
  </div>
  <script src="./main.js"><\/script>
</body>
</html>
`,"main.js":`/**
 * 联网搜索 — sepzok.web.search
 * storage: sepzap-demo-web-search-
 */
var PREFIX = 'sepzap-demo-web-search-'
var KEYS = { draft: PREFIX + 'draft' }

function byId(id) { return document.getElementById(id) }
function loadJSON(key, fallback) {
  try {
    var raw = localStorage.getItem(key)
    if (raw == null) return fallback
    return JSON.parse(raw)
  } catch (e) { return fallback }
}
function saveJSON(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
    return true
  } catch (e) { return false }
}
var toastTimer = null
function toast(msg, kind) {
  var el = byId('toast')
  if (!el) return
  el.hidden = !msg
  el.textContent = msg || ''
  el.classList.remove('is-ok', 'is-err', 'is-busy')
  if (kind === 'ok') el.classList.add('is-ok')
  else if (kind === 'error') el.classList.add('is-err')
  else if (kind === 'busy') el.classList.add('is-busy')
  if (toastTimer) clearTimeout(toastTimer)
  if (msg) toastTimer = setTimeout(function () { el.hidden = true }, 2800)
}
function showBanner(msg) {
  var el = byId('api-banner')
  if (!el) return
  el.hidden = !msg
  el.textContent = msg || ''
}
function hasWeb() {
  return typeof sepzok !== 'undefined' && sepzok.web && typeof sepzok.web.search === 'function'
}
function failText(err) {
  var raw = err && err.message ? String(err.message) : String(err || '')
  var lower = raw.toLowerCase()
  if (/login|sign.?in|未登录|登录/.test(raw) || /unauthorized|401/.test(lower)) {
    return '还不能搜。先登录线上服务，并允许搜索。'
  }
  if (/forbid|denied|not allowed|未授权|没允许|权限/.test(raw)) {
    return '还不能搜。先登录线上服务，并允许搜索。'
  }
  if (/no.?bridge|未注入|无联网|当前无/.test(raw)) {
    return '还不能搜。先登录线上服务，并允许搜索。'
  }
  return raw || '没搜到。先登录线上服务，并允许搜索。'
}

var query = byId('query')
query.value = loadJSON(KEYS.draft, query.value) || query.value
query.addEventListener('input', function () { saveJSON(KEYS.draft, query.value) })

var pill = byId('cap-pill')
if (!hasWeb()) {
  showBanner('还不能搜。先登录线上服务，并允许搜索。')
  pill.textContent = '未就绪'
  pill.classList.add('is-err')
} else {
  showBanner('')
  pill.textContent = '可搜索'
  pill.classList.add('is-ok')
}

byId('btn-search').addEventListener('click', function () {
  var q = String(query.value || '').trim()
  saveJSON(KEYS.draft, query.value)
  var out = byId('out')
  if (!q) {
    toast('先写关键词', 'error')
    return
  }
  if (!hasWeb()) {
    out.textContent = '还不能搜。先登录线上服务，并允许搜索。'
    toast('还不能搜', 'error')
    return
  }
  out.textContent = '搜索中…'
  toast('搜索中…', 'busy')
  sepzok.web.search({ query: q, count: 8 }).then(function (data) {
    var results = (data && data.results) || []
    out.textContent = ''
    if (!results.length) {
      out.textContent = '没有搜到。再换个说法，或确认已登录并允许搜索。'
      toast('没有搜到', 'busy')
      return
    }
    for (var i = 0; i < results.length; i++) {
      var r = results[i]
      var a = document.createElement('a')
      a.href = r.url || '#'
      a.target = '_blank'
      a.rel = 'noopener noreferrer'
      a.textContent = r.title || r.url || '无标题'
      var p = document.createElement('p')
      p.textContent = r.snippet || ''
      out.appendChild(a)
      out.appendChild(p)
    }
    toast('已搜到', 'ok')
  }).catch(function (err) {
    out.textContent = failText(err)
    toast('还不能搜', 'error')
  })
})
`,"styles.css":`/* Hallmark · pre-emit critique: P4 H5 E4 S4 R4 V4
 * macrostructure: Clipping desk
 * theme: Teal Newsprint · accent: sea
 */
:root {
  --color-bg: oklch(96% 0.02 180);
  --color-bg-2: oklch(92% 0.03 185);
  --color-ink: oklch(24% 0.04 195);
  --color-muted: oklch(42% 0.03 190);
  --color-line: oklch(80% 0.03 185);
  --color-accent: oklch(42% 0.08 190);
  --color-accent-ink: oklch(99% 0.01 180);
  --color-surface: oklch(99% 0.008 180);
  --color-input: oklch(98% 0.01 180);
  --color-result: oklch(97% 0.015 180);
  --color-warn: oklch(46% 0.08 70);
  --color-warn-soft: oklch(96% 0.03 85);
  --color-danger: oklch(48% 0.14 25);
  --color-danger-soft: oklch(95% 0.03 25);
  --color-ok: oklch(40% 0.08 155);
  --color-ok-soft: oklch(95% 0.03 155);
  --space-md: 16px; --space-lg: 24px;
  --radius-sm: 4px; --radius-md: 8px; --radius-lg: 0; --radius-pill: 999px;
  --touch: 44px; --vvh: 100dvh;
  --font-display: "Iowan Old Style", "Songti SC", serif;
  --font-body: "Avenir Next", "PingFang SC", "Hiragino Sans GB", sans-serif;
}
*,*::before,*::after{box-sizing:border-box}
html,body{margin:0;min-height:100%;overflow-x:clip;color:var(--color-ink);font-family:var(--font-body);font-size:16px;line-height:1.5;-webkit-tap-highlight-color:transparent;background:repeating-linear-gradient(0deg,transparent,transparent 23px,color-mix(in oklab,var(--color-line) 40%,transparent) 23px,color-mix(in oklab,var(--color-line) 40%,transparent) 24px),linear-gradient(180deg,var(--color-bg),var(--color-bg-2))}
button,textarea{font:inherit;color:inherit;appearance:none;-webkit-appearance:none}
button{border:0;background:none;cursor:pointer;padding:0}
textarea{width:100%;border:1px solid var(--color-line);border-radius:var(--radius-sm);padding:10px 14px;background:var(--color-input);min-height:var(--touch);resize:vertical}
textarea:focus-visible,button:focus-visible{outline:2px solid var(--color-accent);outline-offset:2px}
.app{min-height:var(--vvh);max-width:440px;margin:0 auto;padding:calc(var(--space-md) + var(--safe-t, env(safe-area-inset-top, 0px))) var(--space-md) calc(var(--space-lg) + env(safe-area-inset-bottom,0px));display:flex;flex-direction:column;gap:var(--space-md)}
.mast{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:12px;align-items:start}
.brand{margin:0;font-family:var(--font-display);font-weight:750;font-size:clamp(1.55rem,5vw,2rem);letter-spacing:-.02em;line-height:1.15;font-style:normal;overflow-wrap:anywhere;min-width:0}
.tagline{margin:4px 0 0;color:var(--color-muted);font-size:.9rem}
.pill{display:inline-flex;align-items:center;justify-content:center;min-height:32px;padding:0 12px;border-radius:var(--radius-pill);border:1px solid var(--color-line);background:var(--color-surface);font-size:.78rem;font-weight:650;color:var(--color-muted);white-space:nowrap;align-self:start}
.pill.is-ok{color:var(--color-ok);border-color:color-mix(in oklab,var(--color-ok) 35%,var(--color-line));background:var(--color-ok-soft)}
.pill.is-err{color:var(--color-danger);border-color:color-mix(in oklab,var(--color-danger) 35%,var(--color-line));background:var(--color-danger-soft)}
.banner{padding:12px 14px;border-radius:var(--radius-md);border:1px solid color-mix(in oklab,var(--color-warn) 40%,var(--color-line));background:var(--color-warn-soft);color:var(--color-warn);font-size:.9rem}
.banner[hidden],.toast[hidden]{display:none!important}
.toast{position:sticky;top:calc(8px + var(--safe-t, env(safe-area-inset-top, 0px)));z-index:40;padding:12px 14px;border-radius:var(--radius-md);background:var(--color-ink);color:var(--color-accent-ink);font-size:.9rem}
.toast.is-ok{background:var(--color-ok)}.toast.is-err{background:var(--color-danger)}.toast.is-busy{background:var(--color-accent)}
.stage{background:var(--color-surface);border:1px solid var(--color-line);border-radius:var(--radius-lg);padding:var(--space-lg) var(--space-md)}
.stage-kicker{margin:0 0 8px;font-size:.78rem;font-weight:700;letter-spacing:.1em;text-transform:uppercase;color:var(--color-accent)}
.stage-title{margin:0;font-family:var(--font-display);font-weight:750;font-size:clamp(1.25rem,4vw,1.55rem);letter-spacing:-.02em;font-style:normal}
.stage-lead{margin:8px 0 16px;color:var(--color-muted);font-size:.9rem}
.field-label{display:block;margin:0 0 8px;font-size:.9rem;font-weight:650}
.btn{display:inline-flex;align-items:center;justify-content:center;min-height:var(--touch);padding:0 18px;border-radius:var(--radius-md);font-weight:700}
.btn-primary{background:var(--color-accent);color:var(--color-accent-ink);margin-top:14px}
.btn-block{width:100%}
.result{margin:14px 0 0;padding:14px;border-radius:var(--radius-md);border:1px solid var(--color-line);background:var(--color-result);min-height:88px;overflow-wrap:anywhere}
.result a{display:block;color:var(--color-accent);font-weight:650;text-decoration:underline;margin-top:10px}
.result a:first-child{margin-top:0}
.result p{margin:4px 0 0;color:var(--color-muted);font-size:.9rem}
.colophon{margin:0;text-align:center;color:var(--color-muted);font-size:.78rem}
`},requestedCapabilities:[{connectionId:`sepzok-web`,capabilities:[`web_search`,`news_headlines`],description:`联网搜索与时效新闻`}]}};r(e=>{let t=N[e];return t?{files:{...t.files},entry:t.entry||`index.html`,name:e,description:``,requestedCapabilities:t.requestedCapabilities,acceptShare:t.acceptShare,acceptScan:t.acceptScan,quickActions:t.quickActions,homeWidget:t.homeWidget,preferredOrientation:t.preferredOrientation,themeColor:t.themeColor,colorScheme:t.colorScheme,packageKey:t.packageKey}:null});var P=e({copyOfficialTemplate:()=>o,getOfficialTemplate:()=>t,legacyPresetOrigin:()=>a,listOfficialTemplates:()=>n});export{A as a,y as c,j as i,h as l,M as n,b as o,k as r,S as s,P as t,v as u};