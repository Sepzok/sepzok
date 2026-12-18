const host = createSepzokHostClient()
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
  if (d < 3600_000) return `${Math.floor(d / 60_000)} 分钟前`
  if (d < 86400_000) return `${Math.floor(d / 3600_000)} 小时前`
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
    els.meta.textContent = `上次打开 ${relTime(focusApp.updatedAt)}`
    els.kicker.textContent = lastId ? '继续' : '开始'
    els.list.innerHTML = ''
    for (const app of rest) {
      const btn = document.createElement('button')
      btn.type = 'button'
      btn.className = 'other'
      btn.innerHTML = `<strong>${escapeHtml(app.name)}</strong><span>打开</span>`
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
