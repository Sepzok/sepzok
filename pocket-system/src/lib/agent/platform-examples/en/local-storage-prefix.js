/**
 * Sepzok platform example: localStorage key prefix + empty/error states
 * Source of truth for Agent tool read_platform_example id=local-storage-prefix
 * Preview/run sandbox has no allow-same-origin; host always injects a working
 * localStorage bridge (memory + IndexedDB per appId). Prefix keys; try/catch for quota.
 * Short records only. Images, video, and other files use sepzok.files.save
 * (read_platform_example id=files-save). A data URL file is rejected.
 */
const PREFIX = 'my-app-' // use a stable app-specific prefix

const KEYS = {
  notes: PREFIX + 'notes',
  todos: PREFIX + 'todos',
}

function loadJSON(key, fallback) {
  try {
    const raw = localStorage.getItem(key)
    if (raw == null) return fallback
    return JSON.parse(raw)
  } catch {
    // quota / private mode / bad JSON
    return fallback
  }
}

function saveJSON(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
    return true
  } catch {
    // quota / private mode
    return false
  }
}

function getNotes() {
  return loadJSON(KEYS.notes, '')
}

function setNotes(text) {
  if (!saveJSON(KEYS.notes, text)) {
    const el = document.querySelector('#error')
    if (el) el.textContent = 'Local save failed (storage full or private mode)'
  }
}
