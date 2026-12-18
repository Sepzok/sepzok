const host = createSepzokHostClient()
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
    btn.innerHTML = `<strong>${escapeHtml(app.name)}</strong><span>${escapeHtml(app.description || '轻应用')}</span>`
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
