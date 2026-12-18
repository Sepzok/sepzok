import { randomBytes } from 'node:crypto'

/** Page tickets live 12 hours. */
export const PAGE_TICKET_TTL_MS = 12 * 60 * 60 * 1000

/** One live ticket per pair, so the table stays bounded by the pair count. */
const TICKET_PATH = /^\/v1\/p\/([0-9a-f]{32})(\/.*)?$/

/**
 * Split `/v1/p/<ticket>/<rest>` into the ticket and the page-relative path.
 *
 * @param {string} urlPath pathname only
 * @returns {{ ticket: string, rest: string } | null}
 */
export function parseTicketPath(urlPath) {
  const m = TICKET_PATH.exec(String(urlPath || ''))
  if (!m) return null
  return { ticket: m[1], rest: m[2] && m[2].length ? m[2] : '/' }
}

/**
 * Page base every generated page link must hang under.
 *
 * @param {string} ticket
 */
export function pageBaseForTicket(ticket) {
  return `/v1/p/${ticket}`
}

/**
 * In-memory tickets for iframe page routes. A ticket is bound to the pair that
 * obtained it; when that pair is gone the ticket stops working. It only opens
 * page paths and is never accepted as a Bearer token.
 *
 * @param {{
 *   isPairLive: (pairId: string) => boolean,
 *   now?: () => number,
 *   ttlMs?: number,
 * }} opts
 */
export function createPageTicketStore(opts) {
  const now = opts.now || Date.now
  const ttlMs = opts.ttlMs || PAGE_TICKET_TTL_MS
  /** @type {Map<string, { pairId: string, expiresAt: number, loopbackPorts: Set<number> }>} */
  const byTicket = new Map()
  /** @type {Map<string, string>} */
  const ticketByPair = new Map()

  /** @param {string} ticket */
  function drop(ticket) {
    const row = byTicket.get(ticket)
    byTicket.delete(ticket)
    if (row && ticketByPair.get(row.pairId) === ticket) {
      ticketByPair.delete(row.pairId)
    }
  }

  return {
    /**
     * Ticket for a pair that already passed Bearer authorization.
     * Reuses the pair's live ticket so one pair cannot grow the table.
     *
     * @param {string} pairId
     * @returns {string}
     */
    issue(pairId) {
      const existing = ticketByPair.get(pairId)
      if (existing) {
        const row = byTicket.get(existing)
        if (row && row.expiresAt > now()) return existing
        drop(existing)
      }
      const ticket = randomBytes(16).toString('hex')
      byTicket.set(ticket, {
        pairId,
        expiresAt: now() + ttlMs,
        loopbackPorts: new Set(),
      })
      ticketByPair.set(pairId, ticket)
      return ticket
    },

    /**
     * @param {string} ticket
     * @returns {{ pairId: string, loopbackPorts: Set<number> } | null}
     */
    resolve(ticket) {
      const row = byTicket.get(ticket)
      if (!row) return null
      if (row.expiresAt <= now() || !opts.isPairLive(row.pairId)) {
        drop(ticket)
        return null
      }
      return { pairId: row.pairId, loopbackPorts: row.loopbackPorts }
    },

    /**
     * Record a loopback port the space menu registered, so the proxy may reach it.
     *
     * @param {string} ticket
     * @param {number} port
     */
    allowLoopbackPort(ticket, port) {
      const row = byTicket.get(ticket)
      if (!row) return
      row.loopbackPorts.add(port)
    },

    get size() {
      return byTicket.size
    },
  }
}
