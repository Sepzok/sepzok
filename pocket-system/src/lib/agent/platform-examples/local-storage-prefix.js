// Sandbox: no allow-same-origin. Do not reach into parent or top.
// New apps: shared/records.js. Use the prefixed localStorage bridge only
// when editing a legacy app; wrap those reads and writes in try/catch.
// 旧应用写入失败时提示空间不足或隐私模式。导出参考 files-save 的 data URL 示例。
// Private files belong in records.files or attachments. Export only on user action.
async function loadTheme() {
  return records.settings.get('theme', 'system')
}
async function saveTheme(theme) {
  try {
    await records.settings.set('theme', theme)
    return true
  } catch (error) {
    const message = document.querySelector('#error')
    if (message) message.textContent = '保存失败，请重试'
    else throw error
    return false
  }
}
