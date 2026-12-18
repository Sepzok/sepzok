import type { CreateReplayFixture } from '../createReplayTypes.ts'

/** Sentinel in invoke files / set_meta. Replaced at install with `light:{provideAppId}`. */
export const ACTION_PROVIDE_CONNECTION_PLACEHOLDER = 'light:e2e-action-provide'

const EMPTY_PHASE = { completions: [] as CreateReplayFixture['plan']['completions'] }

const PAD_CSS = `html, body {
  margin: 0;
  min-height: 100%;
  color: #1a2230;
  font-family: system-ui, "PingFang SC", sans-serif;
  background: #f3f6fb;
}
*, *::before, *::after { box-sizing: border-box; }
button, textarea {
  font: inherit;
  color: inherit;
  appearance: none;
  -webkit-appearance: none;
}
button { border: 0; background: none; cursor: pointer; padding: 0; }
textarea {
  width: 100%;
  min-height: 44px;
  border: 1px solid #c9d3e0;
  border-radius: 8px;
  padding: 10px 12px;
  background: #fff;
  resize: vertical;
}
.app {
  max-width: 440px;
  margin: 0 auto;
  padding: 20px 16px 32px;
}
.brand { margin: 0; font-size: 0.85rem; letter-spacing: 0.04em; }
.tagline, .pad-lead, .route-lead, .empty, .colophon, .result {
  margin: 8px 0 0;
  color: #5a6574;
  font-size: 0.92rem;
}
.pad-title, .route-title { margin: 8px 0 0; font-size: 1.35rem; }
.field-label { display: block; margin: 16px 0 6px; font-size: 0.85rem; }
.btn {
  display: block;
  width: 100%;
  min-height: 44px;
  margin-top: 12px;
  border-radius: 8px;
  background: #1f4ea3;
  color: #fff;
}
.slip-list { margin: 12px 0 0; padding: 0; list-style: none; }
.slip {
  display: flex;
  flex-direction: column;
  gap: 4px;
  margin: 0 0 8px;
  padding: 10px 12px;
  border-radius: 8px;
  background: #fff;
  border: 1px solid #d7e0eb;
}
.pill { display: inline-block; margin-top: 8px; font-size: 0.8rem; }
.pill.is-ok { color: #1b6b45; }
.pill.is-err { color: #a12626; }
.banner, .toast { margin-top: 8px; }
`

const PROVIDE_HTML = `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
  <title>记一条</title>
  <link rel="stylesheet" href="./styles.css" />
</head>
<body>
  <div class="app" id="app">
    <p class="brand">记一条</p>
    <p class="tagline">写下这一句，或等其它应用送来</p>
    <span class="pill" id="cap-pill" hidden>检测中</span>
    <div class="banner" id="api-banner" hidden></div>
    <div class="toast" id="toast" role="status" aria-live="polite" hidden></div>
    <h1 class="pad-title">写下这一句</h1>
    <p class="pad-lead">写好后点记下。其它应用送来时会出现在下面。</p>
    <label class="field-label" for="note">这一句</label>
    <textarea id="note" rows="4" maxlength="400" autocomplete="off"></textarea>
    <button type="button" class="btn" id="btn-save">记下</button>
    <p class="result" id="out" hidden></p>
    <p class="pad-lead">已记下</p>
    <ul class="slip-list" id="log"></ul>
    <p class="empty" id="log-empty">还没有记下的句子。</p>
    <p class="colophon">记一条 · 数据只在本机</p>
  </div>
  <script src="./main.js"></script>
</body>
</html>
`

const PROVIDE_JS = `var PREFIX = 'sepzap-replay-action-provide-'
var KEYS = { note: PREFIX + 'note', log: PREFIX + 'log' }
function byId(id) { return document.getElementById(id) }
function loadJSON(key, fallback) {
  try {
    var raw = localStorage.getItem(key)
    if (raw == null) return fallback
    return JSON.parse(raw)
  } catch (e) { return fallback }
}
function saveJSON(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); return true }
  catch (e) { return false }
}
function hasQuick() {
  return typeof sepzok !== 'undefined' && sepzok.quickAction && typeof sepzok.quickAction.consume === 'function'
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
    span.textContent = item.from === 'invoke' ? '其它应用送来' : '本页记下'
    li.appendChild(strong)
    li.appendChild(span)
    ul.appendChild(li)
  })
}
function pushLog(text, from) {
  var list = loadJSON(KEYS.log, [])
  if (!Array.isArray(list)) list = []
  list.push({ text: text, from: from, at: Date.now() })
  saveJSON(KEYS.log, list)
  renderLog(list)
}
function saveNote(from) {
  var text = String(byId('note').value || '').trim()
  saveJSON(KEYS.note, byId('note').value)
  if (!text) return false
  pushLog(text, from)
  return true
}
var note = byId('note')
note.value = loadJSON(KEYS.note, '') || ''
byId('btn-save').addEventListener('click', function () { saveNote('local') })
renderLog(loadJSON(KEYS.log, []))
if (!hasQuick()) {
  byId('api-banner').hidden = false
  byId('api-banner').textContent = '当前环境无法读取发来的句子。'
} else {
  sepzok.quickAction.consume().then(function (pending) {
    if (!pending || pending.id !== 'write') return
    var text = pending.arguments && typeof pending.arguments.text === 'string'
      ? pending.arguments.text.trim()
      : ''
    if (text) note.value = text
    saveJSON(KEYS.note, note.value)
    byId('out').hidden = false
    byId('out').textContent = text ? ('其它应用送来：' + text) : '其它应用打开了记一条'
    if (text) saveNote('invoke')
  }).catch(function () {})
}
`

const INVOKE_HTML = `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
  <title>调用记一条</title>
  <link rel="stylesheet" href="./styles.css" />
</head>
<body>
  <div class="app" id="app">
    <p class="brand">调用记一条</p>
    <p class="tagline">把这一句送到记一条</p>
    <span class="pill" id="cap-pill" hidden>检测中</span>
    <div class="banner" id="api-banner" hidden></div>
    <div class="toast" id="toast" role="status" aria-live="polite" hidden></div>
    <h1 class="route-title">记一条</h1>
    <p class="route-lead" id="route-lead">写好后点送到记一条。</p>
    <label class="field-label" for="text">这一句</label>
    <textarea id="text" rows="4" maxlength="400" autocomplete="off"></textarea>
    <button type="button" class="btn" id="btn-send">送到记一条</button>
    <p class="result" id="out">还没有送出。</p>
    <p class="colophon">调用记一条 · 数据只在本机</p>
  </div>
  <script src="./main.js"></script>
</body>
</html>
`

const INVOKE_JS = `var PREFIX = 'sepzap-replay-action-invoke-'
var KEYS = { text: PREFIX + 'text' }
var TARGET = { connectionId: '${ACTION_PROVIDE_CONNECTION_PLACEHOLDER}', capability: 'write' }
function byId(id) { return document.getElementById(id) }
function saveJSON(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); return true }
  catch (e) { return false }
}
function hasInvoke() {
  return typeof sepzok !== 'undefined' && sepzok.capability && typeof sepzok.capability.invoke === 'function'
}
async function send() {
  var text = String(byId('text').value || '').trim()
  saveJSON(KEYS.text, byId('text').value)
  if (!text) {
    byId('out').textContent = '先写一句'
    return
  }
  if (!hasInvoke()) {
    byId('out').textContent = '当前环境送不到其它应用。'
    return
  }
  byId('btn-send').disabled = true
  byId('out').textContent = '正在送出…'
  try {
    await sepzok.capability.invoke(TARGET.connectionId, TARGET.capability, { text: text })
    byId('out').textContent = '已送到记一条。'
  } catch (err) {
    byId('out').textContent = String((err && (err.message || err.code)) || err || '发送失败。')
  } finally {
    byId('btn-send').disabled = false
  }
}
byId('btn-send').addEventListener('click', send)
`

function pairFixture(
  id: string,
  name: string,
  prompt: string,
  steps: string[],
  html: string,
  js: string,
  meta: Record<string, unknown>,
): CreateReplayFixture {
  return {
    id,
    entry: 'empty-brief',
    brief: {
      prompt,
      form: 'app',
      surface: 'light',
    },
    noTools: {
      intent: { id: 'brief' },
      ideas: [{ title: name, goal: steps.join('；') }],
      brief: {
        recap: '对照后开始制作',
        followUps: [],
        minutes: 3,
      },
    },
    plan: {
      completions: [
        {
          tools: [
            {
              name: 'update_create_plan',
              arguments: {
                plan: steps,
                name,
                icon: { id: 'note', color: '#f0f5f2', background: '#0f766e' },
              },
            },
          ],
        },
      ],
    },
    layout: {
      completions: [
        {
          tools: [
            { name: 'read_file', arguments: { path: 'index.html' } },
            { name: 'read_file', arguments: { path: 'styles.css' } },
            { name: 'read_file', arguments: { path: 'main.js' } },
            { name: 'write_file', path: 'index.html', contents: html },
            { name: 'write_file', path: 'styles.css', contents: PAD_CSS },
            { name: 'write_file', path: 'main.js', contents: js },
            { name: 'set_meta', arguments: meta },
            {
              name: 'update_create_plan',
              arguments: {
                name,
                icon: { id: 'note', color: '#f0f5f2', background: '#0f766e' },
                items: steps.map((label, i) => ({
                  id: `i${i + 1}`,
                  label,
                  status: 'done',
                })),
              },
            },
            { name: 'check_preview' },
            { name: 'finish' },
          ],
        },
      ],
    },
    layoutIterate: EMPTY_PHASE,
    fill: EMPTY_PHASE,
    fillIterate: EMPTY_PHASE,
  }
}

export const CREATE_ACTION_PROVIDE_FIXTURE = pairFixture(
  'action-provide-v1',
  '记一条',
  '记一条，能写下并收下其它应用送来的一句',
  ['本页能写下并记下句子', '其它应用送来一句时列入已记下'],
  PROVIDE_HTML,
  PROVIDE_JS,
  {
    colorScheme: 'light',
    themeColor: '#f3f6fb',
    quickActions: [{ id: 'write', label: '记下' }],
  },
)

export const CREATE_ACTION_INVOKE_FIXTURE = pairFixture(
  'action-invoke-v1',
  '调用记一条',
  '调用记一条，把这一句送到记一条',
  ['输入一句', '点送到后一次性送到记一条'],
  INVOKE_HTML,
  INVOKE_JS,
  {
    colorScheme: 'light',
    themeColor: '#f3f6fb',
    requestedCapabilities: [
      {
        connectionId: ACTION_PROVIDE_CONNECTION_PLACEHOLDER,
        capabilities: ['write'],
      },
    ],
  },
)
