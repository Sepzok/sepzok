/**
 * Sepzok platform example: sepzok.harness.archiveSession
 * Source of truth for Agent tool read_platform_example id=harness-archive
 * Runtime bridge: src/lib/runtime.ts
 *
 * Archive the current chat instead of wiping history. Host stores the session
 * and may distill incremental harness rules (watermarked; no re-scan of old turns).
 * Studio Agent uses search_harness_rules / read_harness_rule on demand; AI 对话由宿主按相关性近端注入。
 * Manage rules in 设置 → 高级 → Harness 规则.
 */
function hasSepzokHarness() {
  return (
    typeof sepzok !== 'undefined' &&
    sepzok.harness &&
    typeof sepzok.harness.archiveSession === 'function'
  )
}

/**
 * @param {Array<{role:string,content:string}>} messages
 * @param {{ sessionId?: string, analyzedThrough?: number, title?: string }} [meta]
 */
async function archiveChatAndStartNew(messages, meta) {
  if (!hasSepzokHarness()) {
    throw new Error(
      '当前环境无 sepzok.harness。未归档，勿清空本地消息。',
    )
  }
  var list = Array.isArray(messages) ? messages : []
  if (!list.length) {
    return { ok: true, empty: true }
  }
  var m = meta || {}
  return sepzok.harness.archiveSession({
    messages: list.map(function (row) {
      return { role: row.role, content: row.content }
    }),
    sessionId: m.sessionId,
    analyzedThrough: m.analyzedThrough,
    title: m.title,
  })
}

// After archive succeeds, clear local active messages and start a blank thread.
// Do NOT clear first if archive throws — history must stay.
