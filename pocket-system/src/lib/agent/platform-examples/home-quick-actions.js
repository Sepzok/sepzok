/**
 * Sepzok platform example: home-list quick actions
 * Source of truth for Agent tool read_platform_example id=home-quick-actions
 * Runtime: RunView + Studio 预览在有 appId 时注入 sepzok.quickAction。无需授权。
 *
 * Studio Agent (not app JS):
 *   set_meta({
 *     quickActions: [
 *       { id: 'new-note', label: '写笔记', description: '打开并写一条笔记' },
 *       { id: 'search', label: '查找' },
 *     ],
 *   })
 * Clear: set_meta({ quickActions: null })
 *
 * 主屏宫格长按、管理列表对该应用显示这些操作。
 * 点选后打开本应用，启动时 consume 一次 { id, arguments? }。普通点开 consume 为 null。
 * Studio 打开时可能带 arguments.text。id：小写 slug；label：短纯文本；
 * description 可选给模型；最多 6 项。勿用 HTML。
 */
function hasQuickAction() {
  return (
    typeof sepzok !== 'undefined' &&
    sepzok.quickAction &&
    typeof sepzok.quickAction.consume === 'function'
  )
}

/**
 * Call once on startup (RunView). consume() is one-shot.
 * Shape: { id: string, arguments?: object } | null
 */
async function consumeHomeQuickAction() {
  if (!hasQuickAction()) return null
  try {
    return await sepzok.quickAction.consume()
  } catch (err) {
    console.warn('quickAction consume failed', err)
    return null
  }
}

async function applyHomeQuickAction() {
  var pending = await consumeHomeQuickAction()
  if (!pending || !pending.id) return
  if (pending.id === 'new-note') {
    var el = document.querySelector('#compose')
    if (el) el.focus()
  }
}

document.addEventListener('DOMContentLoaded', function () {
  applyHomeQuickAction()
})
