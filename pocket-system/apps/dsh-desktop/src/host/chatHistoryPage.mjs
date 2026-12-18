import { lastChatEventTime, MENU_IDLE_GAP_MS } from './menuChatGap.mjs'

export const HISTORY_PAGE_SIZE = 30

/**
 * Current menu session is the one whose latest user/assistant message is newest.
 * Placement order is only the tie-break.
 * @param {string[]} ids
 * @param {Map<string, any[]> | Record<string, any[]>} eventsById
 */
export function latestSessionId(ids, eventsById) {
  const list = Array.isArray(ids) ? ids.map((id) => String(id || '')).filter(Boolean) : []
  if (!list.length) return ''
  let best = list[list.length - 1]
  let bestAt = -1
  for (const id of list) {
    const events =
      eventsById instanceof Map ? eventsById.get(id) || [] : eventsById?.[id] || []
    const at = lastChatEventTime({ session: { events: () => events } })
    const stamp = at == null ? -1 : at
    if (stamp >= bestAt) {
      bestAt = stamp
      best = id
    }
  }
  return best
}

/**
 * @param {any} ev
 * @param {string} sessionId
 */
export function normalizeChatEvent(ev, sessionId) {
  const msg = ev?.message && typeof ev.message === 'object' ? ev.message : ev
  const role = msg?.role || ev?.role
  if (role !== 'user' && role !== 'assistant') return null
  let content = ''
  if (typeof msg?.content === 'string') content = msg.content
  else if (Array.isArray(msg?.content)) {
    content = msg.content.map((part) => String(part?.text || '')).join('')
  } else if (typeof ev?.text === 'string') content = ev.text
  const createdAt = Number(ev?.at || ev?.time || ev?.createdAt || msg?.createdAt || 0)
  if (!Number.isFinite(createdAt) || createdAt <= 0) return null
  const id = String(ev?.id || `${sessionId}:${createdAt}:${role}:${content.slice(0, 12)}`)
  return {
    id,
    role,
    content,
    createdAt,
    sessionId: String(sessionId || ev?.sessionId || ''),
  }
}

/**
 * One page of original user/assistant rows. Compaction records are not messages.
 * @param {any[]} events
 * @param {{ before?: number | null, limit?: number, gapMs?: number }} [opts]
 */
export function pageChatEvents(events, opts = {}) {
  const limit = opts.limit && opts.limit > 0 ? opts.limit : HISTORY_PAGE_SIZE
  const gapMs = opts.gapMs || MENU_IDLE_GAP_MS
  const before = opts.before == null || opts.before === '' ? Infinity : Number(opts.before)
  /** @type {ReturnType<typeof normalizeChatEvent>[]} */
  const rows = []
  for (const ev of events || []) {
    if (ev && ev.role && ev.createdAt && ev.content != null && !ev.message) {
      rows.push(ev)
      continue
    }
    const row = normalizeChatEvent(ev, ev?.sessionId || '')
    if (row) rows.push(row)
  }
  rows.sort((a, b) => a.createdAt - b.createdAt || String(a.id).localeCompare(String(b.id)))
  const eligible = rows.filter((row) => row.createdAt < before)
  const start = Math.max(0, eligible.length - limit)
  const slice = eligible.slice(start)
  const messages = slice.map((row, index) => {
    const prev = index === 0 ? eligible[start - 1] : slice[index - 1]
    const gap = Boolean(prev && row.createdAt - prev.createdAt > gapMs)
    const switched = Boolean(
      prev && prev.sessionId && row.sessionId && prev.sessionId !== row.sessionId,
    )
    return { ...row, segmentStart: gap || switched }
  })
  return {
    messages,
    nextBefore: start > 0 && slice.length ? slice[0].createdAt : null,
  }
}
