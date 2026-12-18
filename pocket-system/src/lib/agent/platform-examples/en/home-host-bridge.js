/**
 * Sepzok platform example: home host bridge
 * Source of truth for Agent tool read_platform_example id=home-host-bridge
 * Home skins only — do NOT use in ordinary light apps.
 * Host launcher is a grid + five-icon dock. Do not replace the desktop with a home iframe.
 */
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
    }
  })
  function call(method, params) {
    return new Promise((resolve, reject) => {
      const id = ++seq
      pending[id] = { resolve, reject }
      parent.postMessage(
        { source: 'sepzok-host', type: 'request', id, method, params: params || {} },
        '*',
      )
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
    getLastAppId: () => call('getLastAppId'),
  }
}

// Required capability matrix (API strings must appear in home JS; catch + toast).
// Host dock opens create/manage/discover/settings — no visible home buttons required for them.
const host = createSepzokHostClient()
// host.openSettings()   // API string only; host dock owns visible entry
// host.openLibrary()    // API string only; host dock owns visible entry
// host.openStudio('new')  // visible entry required on home
// host.openStudio('home') // visible entry required on home
// host.listApps() includes quickActions when the app set_meta them
// host.openApp(id) / host.openApp(id, actionId) — actionId goes through sepzok.quickAction.consume
// host.installPreset('today-workbench')
// Listen: window.addEventListener('sepzok-apps-changed', refresh)
// Bottom padding ≥ calc(24px + env(safe-area-inset-bottom)) (host dock is outside iframe).
// Layout/appearance/scene switch lives in Settings — do NOT build a second picker.
