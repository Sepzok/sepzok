/**
 * Sepzok platform example: sepzok.session (session-data via mine mesh)
 * Source of truth for Agent tool read_platform_example id=session-data
 * Runtime bridge: src/lib/runtime/sessionBridge.ts
 *
 * Host-mediated session data. Do not type URLs, ports, space ids, or user headers.
 * Needs requestedCapabilities: sepzok-session + session_data (add session_data_write to modify).
 * On open, pick a device/space name and allow view or modify.
 * Unshared / denied / empty spaces → visible failure; do not invent a second path.
 *
 * Studio Agent (not app JS):
 *   set_meta({
 *     requestedCapabilities: [{
 *       connectionId: 'sepzok-session',
 *       capabilities: ['session_data']
 *     }]
 *   })
 */
;(async () => {
  const s = window.sepzok && window.sepzok.session
  if (!s || typeof s.open !== 'function') {
    document.body.textContent = 'Session data host bridge is required'
    return
  }
  try {
    // Call only from the shared view. For write/unlink keep the original
    // ifRevision from read().revision or search().revisions[i].
    const opened = await window.sepzok.session.open({ write: false })
    if (!opened || opened.ok === false) {
      document.body.textContent = 'Failed to open session data'
      return
    }
    const rows = await window.sepzok.session.search({ model: 'note.note', limit: 5 })
    const total = rows && typeof rows.total === 'number' ? rows.total : 0
    document.body.textContent =
      'Space “' +
      (opened.spaceName || '') +
      '” has ' +
      total +
      ' notes'
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err)
    document.body.textContent = msg
  }
})()
