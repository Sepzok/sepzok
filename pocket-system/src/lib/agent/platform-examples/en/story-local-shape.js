/**
 * Sepzok platform example: local novel app shape (not the full preset)
 * Source of truth for Agent tool read_platform_example id=story-local-shape
 *
 * Split into classic-script modules (no ESM): store / ai / queue / app.
 * Persist with localStorage + app prefix (host may back it with IndexedDB).
 * Stream chapters via sepzok.ai.chatStream; export via sepzok.share.send.
 */
var PREFIX = 'story-local:' // stable app-specific prefix

function loadProjects() {
  try {
    var raw = localStorage.getItem(PREFIX + 'projects')
    var list = raw ? JSON.parse(raw) : []
    return Array.isArray(list) ? list : []
  } catch (e) {
    console.warn('loadProjects failed', e)
    return []
  }
}

function saveProjects(list) {
  try {
    localStorage.setItem(PREFIX + 'projects', JSON.stringify(list || []))
  } catch (e) {
    throw new Error('Local storage failed: not enough space or disabled')
  }
}

/** Queue job: { id, projectId, status: pending|running|done|failed, error } */
function enqueueChapterJobs(projectId, count) {
  var key = PREFIX + 'queue'
  var q = []
  try {
    q = JSON.parse(localStorage.getItem(key) || '[]')
  } catch (e) {
    q = []
  }
  if (!Array.isArray(q)) q = []
  var n = Math.max(1, Math.min(10, Number(count) || 1))
  for (var i = 0; i < n; i++) {
    q.push({
      id: 'job_' + Date.now() + '_' + i,
      projectId: projectId,
      status: 'pending',
      error: '',
    })
  }
  localStorage.setItem(key, JSON.stringify(q))
  // Runner should pick pending jobs while the app is open; restore after reopen.
}

async function shareFullText(title, text) {
  if (!window.sepzok || !sepzok.share || typeof sepzok.share.send !== 'function') {
    throw new Error('sepzok.share is only available in RunView / the installed app')
  }
  return sepzok.share.send({
    title: title || 'On-device novel',
    text: String(text || '').slice(0, 8000),
  })
}

// File split suggestion for Agent:
// store.js — load/save projects + queue
// ai.js — build prompts + sepzok.ai.chatStream wrapper
// queue.js — pending→running→done/failed; pause/retry
// app.js — mobile single-column screens
