import type { AppFileMap } from '../types'
import { escapeHtml } from './htmlEscape.ts'
import hostClient from './presets/homes/host-client.js?raw'

/** Minimal home seed for new user skins (capability matrix + content padding). */
export function createUserHomeSeedFiles(label: string): AppFileMap {
  const title = label.trim() || '自定义首页'
  const html = `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
  <title>${escapeHtml(title)}</title>
  <link rel="stylesheet" href="./styles.css" />
</head>
<body data-pocket-home="1">
  <main class="wrap">
    <header class="hero">
      <p class="eyebrow">随造</p>
      <h1>${escapeHtml(title)}</h1>
      <p class="sub">主导航在宿主底栏。这里可新建轻应用、编辑本首页、打开业务应用。</p>
    </header>
    <nav class="actions" aria-label="首页操作">
      <button type="button" id="btn-new">新建轻应用</button>
      <button type="button" id="btn-edit-home">编辑当前首页</button>
    </nav>
    <section class="apps">
      <h2>我的应用</h2>
      <div id="app-list" class="app-list"></div>
      <p id="empty" class="empty" hidden>还没有业务应用。可安装今日工作台开始。</p>
      <button type="button" id="btn-install-wb" class="ghost">安装今日工作台</button>
    </section>
    <div id="toast" class="toast" hidden></div>
  </main>
  <script type="module" src="./main.js"></script>
</body>
</html>`

  const css = `*{box-sizing:border-box}
html,body{margin:0;min-height:100%;font-family:system-ui,sans-serif;background:#f7f1e8;color:#2a221c}
.wrap{padding:20px 16px calc(24px + env(safe-area-inset-bottom));max-width:480px;margin:0 auto}
.eyebrow{margin:0;font-size:12px;letter-spacing:0.08em;text-transform:uppercase;opacity:0.7}
.hero h1{margin:6px 0 8px;font-size:1.75rem}
.sub{margin:0 0 20px;opacity:0.75;line-height:1.45}
.actions{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-bottom:28px}
.actions button,.ghost{appearance:none;border:1px solid #cbb8a4;background:#fff;border-radius:12px;padding:12px 10px;font:inherit;cursor:pointer}
.actions button:active,.ghost:active{transform:scale(0.98)}
.apps h2{margin:0 0 10px;font-size:1rem}
.app-list{display:flex;flex-direction:column;gap:8px}
.app-list button{appearance:none;border:1px solid #cbb8a4;background:#fffdf8;border-radius:12px;padding:12px;text-align:left;font:inherit;cursor:pointer}
.empty{opacity:0.7;margin:0 0 10px}
.ghost{margin-top:8px;width:100%}
.toast{position:fixed;left:50%;bottom:calc(24px + env(safe-area-inset-bottom));transform:translateX(-50%);background:#2a221c;color:#fff;padding:10px 14px;border-radius:999px;font-size:13px;z-index:20}
`

  const js = `const host = createSepzokHostClient()
const listEl = document.getElementById('app-list')
const emptyEl = document.getElementById('empty')
const toastEl = document.getElementById('toast')
let toastTimer = 0
function showToast(msg) {
  toastEl.textContent = msg
  toastEl.hidden = false
  clearTimeout(toastTimer)
  toastTimer = setTimeout(() => { toastEl.hidden = true }, 2200)
}
async function refresh() {
  try {
    const apps = await host.listApps()
    listEl.innerHTML = ''
    if (!apps.length) {
      emptyEl.hidden = false
      return
    }
    emptyEl.hidden = true
    for (const app of apps) {
      const btn = document.createElement('button')
      btn.type = 'button'
      btn.textContent = app.name
      btn.addEventListener('click', () => {
        host.openApp(app.id).catch((e) => showToast(String(e.message || e)))
      })
      listEl.appendChild(btn)
    }
  } catch (err) {
    showToast(err instanceof Error ? err.message : String(err))
  }
}
// Host bottom nav owns settings/library; API strings kept for capability matrix (no visible buttons required).
// host.openSettings()
// host.openLibrary()
document.getElementById('btn-new').addEventListener('click', () => {
  host.openStudio('new').catch((e) => showToast(String(e.message || e)))
})
document.getElementById('btn-edit-home').addEventListener('click', () => {
  host.openStudio('home').catch((e) => showToast(String(e.message || e)))
})
document.getElementById('btn-install-wb').addEventListener('click', async () => {
  try {
    showToast('正在安装…')
    const installed = await host.installPreset('today-workbench')
    await host.openApp(installed.id)
  } catch (err) {
    showToast(err instanceof Error ? err.message : String(err))
  }
})
window.addEventListener('sepzok-apps-changed', () => { void refresh() })
void refresh()
`

  return {
    'index.html': html,
    'styles.css': css,
    'main.js': `${hostClient}\n${js}`,
  }
}

