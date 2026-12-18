#!/usr/bin/env node
/**
 * Rename the three product roots when they still use the shared default title.
 * A user-chosen title is left as-is.
 */
const DATA = (
  process.env.RECORD_STORE_URL ||
  `http://127.0.0.1:${process.env.RECORD_STORE_PORT || '4531'}`
).replace(/\/$/, '')

const DEFAULTS = new Set(['Sepzok', '随造', 'pocket-system', 'Sepzok nodes', '随造节点'])

const headers = {
  'content-type': 'application/json',
  'x-user-id': 'admin',
  'x-user-groups': 'base.group_system,base.group_user',
}

function wanted(space) {
  const title = String(space.title || '')
  if (!DEFAULTS.has(title)) return null
  if (space.id === 'sepzok:light-apps') return '运行空间'
  if (space.id === 'sepzok:saas') return '节点名单'
  const p = String(space.path || '')
  if (p.endsWith('/pocket-system') || p.endsWith('\\pocket-system')) return '开发空间'
  return null
}

const res = await fetch(`${DATA}/v1/spaces`, { headers })
if (!res.ok) {
  console.error(`[distinguish-space-titles] list failed HTTP ${res.status}`)
  process.exit(1)
}
const body = await res.json()
const spaces = Array.isArray(body) ? body : body.spaces || body.records || []
for (const space of spaces) {
  const next = wanted(space)
  if (!next || next === space.title) continue
  const patch = await fetch(`${DATA}/v1/spaces/${encodeURIComponent(space.id)}`, {
    method: 'PATCH',
    headers,
    body: JSON.stringify({ title: next }),
  })
  if (!patch.ok) {
    console.error(`[distinguish-space-titles] ${space.id} HTTP ${patch.status}`)
    process.exit(1)
  }
  console.log(`[distinguish-space-titles] ${space.id}: ${space.title} → ${next}`)
}
