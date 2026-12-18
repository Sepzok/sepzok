const host = createSepzokHostClient()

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
  if (d < 3600_000) return `${Math.floor(d / 60_000)} 分钟前`
  if (d < 86400_000) return `${Math.floor(d / 3600_000)} 小时前`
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
    els.meta.textContent = `上次打开 ${relTime(focusApp.updatedAt)} · ${focusApp.description || '轻应用'}`
    els.kicker.textContent = lastId ? '继续' : '开始'
    els.list.innerHTML = ''
    for (const app of apps) {
      const btn = document.createElement('button')
      btn.type = 'button'
      btn.className = 'row'
      const isFocus = app.id === focusApp.id
      btn.innerHTML = `<span><strong>${escapeHtml(app.name)}</strong><span>${escapeHtml(app.description || '轻应用')}</span></span>${isFocus ? '<em>焦点</em>' : '<em>打开</em>'}`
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
