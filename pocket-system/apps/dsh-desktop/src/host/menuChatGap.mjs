/** Idle gap before a menu send compacts the model view. Not a session-view constant. */
export const MENU_IDLE_GAP_MS = 30 * 60 * 1000

/**
 * @param {unknown} agent
 * @returns {number | null}
 */
export function lastChatEventTime(agent) {
  const session = agent && typeof agent === 'object' ? agent.session : null
  const raw =
    session && typeof session.events === 'function' ? session.events() : []
  const events = Array.isArray(raw) ? raw : []
  let last = 0
  for (const ev of events) {
    const msg = ev?.message || ev
    const role = msg?.role || ev?.role
    if (role !== 'user' && role !== 'assistant') continue
    const at = Number(ev?.at || ev?.time || ev?.createdAt || msg?.createdAt || 0)
    if (Number.isFinite(at) && at > last) last = at
  }
  return last > 0 ? last : null
}

/**
 * @param {number | null} lastAt
 * @param {number} now
 * @param {number} [gapMs]
 */
export function menuGapExceeded(lastAt, now, gapMs = MENU_IDLE_GAP_MS) {
  if (lastAt == null || !Number.isFinite(lastAt)) return false
  return now - lastAt > gapMs
}

/**
 * Compact only when the menu gap has passed and the agent is idle.
 * Original events stay in the session log; compaction is an extra record.
 * @param {any} agent
 * @param {{ now: number, compactNow?: (agent: any) => Promise<unknown> | unknown, gapMs?: number }} opts
 * @returns {Promise<boolean>}
 */
export async function compactMenuGapIfDue(agent, opts) {
  const status = String(agent?.status || 'idle')
  const idle = status === '' || status === 'idle'
  if (!idle) return false
  if (!menuGapExceeded(lastChatEventTime(agent), opts.now, opts.gapMs)) return false
  if (typeof opts.compactNow !== 'function') {
    throw new Error('menu_compact_unavailable')
  }
  await opts.compactNow(agent)
  return true
}
