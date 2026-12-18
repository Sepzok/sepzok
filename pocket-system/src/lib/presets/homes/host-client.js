/** Shared host bridge client for home light-apps (inlined into each home main.js). */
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
