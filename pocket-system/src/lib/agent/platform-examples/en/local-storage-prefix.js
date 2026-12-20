// Sandbox: no allow-same-origin. Do not reach into parent or top.
// New apps: shared/records.js. Use the prefixed localStorage bridge only
// when editing a legacy app; wrap those reads and writes in try/catch.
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
    if (message) message.textContent = 'Could not save. Try again.'
    else throw error
    return false
  }
}
