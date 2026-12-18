const host = createSepzokHostClient()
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
      btn.innerHTML = `<strong>${escapeHtml(app.name)}</strong><span>打开</span>`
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
