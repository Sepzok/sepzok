/**
 * Sepzok platform example: sepzok.session (session-data via mine mesh)
 * Source of truth for Agent tool read_platform_example id=session-data
 * Runtime bridge: src/lib/runtime/sessionBridge.ts
 *
 * 宿主代理会话数据。轻应用不填地址、端口、空间 id 或用户头。
 * 须 requestedCapabilities：sepzok-session + session_data（修改另加 session_data_write）。
 * 打开时点选设备名/空间名，并同意查看或修改。
 * 未分享、未同意、空空间 → 失败可见，不要改走第二路。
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
    document.body.textContent = '需要宿主会话数据能力'
    return
  }
  try {
    // Call only from the shared view. For write/unlink keep the original
    // ifRevision from read().revision or search().revisions[i].
    const opened = await window.sepzok.session.open({ write: false })
    if (!opened || opened.ok === false) {
      document.body.textContent = '打开会话数据失败'
      return
    }
    const rows = await window.sepzok.session.search({ model: 'note.note', limit: 5 })
    const total = rows && typeof rows.total === 'number' ? rows.total : 0
    document.body.textContent =
      '空间「' +
      (opened.spaceName || '') +
      '」笔记 ' +
      total +
      ' 条'
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err)
    document.body.textContent = msg
  }
})()
