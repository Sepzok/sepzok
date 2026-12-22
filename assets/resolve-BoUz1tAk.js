import{r as e}from"./rolldown-runtime-BWaJ3C7D.js";import{n as t,r as n}from"./catalog-BF_9huku.js";var r=`/** Shared host bridge client for home light-apps (inlined into each home main.js). */
function createSepzokHostClient() {
  const pending = Object.create(null)
  let seq = 0

  window.addEventListener('message', (event) => {
    const data = event.data
    if (!data || data.source !== 'sepzok-host') return
    if (data.type === 'response') {
      const entry = pending[data.id]
      if (!entry) return
      delete pending[data.id]
      if (data.error) entry.reject(new Error(data.error))
      else entry.resolve(data.result)
      return
    }
    if (data.type === 'event' && data.event === 'appsChanged') {
      window.dispatchEvent(
        new CustomEvent('sepzok-apps-changed', { detail: data.payload }),
      )
    }
  })

  function call(method, params) {
    return new Promise((resolve, reject) => {
      const id = ++seq
      pending[id] = { resolve, reject }
      try {
        parent.postMessage(
          { source: 'sepzok-host', type: 'request', id, method, params: params || {} },
          '*',
        )
      } catch (err) {
        delete pending[id]
        reject(err)
      }
    })
  }

  return {
    listApps: () => call('listApps'),
    openApp: (id, actionId) =>
      call('openApp', actionId ? { id, actionId } : { id }),
    installPreset: (presetId) => call('installPreset', { presetId }),
    openSettings: () => call('openSettings'),
    openStudio: (target) => call('openStudio', { target: target || 'home' }),
    openLibrary: () => call('openLibrary'),
    requestAddToHomeScreen: () => call('requestAddToHomeScreen'),
    requestPinShortcut: (id) => call('requestPinShortcut', { id }),
    getLastAppId: () => call('getLastAppId'),
  }
}
`,i=`<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover, interactive-widget=resizes-content" />
  <meta name="color-scheme" content="light" />
  <title>今日随造</title>
  <link rel="stylesheet" href="./styles.css" />
</head>
<body>
  <div class="app">
    <header class="hero">
      <p class="brand">随造</p>
      <h1 id="date-line">今天</h1>
      <p class="sub">打开就能做事 · 数据只在这台设备</p>
    </header>

    <section class="entries" aria-label="常用入口">
      <button type="button" class="entry" data-preset="today-workbench">
        <span class="entry-title">今日工作台</span>
        <span class="entry-desc">待办、笔记、番茄钟</span>
      </button>
      <button type="button" class="entry" data-preset="zhuanchang">
        <span class="entry-title">转场</span>
        <span class="entry-desc">出门前设好回来要做的事</span>
      </button>
    </section>

    <section class="mine" aria-label="我的应用">
      <div class="section-head">
        <h2>我的应用</h2>
        <button type="button" class="linkish" id="btn-create">做新应用</button>
      </div>
      <div class="strip" id="app-strip"></div>
      <p class="empty" id="strip-empty" hidden>还没有其它应用。可先装上面的入口，或点「做新应用」。</p>
      <button type="button" class="linkish" id="btn-edit">改首页</button>
    </section>

    <div class="toast" id="toast" hidden></div>
  </div>
  <script src="./main.js"><\/script>
</body>
</html>
`,a=`/* Hallmark · home-v1 · Hum · playful */
:root {
  --paper: oklch(97% 0.012 75);
  --paper-2: oklch(94% 0.02 70);
  --ink: oklch(28% 0.03 40);
  --muted: oklch(48% 0.025 45);
  --line: oklch(88% 0.02 70);
  --accent: oklch(62% 0.16 35);
  --accent-ink: oklch(99% 0.01 80);
  --surface: oklch(99.5% 0.005 80);
  --vvh: 100dvh;
  --font: "Plus Jakarta Sans", "Avenir Next", "PingFang SC", "Segoe UI", sans-serif;
  --touch: 44px;
}

*,
*::before,
*::after { box-sizing: border-box; }

html, body {
  margin: 0;
  min-height: 100%;
  overflow-x: clip;
  background:
    radial-gradient(900px 420px at 90% -10%, oklch(94% 0.04 40), transparent 55%),
    linear-gradient(165deg, var(--paper), var(--paper-2));
  color: var(--ink);
  font-family: var(--font);
  font-size: 16px;
  line-height: 1.45;
}

button { appearance: none; border: 0; background: none; font: inherit; color: inherit; cursor: pointer; }

.app {
  min-height: var(--vvh, 100dvh);
  max-width: 480px;
  width: 100%;
  min-width: 0;
  margin: 0 auto;
  padding: 20px 16px calc(24px + env(safe-area-inset-bottom));
  display: grid;
  gap: 20px;
  align-content: start;
}

.brand {
  margin: 0;
  font-size: 0.78rem;
  letter-spacing: 0.08em;
  color: var(--accent);
  font-weight: 700;
}

.hero h1 {
  margin: 6px 0 4px;
  font-size: clamp(1.7rem, 6vw, 2.1rem);
  font-weight: 700;
  line-height: 1.15;
  overflow-wrap: anywhere;
}

.sub { margin: 0; color: var(--muted); font-size: 0.92rem; overflow-wrap: anywhere; }

.mine { min-width: 0; }

.entries { display: grid; gap: 10px; }

.entry {
  text-align: left;
  min-height: 72px;
  padding: 16px 18px;
  border-radius: 8px;
  background: var(--surface);
  border: 1px solid var(--line);
  display: grid;
  gap: 4px;
  box-shadow: 0 8px 24px oklch(28% 0.03 40 / 0.06);
}

.entry:active { transform: translateY(1px); }
.entry-title { font-weight: 700; font-size: 1.05rem; }
.entry-desc { color: var(--muted); font-size: 0.88rem; }

.section-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 10px;
}

.section-head h2 { margin: 0; font-size: 0.95rem; }
.linkish { color: var(--accent); font-weight: 600; min-height: var(--touch); padding: 0 8px; }

.strip {
  display: flex;
  gap: 10px;
  min-width: 0;
  max-width: 100%;
  overflow-x: auto;
  padding-bottom: 4px;
  scroll-snap-type: x proximity;
  -webkit-overflow-scrolling: touch;
}

.chip {
  flex: 0 0 auto;
  scroll-snap-align: start;
  min-width: 132px;
  min-height: 64px;
  padding: 12px 14px;
  border-radius: 8px;
  background: var(--surface);
  border: 1px solid var(--line);
  text-align: left;
  display: grid;
  gap: 2px;
}

.chip strong { font-size: 0.92rem; }
.chip span { color: var(--muted); font-size: 0.75rem; }

.empty { color: var(--muted); font-size: 0.88rem; margin: 0; }

.bar {
  position: fixed;
  left: 0; right: 0; bottom: 0;
  display: flex;
  gap: 8px;
  justify-content: center;
  padding: 10px 12px calc(10px + env(safe-area-inset-bottom));
  background: oklch(97% 0.012 75 / 0.92);
  border-top: 1px solid var(--line);
  backdrop-filter: blur(10px);
}

.bar-btn {
  min-height: var(--touch);
  padding: 0 14px;
  border-radius: 999px;
  border: 1px solid var(--line);
  background: var(--surface);
  font-weight: 600;
  font-size: 0.88rem;
}

.bar-btn.primary {
  background: var(--accent);
  border-color: var(--accent);
  color: var(--accent-ink);
}

.toast {
  position: fixed;
  left: 50%;
  bottom: calc(80px + env(safe-area-inset-bottom));
  transform: translateX(-50%);
  background: var(--ink);
  color: #fff;
  padding: 10px 14px;
  border-radius: 8px;
  font-size: 0.88rem;
  max-width: 90vw;
}
.toast[hidden] { display: none !important; }
`,o=`const host = createSepzokHostClient()

const els = {
  dateLine: document.getElementById('date-line'),
  strip: document.getElementById('app-strip'),
  stripEmpty: document.getElementById('strip-empty'),
  toast: document.getElementById('toast'),
}

let toastTimer = 0
function showToast(msg) {
  els.toast.textContent = msg
  els.toast.hidden = false
  window.clearTimeout(toastTimer)
  toastTimer = window.setTimeout(() => {
    els.toast.hidden = true
  }, 2200)
}

function formatDate() {
  return new Date().toLocaleDateString('zh-CN', {
    month: 'long',
    day: 'numeric',
    weekday: 'long',
  })
}

async function openOrInstall(presetId) {
  try {
    const apps = await host.listApps()
    const hit = apps.find((a) => a.presetId === presetId)
    if (hit) {
      await host.openApp(hit.id)
      return
    }
    showToast('正在安装…')
    const installed = await host.installPreset(presetId)
    await host.openApp(installed.id)
  } catch (err) {
    showToast(err instanceof Error ? err.message : String(err))
  }
}

function renderStrip(apps) {
  const others = apps.filter(
    (a) =>
      a.presetId !== 'today-workbench' &&
      a.presetId !== 'zhuanchang' &&
      a.presetId !== 'ai-chat' &&
      a.presetId !== 'story-local',
  )
  els.strip.innerHTML = ''
  if (!others.length) {
    els.stripEmpty.hidden = false
    return
  }
  els.stripEmpty.hidden = true
  for (const app of others) {
    const btn = document.createElement('button')
    btn.type = 'button'
    btn.className = 'chip'
    btn.innerHTML = \`<strong>\${escapeHtml(app.name)}</strong><span>更新 \${relTime(app.updatedAt)}</span>\`
    btn.addEventListener('click', () => {
      host.openApp(app.id).catch((e) => showToast(String(e.message || e)))
    })
    els.strip.appendChild(btn)
  }
}

function escapeHtml(s) {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function relTime(ts) {
  const d = Date.now() - ts
  if (d < 60_000) return '刚刚'
  if (d < 3600_000) return \`\${Math.floor(d / 60_000)} 分钟前\`
  if (d < 86400_000) return \`\${Math.floor(d / 3600_000)} 小时前\`
  return new Date(ts).toLocaleDateString('zh-CN', { month: 'numeric', day: 'numeric' })
}

async function refresh() {
  try {
    const apps = await host.listApps()
    renderStrip(apps)
  } catch (err) {
    showToast(err instanceof Error ? err.message : String(err))
  }
}

function bind() {
  document.querySelectorAll('.entry[data-preset]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-preset')
      if (id) void openOrInstall(id)
    })
  })
  // Host bottom nav owns settings/library; keep bridge refs for capability matrix.
  document.getElementById('btn-settings')?.addEventListener('click', () => {
    host.openSettings().catch((e) => showToast(String(e.message || e)))
  })
  document.getElementById('btn-edit')?.addEventListener('click', () => {
    host.openStudio('home').catch((e) => showToast(String(e.message || e)))
  })
  document.getElementById('btn-create')?.addEventListener('click', () => {
    host.openStudio('new').catch((e) => showToast(String(e.message || e)))
  })
  document.getElementById('btn-library')?.addEventListener('click', () => {
    host.openLibrary().catch((e) => showToast(String(e.message || e)))
  })
  window.addEventListener('sepzok-apps-changed', () => {
    void refresh()
  })
}

els.dateLine.textContent = formatDate()
bind()
void refresh()
`,s=`<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover, interactive-widget=resizes-content" />
  <meta name="color-scheme" content="light" />
  <title>仪表盘</title>
  <link rel="stylesheet" href="./styles.css" />
</head>
<body>
  <div class="app">
    <header class="top">
      <div>
        <p class="brand">随造</p>
        <h1>仪表盘</h1>
      </div>
      <button type="button" class="icon-btn" id="btn-edit-home">改首页</button>
    </header>

    <section class="dash" aria-label="快捷">
      <button type="button" class="dash-card" data-preset="today-workbench">
        <strong>今日</strong>
        <span>工作台</span>
      </button>
      <button type="button" class="dash-card" data-preset="zhuanchang">
        <strong>出门</strong>
        <span>转场</span>
      </button>
    </section>

    <section>
      <div class="sec-head">
        <h2>全部应用</h2>
        <button type="button" class="linkish" id="btn-new">做新应用</button>
      </div>
      <div class="grid" id="grid"></div>
    </section>

    <div class="toast" id="toast" hidden></div>
  </div>
  <script src="./main.js"><\/script>
</body>
</html>
`,c=`/* Hallmark · home-v2 · Cobalt · modern-minimal */
:root {
  --paper: #f6f7f9;
  --ink: #121826;
  --muted: #5b6578;
  --line: #d8dee8;
  --accent: #2557d6;
  --surface: #ffffff;
  --vvh: 100dvh;
  --font: "Space Grotesk", "IBM Plex Sans", "PingFang SC", "Segoe UI", sans-serif;
  --touch: 44px;
}

*, *::before, *::after { box-sizing: border-box; }
html, body {
  margin: 0; min-height: 100%; overflow-x: clip;
  background: var(--paper); color: var(--ink);
  font-family: var(--font); font-size: 16px; line-height: 1.4;
}
button { appearance: none; border: 0; background: none; font: inherit; color: inherit; cursor: pointer; }

.app {
  min-height: var(--vvh, 100dvh);
  max-width: 560px;
  margin: 0 auto;
  padding: 18px 16px calc(24px + env(safe-area-inset-bottom));
  display: grid;
  gap: 18px;
  align-content: start;
}

.top { display: flex; justify-content: space-between; align-items: start; gap: 12px; }
.top-actions { display: flex; flex-wrap: wrap; gap: 8px; justify-content: flex-end; }
.brand { margin: 0; font-size: 0.75rem; letter-spacing: 0.1em; color: var(--accent); font-weight: 700; }
.top h1 { margin: 4px 0 0; font-size: 1.55rem; font-weight: 700; }
.icon-btn {
  min-height: var(--touch); padding: 0 12px; border: 1px solid var(--line);
  border-radius: 8px; background: var(--surface); font-weight: 600; font-size: 0.85rem;
}

.sec-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 10px;
}
.sec-head h2 {
  margin: 0;
  font-size: 0.85rem;
  letter-spacing: 0.04em;
  color: var(--muted);
  text-transform: uppercase;
}

.linkish {
  min-height: var(--touch);
  padding: 0 8px;
  color: var(--accent);
  font-weight: 600;
  font-size: 0.85rem;
}

.dash { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
.dash-card {
  min-height: 84px; padding: 16px; border-radius: 8px;
  background: var(--ink); color: #f4f6fb; text-align: left; display: grid; gap: 4px;
}
.dash-card span { color: #aeb8cc; font-size: 0.85rem; }

.grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}

.tile {
  min-height: 108px; padding: 14px; border-radius: 8px;
  background: var(--surface); border: 1px solid var(--line);
  text-align: left; display: grid; align-content: space-between; gap: 8px;
}
.tile strong { font-size: 1rem; overflow-wrap: anywhere; }
.tile span { color: var(--muted); font-size: 0.78rem; }
.tile.dashed {
  border-style: dashed; color: var(--accent); font-weight: 600;
  place-items: center; text-align: center;
}

.toast {
  position: fixed; left: 50%; bottom: calc(24px + env(safe-area-inset-bottom));
  transform: translateX(-50%); background: var(--ink); color: #fff;
  padding: 10px 14px; border-radius: 8px; font-size: 0.88rem; max-width: 90vw;
}
.toast[hidden] { display: none !important; }
`,l=`const host = createSepzokHostClient()
const grid = document.getElementById('grid')
const toast = document.getElementById('toast')
let toastTimer = 0

function showToast(msg) {
  toast.textContent = msg
  toast.hidden = false
  window.clearTimeout(toastTimer)
  toastTimer = window.setTimeout(() => { toast.hidden = true }, 2200)
}

function escapeHtml(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

async function openOrInstall(presetId) {
  try {
    const apps = await host.listApps()
    const hit = apps.find((a) => a.presetId === presetId)
    if (hit) { await host.openApp(hit.id); return }
    showToast('正在安装…')
    const installed = await host.installPreset(presetId)
    await host.openApp(installed.id)
  } catch (err) {
    showToast(err instanceof Error ? err.message : String(err))
  }
}

function render(apps) {
  grid.innerHTML = ''
  for (const app of apps) {
    const btn = document.createElement('button')
    btn.type = 'button'
    btn.className = 'tile'
    btn.innerHTML = \`<strong>\${escapeHtml(app.name)}</strong><span>\${escapeHtml(app.description || '轻应用')}</span>\`
    btn.addEventListener('click', () => {
      host.openApp(app.id).catch((e) => showToast(String(e.message || e)))
    })
    grid.appendChild(btn)
  }
  const add = document.createElement('button')
  add.type = 'button'
  add.className = 'tile dashed'
  add.textContent = '装一个 / 做新的'
  add.addEventListener('click', () => {
    host.openStudio('new').catch((e) => showToast(String(e.message || e)))
  })
  grid.appendChild(add)
}

async function refresh() {
  try {
    render(await host.listApps())
  } catch (err) {
    showToast(err instanceof Error ? err.message : String(err))
  }
}

document.querySelectorAll('.dash-card[data-preset]').forEach((btn) => {
  btn.addEventListener('click', () => {
    const id = btn.getAttribute('data-preset')
    if (id) void openOrInstall(id)
  })
})
// Host bottom nav owns settings/library; keep bridge refs for capability matrix.
document.getElementById('btn-settings')?.addEventListener('click', () => {
  host.openSettings().catch((e) => showToast(String(e.message || e)))
})
document.getElementById('btn-library')?.addEventListener('click', () => {
  host.openLibrary().catch((e) => showToast(String(e.message || e)))
})
document.getElementById('btn-edit-home')?.addEventListener('click', () => {
  host.openStudio('home').catch((e) => showToast(String(e.message || e)))
})
document.getElementById('btn-new')?.addEventListener('click', () => {
  host.openStudio('new').catch((e) => showToast(String(e.message || e)))
})
window.addEventListener('sepzok-apps-changed', () => { void refresh() })
void refresh()
`,u=`<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover, interactive-widget=resizes-content" />
  <meta name="color-scheme" content="light" />
  <title>焦点</title>
  <link rel="stylesheet" href="./styles.css" />
</head>
<body>
  <div class="app">
    <p class="brand">随造</p>
    <p class="kicker" id="kicker">继续</p>
    <article class="hero-card">
      <h1 id="focus-name">今日工作台</h1>
      <p class="meta" id="focus-meta">上次打开 —</p>
      <button type="button" class="cta" id="btn-open">打开</button>
    </article>
    <button type="button" class="drawer-toggle" id="btn-others">其他应用</button>
    <div class="drawer" id="drawer" hidden>
      <div id="other-list"></div>
      <nav class="drawer-actions" aria-label="快捷">
        <button type="button" class="text-btn" id="btn-create">做新应用</button>
        <button type="button" class="text-btn" id="btn-edit-home">改首页</button>
      </nav>
    </div>
    <div class="toast" id="toast" hidden></div>
  </div>
  <script src="./main.js"><\/script>
</body>
</html>
`,d=`/* Hallmark · home-v3 · Studio · editorial */
:root {
  --paper: #fafaf8;
  --ink: #1a1f18;
  --muted: #6a7264;
  --line: #e2e4dc;
  --accent: #2f6b4f;
  --surface: #ffffff;
  --vvh: 100dvh;
  --display: Georgia, "Songti SC", "Noto Serif SC", serif;
  --body: "IBM Plex Sans", "PingFang SC", "Segoe UI", sans-serif;
  --touch: 44px;
}

*, *::before, *::after { box-sizing: border-box; }
html, body {
  margin: 0; min-height: 100%; overflow-x: clip;
  background: var(--paper); color: var(--ink);
  font-family: var(--body); font-size: 16px; line-height: 1.45;
}
button { appearance: none; border: 0; background: none; font: inherit; color: inherit; cursor: pointer; }

.app {
  min-height: var(--vvh, 100dvh);
  max-width: 440px;
  margin: 0 auto;
  padding: 28px 20px calc(24px + env(safe-area-inset-bottom));
  display: grid;
  gap: 16px;
  align-content: center;
}

.brand {
  margin: 0;
  font-size: 0.72rem;
  letter-spacing: 0.14em;
  color: var(--accent);
  font-weight: 700;
}

.kicker { margin: 0; color: var(--muted); font-size: 0.9rem; }

.hero-card {
  padding: 28px 22px;
  border: 1px solid var(--line);
  background: var(--surface);
  display: grid;
  gap: 12px;
}

.hero-card h1 {
  margin: 0;
  font-family: var(--display);
  font-style: normal;
  font-size: clamp(1.8rem, 7vw, 2.4rem);
  font-weight: 600;
  line-height: 1.15;
  overflow-wrap: anywhere;
}

.meta { margin: 0; color: var(--muted); font-size: 0.9rem; }

.cta {
  min-height: var(--touch);
  margin-top: 8px;
  background: var(--accent);
  color: #f4faf6;
  font-weight: 700;
  border-radius: 4px;
}

.drawer-toggle, .text-btn {
  min-height: var(--touch);
  color: var(--accent);
  font-weight: 600;
  text-align: left;
  text-decoration: underline;
  text-underline-offset: 3px;
}

.drawer { display: grid; gap: 8px; }
.drawer[hidden] { display: none !important; }

.drawer-actions {
  display: grid;
  gap: 4px;
  margin-top: 8px;
  padding-top: 12px;
  border-top: 1px solid var(--line);
}

.other {
  min-height: 48px;
  padding: 12px 0;
  border-bottom: 1px solid var(--line);
  text-align: left;
  display: flex;
  justify-content: space-between;
  gap: 8px;
}
.other span { color: var(--muted); font-size: 0.8rem; }

.toast {
  position: fixed; left: 50%; bottom: calc(24px + env(safe-area-inset-bottom));
  transform: translateX(-50%); background: var(--ink); color: #fff;
  padding: 10px 14px; border-radius: 4px; font-size: 0.88rem; max-width: 90vw;
}
.toast[hidden] { display: none !important; }
`,f=`const host = createSepzokHostClient()
const els = {
  name: document.getElementById('focus-name'),
  meta: document.getElementById('focus-meta'),
  open: document.getElementById('btn-open'),
  others: document.getElementById('btn-others'),
  drawer: document.getElementById('drawer'),
  list: document.getElementById('other-list'),
  toast: document.getElementById('toast'),
  kicker: document.getElementById('kicker'),
}

let focusApp = null
let toastTimer = 0

function showToast(msg) {
  els.toast.textContent = msg
  els.toast.hidden = false
  window.clearTimeout(toastTimer)
  toastTimer = window.setTimeout(() => { els.toast.hidden = true }, 2200)
}

function escapeHtml(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

function relTime(ts) {
  const d = Date.now() - ts
  if (d < 60_000) return '刚刚'
  if (d < 3600_000) return \`\${Math.floor(d / 60_000)} 分钟前\`
  if (d < 86400_000) return \`\${Math.floor(d / 3600_000)} 小时前\`
  return new Date(ts).toLocaleString('zh-CN', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })
}

async function ensureDefault(apps) {
  if (apps.length) return apps
  showToast('正在安装今日工作台…')
  const installed = await host.installPreset('today-workbench')
  return [installed]
}

async function refresh() {
  try {
    let apps = await host.listApps()
    apps = await ensureDefault(apps)
    const lastId = await host.getLastAppId()
    focusApp = (lastId && apps.find((a) => a.id === lastId)) || apps[0]
    const rest = apps.filter((a) => a.id !== focusApp.id)
    els.name.textContent = focusApp.name
    els.meta.textContent = \`上次打开 \${relTime(focusApp.updatedAt)}\`
    els.kicker.textContent = lastId ? '继续' : '开始'
    els.list.innerHTML = ''
    for (const app of rest) {
      const btn = document.createElement('button')
      btn.type = 'button'
      btn.className = 'other'
      btn.innerHTML = \`<strong>\${escapeHtml(app.name)}</strong><span>打开</span>\`
      btn.addEventListener('click', () => {
        host.openApp(app.id).catch((e) => showToast(String(e.message || e)))
      })
      els.list.appendChild(btn)
    }
    if (!rest.length) {
      els.list.innerHTML = '<p style="color:var(--muted);margin:0">没有其它应用</p>'
    }
  } catch (err) {
    showToast(err instanceof Error ? err.message : String(err))
  }
}

els.open.addEventListener('click', () => {
  if (!focusApp) return
  host.openApp(focusApp.id).catch((e) => showToast(String(e.message || e)))
})
els.others.addEventListener('click', () => {
  els.drawer.hidden = !els.drawer.hidden
})
// Host bottom nav owns settings/library; keep bridge refs for capability matrix.
document.getElementById('btn-settings')?.addEventListener('click', () => {
  host.openSettings().catch((e) => showToast(String(e.message || e)))
})
document.getElementById('btn-library')?.addEventListener('click', () => {
  host.openLibrary().catch((e) => showToast(String(e.message || e)))
})
document.getElementById('btn-create')?.addEventListener('click', () => {
  host.openStudio('new').catch((e) => showToast(String(e.message || e)))
})
document.getElementById('btn-edit-home')?.addEventListener('click', () => {
  host.openStudio('home').catch((e) => showToast(String(e.message || e)))
})
window.addEventListener('sepzok-apps-changed', () => { void refresh() })
void refresh()
`,p=`<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover, interactive-widget=resizes-content" />
  <meta name="color-scheme" content="dark" />
  <title>情景</title>
  <link rel="stylesheet" href="./styles.css" />
</head>
<body>
  <div class="app">
    <header>
      <p class="brand">随造</p>
      <h1>今天想去哪</h1>
      <p class="sub">按场景打开轻应用</p>
    </header>

    <section class="scenes" aria-label="情景">
      <button type="button" class="scene" data-preset="zhuanchang">
        <span class="label">出门前</span>
        <strong>转场</strong>
        <span class="desc">设好回来要做的事再走</span>
      </button>
      <button type="button" class="scene" data-preset="today-workbench">
        <span class="label">工作时</span>
        <strong>今日工作台</strong>
        <span class="desc">待办、笔记、专注</span>
      </button>
      <button type="button" class="scene" data-action="last">
        <span class="label">随手记</span>
        <strong id="notes-name">最近用过的应用</strong>
        <span class="desc" id="notes-desc">打开上次停留的地方</span>
      </button>
    </section>

    <section class="more">
      <h2>其它应用</h2>
      <div id="more-list"></div>
      <button type="button" class="ghost" id="btn-create">做新应用</button>
      <button type="button" class="ghost" id="btn-edit-home">改首页</button>
    </section>
    <div class="toast" id="toast" hidden></div>
  </div>
  <script src="./main.js"><\/script>
</body>
</html>
`,m=`/* Hallmark · home-v4 · Bloom · atmospheric (not terminal green) */
:root {
  --paper: oklch(22% 0.02 40);
  --paper-2: oklch(18% 0.018 45);
  --ink: oklch(94% 0.02 80);
  --muted: oklch(72% 0.02 70);
  --line: oklch(32% 0.02 40);
  --accent: oklch(72% 0.14 55);
  --surface: oklch(26% 0.02 40);
  --vvh: 100dvh;
  --font: "Plus Jakarta Sans", "Avenir Next", "PingFang SC", sans-serif;
  --touch: 44px;
}

*, *::before, *::after { box-sizing: border-box; }
html, body {
  margin: 0; min-height: 100%; overflow-x: clip;
  background:
    radial-gradient(800px 400px at 80% -10%, oklch(35% 0.06 40), transparent 55%),
    linear-gradient(180deg, var(--paper), var(--paper-2));
  color: var(--ink);
  font-family: var(--font); font-size: 16px; line-height: 1.45;
  color-scheme: dark;
}
button { appearance: none; border: 0; background: none; font: inherit; color: inherit; cursor: pointer; }

.app {
  min-height: var(--vvh, 100dvh);
  max-width: 480px;
  margin: 0 auto;
  padding: 22px 16px calc(24px + env(safe-area-inset-bottom));
  display: grid;
  gap: 22px;
  align-content: start;
}

.brand { margin: 0; color: var(--accent); font-size: 0.75rem; letter-spacing: 0.12em; font-weight: 700; }
h1 { margin: 8px 0 4px; font-size: clamp(1.6rem, 5vw, 2rem); font-weight: 700; line-height: 1.15; }
.sub { margin: 0; color: var(--muted); }

.scenes { display: grid; gap: 12px; }
.scene {
  text-align: left;
  padding: 18px 16px;
  border-radius: 8px;
  background: var(--surface);
  border: 1px solid var(--line);
  display: grid;
  gap: 4px;
}
.scene .label { color: var(--accent); font-size: 0.75rem; font-weight: 700; letter-spacing: 0.06em; }
.scene strong { font-size: 1.1rem; }
.scene .desc { color: var(--muted); font-size: 0.88rem; }

.more h2 { margin: 0 0 10px; font-size: 0.85rem; color: var(--muted); }
.row {
  width: 100%;
  min-height: 48px;
  padding: 12px 0;
  border-bottom: 1px solid var(--line);
  text-align: left;
  display: flex;
  justify-content: space-between;
}
.row span { color: var(--muted); font-size: 0.8rem; }

.ghost {
  min-height: var(--touch);
  margin-top: 8px;
  color: var(--accent);
  font-weight: 600;
  text-align: left;
}

.toast {
  position: fixed; left: 50%; bottom: calc(24px + env(safe-area-inset-bottom));
  transform: translateX(-50%); background: var(--accent); color: #1a1208;
  padding: 10px 14px; border-radius: 8px; font-size: 0.88rem; font-weight: 600; max-width: 90vw;
}
.toast[hidden] { display: none !important; }
`,h=`const host = createSepzokHostClient()
const toast = document.getElementById('toast')
const moreList = document.getElementById('more-list')
let toastTimer = 0
let apps = []

function showToast(msg) {
  toast.textContent = msg
  toast.hidden = false
  window.clearTimeout(toastTimer)
  toastTimer = window.setTimeout(() => { toast.hidden = true }, 2200)
}

function escapeHtml(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

async function openOrInstall(presetId) {
  try {
    const hit = apps.find((a) => a.presetId === presetId)
    if (hit) { await host.openApp(hit.id); return }
    showToast('正在安装…')
    const installed = await host.installPreset(presetId)
    await host.openApp(installed.id)
  } catch (err) {
    showToast(err instanceof Error ? err.message : String(err))
  }
}

async function openLast() {
  try {
    const lastId = await host.getLastAppId()
    const hit = (lastId && apps.find((a) => a.id === lastId)) || apps[0]
    if (!hit) {
      await openOrInstall('today-workbench')
      return
    }
    await host.openApp(hit.id)
  } catch (err) {
    showToast(err instanceof Error ? err.message : String(err))
  }
}

async function refresh() {
  try {
    apps = await host.listApps()
    const lastId = await host.getLastAppId()
    const last = (lastId && apps.find((a) => a.id === lastId)) || apps[0]
    const nameEl = document.getElementById('notes-name')
    const descEl = document.getElementById('notes-desc')
    if (last) {
      nameEl.textContent = last.name
      descEl.textContent = '打开上次停留的地方'
    } else {
      nameEl.textContent = '还没有应用'
      descEl.textContent = '点这里安装今日工作台'
    }
    moreList.innerHTML = ''
    for (const app of apps) {
      const btn = document.createElement('button')
      btn.type = 'button'
      btn.className = 'row'
      btn.innerHTML = \`<strong>\${escapeHtml(app.name)}</strong><span>打开</span>\`
      btn.addEventListener('click', () => {
        host.openApp(app.id).catch((e) => showToast(String(e.message || e)))
      })
      moreList.appendChild(btn)
    }
  } catch (err) {
    showToast(err instanceof Error ? err.message : String(err))
  }
}

document.querySelectorAll('.scene[data-preset]').forEach((btn) => {
  btn.addEventListener('click', () => {
    const id = btn.getAttribute('data-preset')
    if (id) void openOrInstall(id)
  })
})
document.querySelector('.scene[data-action="last"]')?.addEventListener('click', () => {
  void openLast()
})
document.getElementById('btn-create')?.addEventListener('click', () => {
  host.openStudio('new').catch((e) => showToast(String(e.message || e)))
})
// Host bottom nav owns library/settings; keep bridge refs for capability matrix.
document.getElementById('btn-library')?.addEventListener('click', () => {
  host.openLibrary().catch((e) => showToast(String(e.message || e)))
})
document.getElementById('btn-edit-home')?.addEventListener('click', () => {
  host.openStudio('home').catch((e) => showToast(String(e.message || e)))
})
document.getElementById('btn-settings')?.addEventListener('click', () => {
  host.openSettings().catch((e) => showToast(String(e.message || e)))
})
window.addEventListener('sepzok-apps-changed', () => { void refresh() })
void refresh()
`,g=`<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover, interactive-widget=resizes-content" />
  <meta name="color-scheme" content="light" />
  <title>制作台</title>
  <link rel="stylesheet" href="./styles.css" />
</head>
<body>
  <div class="app">
    <header class="top">
      <div>
        <p class="brand">SEPZAP · STUDIO</p>
        <h1>制作台</h1>
      </div>
      <button type="button" class="ghost" id="btn-edit-home">改首页</button>
    </header>

    <section class="focus" aria-label="继续">
      <p class="kicker" id="kicker">继续</p>
      <h2 id="focus-name">加载中…</h2>
      <p class="meta" id="focus-meta"></p>
      <div class="focus-actions">
        <button type="button" class="primary" id="btn-open">打开</button>
        <button type="button" class="ghost" id="btn-studio">Studio</button>
      </div>
    </section>

    <section>
      <div class="sec-head">
        <h2>全部应用</h2>
        <button type="button" class="linkish" id="btn-new">做新应用</button>
      </div>
      <div class="list" id="list"></div>
    </section>

    <div class="toast" id="toast" hidden></div>
  </div>
  <script src="./main.js"><\/script>
</body>
</html>
`,_=`/* Hallmark · home-v5 · Terminal · studio chrome */
:root {
  --paper: #f7f7f8;
  --paper-2: #eef1ef;
  --ink: #0f1412;
  --muted: #5c6b63;
  --line: #e2e6e3;
  --accent: #0f8f5c;
  --accent-ink: #ffffff;
  --surface: #ffffff;
  --vvh: 100dvh;
  --display: "IBM Plex Mono", ui-monospace, monospace;
  --body: "IBM Plex Sans", system-ui, sans-serif;
  --touch: 44px;
  --radius: 4px;
}

*,
*::before,
*::after { box-sizing: border-box; }

html, body {
  margin: 0;
  min-height: 100%;
  overflow-x: clip;
  background:
    radial-gradient(ellipse 80% 50% at 10% -10%, rgba(15, 143, 92, 0.1), transparent 55%),
    linear-gradient(180deg, var(--paper-2) 0%, var(--paper) 40%);
  color: var(--ink);
  font-family: var(--body);
  font-size: 15px;
  line-height: 1.45;
  color-scheme: light;
}

button {
  appearance: none;
  border: 0;
  background: none;
  font: inherit;
  color: inherit;
  cursor: pointer;
}

.app {
  min-height: var(--vvh, 100dvh);
  max-width: 520px;
  margin: 0 auto;
  padding: 20px 16px calc(24px + env(safe-area-inset-bottom));
  display: grid;
  gap: 20px;
  align-content: start;
}

.top {
  display: grid;
  grid-template-columns: 1fr auto;
  gap: 12px;
  align-items: start;
}

.brand {
  margin: 0 0 4px;
  font-family: var(--display);
  font-size: 0.72rem;
  letter-spacing: 0.08em;
  color: var(--accent);
  font-weight: 600;
}

h1 {
  margin: 0;
  font-family: var(--display);
  font-size: 1.5rem;
  font-weight: 600;
}

.ghost,
.linkish {
  min-height: var(--touch);
  padding: 0 10px;
  color: var(--muted);
  font-weight: 500;
}

.linkish { color: var(--accent); font-weight: 600; }

.focus {
  border: 1px solid var(--line);
  background: var(--surface);
  border-radius: var(--radius);
  padding: 18px 16px;
  display: grid;
  gap: 8px;
  box-shadow: 0 12px 40px rgba(15, 20, 18, 0.08);
}

.kicker {
  margin: 0;
  font-family: var(--display);
  font-size: 0.7rem;
  letter-spacing: 0.06em;
  color: var(--accent);
  text-transform: uppercase;
}

.focus h2 {
  margin: 0;
  font-size: 1.25rem;
  font-weight: 600;
}

.meta {
  margin: 0;
  color: var(--muted);
  font-size: 0.9rem;
}

.focus-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 8px;
}

.primary {
  min-height: var(--touch);
  padding: 0 18px;
  background: var(--accent);
  color: var(--accent-ink);
  border-radius: var(--radius);
  font-weight: 600;
}

.primary:hover { background: #0c7a4e; }

.sec-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 10px;
}

.sec-head h2 {
  margin: 0;
  font-family: var(--display);
  font-size: 0.85rem;
  letter-spacing: 0.04em;
  color: var(--muted);
  font-weight: 600;
}

.list {
  display: grid;
  gap: 8px;
}

.row {
  display: grid;
  grid-template-columns: 1fr auto;
  gap: 8px;
  align-items: center;
  min-height: var(--touch);
  padding: 10px 12px;
  border: 1px solid var(--line);
  background: var(--surface);
  border-radius: var(--radius);
  text-align: left;
}

.row strong {
  display: block;
  font-weight: 600;
}

.row span {
  display: block;
  color: var(--muted);
  font-size: 0.85rem;
}

.row em {
  font-style: normal;
  font-family: var(--display);
  font-size: 0.75rem;
  color: var(--accent);
}

.dock {
  position: fixed;
  left: 50%;
  bottom: calc(12px + env(safe-area-inset-bottom));
  transform: translateX(-50%);
  display: flex;
  gap: 6px;
  padding: 6px;
  background: var(--ink);
  border-radius: var(--radius);
  z-index: 2;
  max-width: min(100%, 480px);
}

.dock-btn {
  min-height: 40px;
  padding: 0 12px;
  color: #e7f2ec;
  font-size: 0.85rem;
  font-weight: 500;
  border-radius: 2px;
  white-space: nowrap;
}

.dock-btn.accent {
  background: var(--accent);
  color: var(--accent-ink);
  font-weight: 600;
}

.toast {
  position: fixed;
  left: 50%;
  bottom: calc(24px + env(safe-area-inset-bottom));
  transform: translateX(-50%);
  background: var(--ink);
  color: #fff;
  padding: 10px 14px;
  border-radius: var(--radius);
  font-size: 0.9rem;
  z-index: 3;
  max-width: min(360px, 90vw);
}
`,v=`const host = createSepzokHostClient()

const els = {
  kicker: document.getElementById('kicker'),
  name: document.getElementById('focus-name'),
  meta: document.getElementById('focus-meta'),
  open: document.getElementById('btn-open'),
  studio: document.getElementById('btn-studio'),
  list: document.getElementById('list'),
  toast: document.getElementById('toast'),
}

let focusApp = null
let toastTimer = 0

function showToast(msg) {
  els.toast.textContent = msg
  els.toast.hidden = false
  window.clearTimeout(toastTimer)
  toastTimer = window.setTimeout(() => {
    els.toast.hidden = true
  }, 2200)
}

function escapeHtml(s) {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function relTime(ts) {
  const d = Date.now() - ts
  if (d < 60_000) return '刚刚'
  if (d < 3600_000) return \`\${Math.floor(d / 60_000)} 分钟前\`
  if (d < 86400_000) return \`\${Math.floor(d / 3600_000)} 小时前\`
  return new Date(ts).toLocaleString('zh-CN', {
    month: 'numeric',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

async function ensureDefault(apps) {
  if (apps.length) return apps
  showToast('正在安装今日工作台…')
  const installed = await host.installPreset('today-workbench')
  return [installed]
}

async function refresh() {
  try {
    let apps = await host.listApps()
    apps = await ensureDefault(apps)
    const lastId = await host.getLastAppId()
    focusApp = (lastId && apps.find((a) => a.id === lastId)) || apps[0]
    els.name.textContent = focusApp.name
    els.meta.textContent = \`上次打开 \${relTime(focusApp.updatedAt)} · \${focusApp.description || '轻应用'}\`
    els.kicker.textContent = lastId ? '继续' : '开始'
    els.list.innerHTML = ''
    for (const app of apps) {
      const btn = document.createElement('button')
      btn.type = 'button'
      btn.className = 'row'
      const isFocus = app.id === focusApp.id
      btn.innerHTML = \`<span><strong>\${escapeHtml(app.name)}</strong><span>\${escapeHtml(app.description || '轻应用')}</span></span>\${isFocus ? '<em>焦点</em>' : '<em>打开</em>'}\`
      btn.addEventListener('click', () => {
        host.openApp(app.id).catch((e) => showToast(String(e.message || e)))
      })
      els.list.appendChild(btn)
    }
  } catch (err) {
    showToast(err instanceof Error ? err.message : String(err))
  }
}

els.open.addEventListener('click', () => {
  if (!focusApp) return
  host.openApp(focusApp.id).catch((e) => showToast(String(e.message || e)))
})

function openHomeStudio() {
  host.openStudio('home').catch((e) => showToast(String(e.message || e)))
}

els.studio.addEventListener('click', openHomeStudio)
document.getElementById('btn-edit-home')?.addEventListener('click', openHomeStudio)
document.getElementById('btn-studio-dock')?.addEventListener('click', openHomeStudio)
document.getElementById('btn-new')?.addEventListener('click', () => {
  host.openStudio('new').catch((e) => showToast(String(e.message || e)))
})
// Host bottom nav owns settings/library; keep bridge refs for capability matrix.
document.getElementById('btn-settings')?.addEventListener('click', () => {
  host.openSettings().catch((e) => showToast(String(e.message || e)))
})
document.getElementById('btn-settings-dock')?.addEventListener('click', () => {
  host.openSettings().catch((e) => showToast(String(e.message || e)))
})
document.getElementById('btn-library')?.addEventListener('click', () => {
  host.openLibrary().catch((e) => showToast(String(e.message || e)))
})

window.addEventListener('sepzok-apps-changed', () => {
  void refresh()
})
void refresh()
`,y=`<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover, interactive-widget=resizes-content" />
  <meta name="color-scheme" content="dark" />
  <title>制作台 · 暗色</title>
  <link rel="stylesheet" href="./styles.css" />
</head>
<body>
  <div class="app">
    <header class="top">
      <div>
        <p class="brand">SEPZAP · STUDIO</p>
        <h1>制作台</h1>
      </div>
      <button type="button" class="ghost" id="btn-edit-home">改首页</button>
    </header>

    <section class="focus" aria-label="继续">
      <p class="kicker" id="kicker">继续</p>
      <h2 id="focus-name">加载中…</h2>
      <p class="meta" id="focus-meta"></p>
      <div class="focus-actions">
        <button type="button" class="primary" id="btn-open">打开</button>
        <button type="button" class="ghost" id="btn-studio">Studio</button>
      </div>
    </section>

    <section>
      <div class="sec-head">
        <h2>全部应用</h2>
        <button type="button" class="linkish" id="btn-new">做新应用</button>
      </div>
      <div class="list" id="list"></div>
    </section>

    <div class="toast" id="toast" hidden></div>
  </div>
  <script src="./main.js"><\/script>
</body>
</html>
`,b=`/* Hallmark · home-v6 · Terminal dark · studio chrome */
:root {
  --paper: #0b1210;
  --paper-2: #0d1613;
  --ink: #e7f2ec;
  --muted: #8aa399;
  --line: #24312c;
  --accent: #3dffa8;
  --accent-ink: #04110b;
  --surface: #16201c;
  --vvh: 100dvh;
  --display: "IBM Plex Mono", ui-monospace, monospace;
  --body: "IBM Plex Sans", system-ui, sans-serif;
  --touch: 44px;
  --radius: 4px;
}

*,
*::before,
*::after { box-sizing: border-box; }

html, body {
  margin: 0;
  min-height: 100%;
  overflow-x: clip;
  background:
    radial-gradient(ellipse 80% 50% at 10% -10%, rgba(61, 255, 168, 0.08), transparent 55%),
    linear-gradient(180deg, var(--paper-2) 0%, var(--paper) 40%);
  color: var(--ink);
  font-family: var(--body);
  font-size: 15px;
  line-height: 1.45;
  color-scheme: dark;
}

button {
  appearance: none;
  border: 0;
  background: none;
  font: inherit;
  color: inherit;
  cursor: pointer;
}

.app {
  min-height: var(--vvh, 100dvh);
  max-width: 520px;
  margin: 0 auto;
  padding: 20px 16px calc(24px + env(safe-area-inset-bottom));
  display: grid;
  gap: 20px;
  align-content: start;
}

.top {
  display: grid;
  grid-template-columns: 1fr auto;
  gap: 12px;
  align-items: start;
}

.brand {
  margin: 0 0 4px;
  font-family: var(--display);
  font-size: 0.72rem;
  letter-spacing: 0.08em;
  color: var(--accent);
  font-weight: 600;
}

h1 {
  margin: 0;
  font-family: var(--display);
  font-size: 1.5rem;
  font-weight: 600;
}

.ghost,
.linkish {
  min-height: var(--touch);
  padding: 0 10px;
  color: var(--muted);
  font-weight: 500;
}

.linkish { color: var(--accent); font-weight: 600; }

.focus {
  border: 1px solid var(--line);
  background: var(--surface);
  border-radius: var(--radius);
  padding: 18px 16px;
  display: grid;
  gap: 8px;
  box-shadow: 0 12px 40px rgba(0, 0, 0, 0.35);
}

.kicker {
  margin: 0;
  font-family: var(--display);
  font-size: 0.7rem;
  letter-spacing: 0.06em;
  color: var(--accent);
  text-transform: uppercase;
}

.focus h2 {
  margin: 0;
  font-size: 1.25rem;
  font-weight: 600;
}

.meta {
  margin: 0;
  color: var(--muted);
  font-size: 0.9rem;
}

.focus-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 8px;
}

.primary {
  min-height: var(--touch);
  padding: 0 18px;
  background: var(--accent);
  color: var(--accent-ink);
  border-radius: var(--radius);
  font-weight: 600;
}

.primary:hover { background: #6dffc0; }

.sec-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 10px;
}

.sec-head h2 {
  margin: 0;
  font-family: var(--display);
  font-size: 0.85rem;
  letter-spacing: 0.04em;
  color: var(--muted);
  font-weight: 600;
}

.list {
  display: grid;
  gap: 8px;
}

.row {
  display: grid;
  grid-template-columns: 1fr auto;
  gap: 8px;
  align-items: center;
  min-height: var(--touch);
  padding: 10px 12px;
  border: 1px solid var(--line);
  background: var(--surface);
  border-radius: var(--radius);
  text-align: left;
}

.row strong {
  display: block;
  font-weight: 600;
}

.row span {
  display: block;
  color: var(--muted);
  font-size: 0.85rem;
}

.row em {
  font-style: normal;
  font-family: var(--display);
  font-size: 0.75rem;
  color: var(--accent);
}

.dock {
  position: fixed;
  left: 50%;
  bottom: calc(12px + env(safe-area-inset-bottom));
  transform: translateX(-50%);
  display: flex;
  gap: 6px;
  padding: 6px;
  background: #121a17;
  border: 1px solid var(--line);
  border-radius: var(--radius);
  z-index: 2;
  max-width: min(100%, 480px);
}

.dock-btn {
  min-height: 40px;
  padding: 0 12px;
  color: var(--ink);
  font-size: 0.85rem;
  font-weight: 500;
  border-radius: 2px;
  white-space: nowrap;
}

.dock-btn.accent {
  background: var(--accent);
  color: var(--accent-ink);
  font-weight: 600;
}

.toast {
  position: fixed;
  left: 50%;
  bottom: calc(24px + env(safe-area-inset-bottom));
  transform: translateX(-50%);
  background: #121a17;
  border: 1px solid var(--line);
  color: var(--ink);
  padding: 10px 14px;
  border-radius: var(--radius);
  font-size: 0.9rem;
  z-index: 3;
  max-width: min(360px, 90vw);
}
`,x=`const host = createSepzokHostClient()

const els = {
  kicker: document.getElementById('kicker'),
  name: document.getElementById('focus-name'),
  meta: document.getElementById('focus-meta'),
  open: document.getElementById('btn-open'),
  studio: document.getElementById('btn-studio'),
  list: document.getElementById('list'),
  toast: document.getElementById('toast'),
}

let focusApp = null
let toastTimer = 0

function showToast(msg) {
  els.toast.textContent = msg
  els.toast.hidden = false
  window.clearTimeout(toastTimer)
  toastTimer = window.setTimeout(() => {
    els.toast.hidden = true
  }, 2200)
}

function escapeHtml(s) {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function relTime(ts) {
  const d = Date.now() - ts
  if (d < 60_000) return '刚刚'
  if (d < 3600_000) return \`\${Math.floor(d / 60_000)} 分钟前\`
  if (d < 86400_000) return \`\${Math.floor(d / 3600_000)} 小时前\`
  return new Date(ts).toLocaleString('zh-CN', {
    month: 'numeric',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

async function ensureDefault(apps) {
  if (apps.length) return apps
  showToast('正在安装今日工作台…')
  const installed = await host.installPreset('today-workbench')
  return [installed]
}

async function refresh() {
  try {
    let apps = await host.listApps()
    apps = await ensureDefault(apps)
    const lastId = await host.getLastAppId()
    focusApp = (lastId && apps.find((a) => a.id === lastId)) || apps[0]
    els.name.textContent = focusApp.name
    els.meta.textContent = \`上次打开 \${relTime(focusApp.updatedAt)} · \${focusApp.description || '轻应用'}\`
    els.kicker.textContent = lastId ? '继续' : '开始'
    els.list.innerHTML = ''
    for (const app of apps) {
      const btn = document.createElement('button')
      btn.type = 'button'
      btn.className = 'row'
      const isFocus = app.id === focusApp.id
      btn.innerHTML = \`<span><strong>\${escapeHtml(app.name)}</strong><span>\${escapeHtml(app.description || '轻应用')}</span></span>\${isFocus ? '<em>焦点</em>' : '<em>打开</em>'}\`
      btn.addEventListener('click', () => {
        host.openApp(app.id).catch((e) => showToast(String(e.message || e)))
      })
      els.list.appendChild(btn)
    }
  } catch (err) {
    showToast(err instanceof Error ? err.message : String(err))
  }
}

els.open.addEventListener('click', () => {
  if (!focusApp) return
  host.openApp(focusApp.id).catch((e) => showToast(String(e.message || e)))
})

function openHomeStudio() {
  host.openStudio('home').catch((e) => showToast(String(e.message || e)))
}

els.studio.addEventListener('click', openHomeStudio)
document.getElementById('btn-edit-home')?.addEventListener('click', openHomeStudio)
document.getElementById('btn-studio-dock')?.addEventListener('click', openHomeStudio)
document.getElementById('btn-new')?.addEventListener('click', () => {
  host.openStudio('new').catch((e) => showToast(String(e.message || e)))
})
// Host bottom nav owns settings/library; keep bridge refs for capability matrix.
document.getElementById('btn-settings')?.addEventListener('click', () => {
  host.openSettings().catch((e) => showToast(String(e.message || e)))
})
document.getElementById('btn-settings-dock')?.addEventListener('click', () => {
  host.openSettings().catch((e) => showToast(String(e.message || e)))
})
document.getElementById('btn-library')?.addEventListener('click', () => {
  host.openLibrary().catch((e) => showToast(String(e.message || e)))
})

window.addEventListener('sepzok-apps-changed', () => {
  void refresh()
})
void refresh()
`,S=[{presetId:`home-v1`,appId:`sepzok-home-v1`,name:`今日随造`,description:`温暖日常首页：大入口 + 我的应用。`,dir:`src/lib/presets/homes/v1-today-pocket`},{presetId:`home-v2`,appId:`sepzok-home-v2`,name:`仪表盘宫格`,description:`清晰工具墙：快捷条 + 应用磁贴。`,dir:`src/lib/presets/homes/v2-dashboard-grid`},{presetId:`home-v3`,appId:`sepzok-home-v3`,name:`单主应用焦点`,description:`少选择：突出继续使用一个主应用。`,dir:`src/lib/presets/homes/v3-single-focus`},{presetId:`home-v4`,appId:`sepzok-home-v4`,name:`情景首页`,description:`按出门前 / 工作时 / 随手记组织入口。`,dir:`src/lib/presets/homes/v4-scene-home`},{presetId:`home-v5`,appId:`sepzok-home-v5`,name:`制作台`,description:`Studio 终端感：继续上次 + 应用列表 + 快捷进 Studio。`,dir:`src/lib/presets/homes/v5-terminal-home`},{presetId:`home-v6`,appId:`sepzok-home-v6`,name:`制作台 · 暗色`,description:`暗绿终端：继续上次 + 应用列表 + 快捷进 Studio。`,dir:`src/lib/presets/homes/v6-terminal-dark-home`}];function C(e,t,n){return{"index.html":e,"styles.css":t,"main.js":`${r}\n${n}`}}var w={"home-v1":C(i,a,o),"home-v2":C(s,c,l),"home-v3":C(u,d,f),"home-v4":C(p,m,h),"home-v5":C(g,_,v),"home-v6":C(y,b,x)};function T(e){return S.find(t=>t.presetId===e)}function E(e){return{...w[e]}}function D(e){let t=T(e);if(!t)throw Error(`未知首页预制：${e}`);let n=Date.now();return{id:t.appId,name:t.name,description:t.description,files:E(e),entry:`index.html`,messages:[],createdAt:n,updatedAt:n,role:`home`,presetId:e}}var O=e({isOfficialTemplateCloudOnlyError:()=>M,resolveOfficialTemplateFiles:()=>P}),k=`official_template_cloud_only`;function A(e){return n({...e,source:`builtin`})}function j(e){return Error(`${k}:${e}`)}function M(e){return e instanceof Error&&e.message.startsWith(`official_template_cloud_only:`)}function N(e,t){return{meta:e,files:{...t.files},entry:t.entry||`index.html`,name:e.name||t.name,description:e.description||t.description,packageKey:t.packageKey??e.packageKey,packageVersion:t.packageVersion??e.version,requestedCapabilities:t.requestedCapabilities,acceptShare:t.acceptShare,acceptScan:t.acceptScan,acceptKeyboard:t.acceptKeyboard,quickActions:t.quickActions,homeWidget:t.homeWidget,preferredOrientation:t.preferredOrientation,themeColor:t.themeColor,colorScheme:t.colorScheme,role:t.role,ports:t.ports}}function P(e){let n=t(e);if(!n)throw Error(`unknown_official_template:${e}`);if(n.kind===`skin`&&n.chromeSkinId)throw Error(`chrome_skin_no_package:${e}:use selectAppearance(${n.chromeSkinId})`);if(n.kind===`scene`)throw Error(`scene_template_no_app_files:${e}:use scene tools / enable scene`);if(n.source===`cloud`)throw j(e);let r=n.packageSlug||n.id;if(n.kind===`home`&&r.startsWith(`home-v`))return{meta:n,files:E(r),entry:`index.html`,name:n.name,description:n.description,role:`home`,packageVersion:n.version};if(n.kind===`domain`)throw Error(`domain_templates_retired:${e}`);let i=L(r);if(i)return N(n,{...i,name:n.name,description:n.description});throw Error(`official_template_files_unavailable:${e}`)}var F=null;function I(e){F=e}function L(e){return F?.(e)??null}export{S as a,T as c,O as i,I as n,D as o,P as r,E as s,A as t};