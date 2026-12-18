/**
 * Phone space-menus helpers.
 * 「视图」and 临时会话 rows come from session-data GET /v1/menus (single source).
 * This module only attaches placements and parses open_* actionIds.
 */

export const TEMP_SESSIONS_MENU_ID = 'sv.menu_temp_sessions'
export const OPEN_VIEW_ACTION_PREFIX = 'sv.open_view:'
export const OPEN_CHAT_ACTION_PREFIX = 'sv.open_chat:'

/**
 * @param {string} viewId
 */
export function makeOpenViewActionId(viewId) {
  const id = String(viewId || '').trim()
  return id ? `${OPEN_VIEW_ACTION_PREFIX}${id}` : ''
}

/**
 * @param {string} actionId
 * @returns {string | null}
 */
export function parseOpenViewActionId(actionId) {
  const raw = String(actionId || '').trim()
  if (!raw.startsWith(OPEN_VIEW_ACTION_PREFIX)) return null
  const viewId = raw.slice(OPEN_VIEW_ACTION_PREFIX.length).trim()
  return viewId || null
}

/**
 * @param {string} sessionRef
 */
export function makeOpenChatActionId(sessionRef) {
  const id = String(sessionRef || '').trim()
  return id ? `${OPEN_CHAT_ACTION_PREFIX}${id}` : ''
}

/**
 * @param {string} actionId
 * @returns {string | null}
 */
export function parseOpenChatActionId(actionId) {
  const raw = String(actionId || '').trim()
  if (!raw.startsWith(OPEN_CHAT_ACTION_PREFIX)) return null
  const ref = raw.slice(OPEN_CHAT_ACTION_PREFIX.length).trim()
  return ref || null
}

/**
 * Chat (and app) placements → menu leaves under their menuId.
 * @param {Array<Record<string, unknown>>} menus
 * @param {unknown} placements
 */
export function appendPlacementMenus(menus, placements) {
  const rows = Array.isArray(menus) ? menus.slice() : []
  const list = Array.isArray(placements) ? placements : []
  /** @type {Set<string>} */
  const seen = new Set(
    rows.map((m) => String(m?.id || '').trim()).filter(Boolean),
  )
  let seq = 100
  for (const raw of list) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) continue
    const p = /** @type {Record<string, unknown>} */ (raw)
    const kind = String(p.kind || '').trim()
    const ref = String(p.ref || p.sessionId || p.id || '').trim()
    const menuId = String(p.menuId || p.menu_id || '').trim()
    if (!ref || !menuId) continue
    if (kind && kind !== 'chat' && kind !== 'app') continue
    const id =
      kind === 'app'
        ? `sv.place:app:${ref}`
        : `sv.place:chat:${ref}`
    if (seen.has(id)) continue
    seen.add(id)
    const title = String(p.title || p.name || ref).trim() || ref
    rows.push({
      id,
      title,
      parent: menuId,
      actionId:
        kind === 'app'
          ? String(p.actionId || p.action_id || '').trim() || null
          : makeOpenChatActionId(ref),
      sequence: Number(p.sequence) || seq,
    })
    seq += 1
  }
  return rows
}
