const host = createSepzokHostClient()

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
    btn.innerHTML = `<strong>${escapeHtml(app.name)}</strong><span>更新 ${relTime(app.updatedAt)}</span>`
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
  if (d < 3600_000) return `${Math.floor(d / 60_000)} 分钟前`
  if (d < 86400_000) return `${Math.floor(d / 3600_000)} 小时前`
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
