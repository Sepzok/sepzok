/**
 * Sepzok platform example: sepzok.listPreview（应用列表一行摘要）
 * Source of truth for Agent tool read_platform_example id=list-preview
 * Runtime: RunView + Studio 预览在有 appId 时注入。无需授权。
 *
 * 管理列表副标题、主屏宫格长按预览优先显示这条本机摘要；没有时才用 description。
 * 禁止 set_meta / 改 description 来塞流水、最近一条等运行时数据（会进包、会导出）。
 * 只推纯文本，勿 HTML / 富文本。
 */
function hasListPreview() {
  return (
    typeof sepzok !== 'undefined' &&
    sepzok.listPreview &&
    typeof sepzok.listPreview.set === 'function'
  )
}

/**
 * @param {string} text
 * @param {number} [at]
 */
async function publishHomeLine(text, at) {
  var line = String(text || '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim()
  if (!line) {
    if (hasListPreview()) await sepzok.listPreview.clear()
    return null
  }
  if (!hasListPreview()) {
    // 预览未注入时跳过，勿改 description
    return null
  }
  return sepzok.listPreview.set({ text: line, at: at })
}

async function clearHomeLine() {
  if (!hasListPreview()) return
  await sepzok.listPreview.clear()
}

// 记账：有最近一笔就推「餐食 · -28.00 · 午饭面」；清空流水则 clear。
// publishHomeLine('餐食 · -28.00 · 午饭面', row.at)
void publishHomeLine
void clearHomeLine
