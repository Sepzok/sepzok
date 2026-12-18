/**
 * In-memory turn + pending approval store for the Host workspace bridge.
 * Shared by HTTP server and Cordis DeepSeek runner.
 */

import { randomUUID } from 'node:crypto'
import path from 'node:path'

/**
 * @typedef {{
 *   id: string,
 *   sessionId: string,
 *   cwd: string,
 *   prompt: string,
 *   status: 'queued' | 'running' | 'pending' | 'done' | 'error' | 'cancelled',
 *   text: string,
 *   error: string,
 *   files: string[],
 *   createdAt: number,
 *   updatedAt: number,
 * }} TurnRecord
 */

/**
 * @typedef {{
 *   requestId: string,
 *   turnId: string,
 *   sessionId: string,
 *   tool: string,
 *   reason: string,
 *   kind: 'approval' | 'material',
 *   purpose: string,
 *   pathname: string,
 *   createdAt: number,
 *   resolve: (outcome: string) => void,
 * }} PendingApproval
 */

export function createWorkspaceBridgeStore() {
  /** @type {Map<string, TurnRecord>} */
  const turns = new Map()
  /** @type {Map<string, PendingApproval>} */
  const pendings = new Map()
  /** @type {Map<string, { cwd: string, sessionId: string, provider: string, model: string }>} */
  const spaces = new Map()

  return {
    /**
     * @param {{ spaceId: string, cwd: string, sessionId: string, provider: string, model: string }} row
     */
    ensureSpace(row) {
      const spaceId = String(row.spaceId || '').trim()
      const cwd = String(row.cwd || '').trim()
      if (!spaceId) throw new Error('spaceId_required')
      if (!cwd) throw new Error('cwd_required')
      const provider = String(row.provider || '').trim()
      const model = String(row.model || '').trim()
      spaces.set(spaceId, {
        cwd,
        sessionId: String(row.sessionId || '').trim(),
        provider,
        model,
      })
      return spaces.get(spaceId)
    },

    /** @param {string} spaceId */
    getSpace(spaceId) {
      return spaces.get(String(spaceId || '').trim()) || null
    },

    /**
     * @param {{ sessionId: string, cwd: string, prompt: string }} opts
     * @returns {TurnRecord}
     */
    createTurn(opts) {
      const id = randomUUID()
      const now = Date.now()
      /** @type {TurnRecord} */
      const turn = {
        id,
        sessionId: String(opts.sessionId || '').trim(),
        cwd: String(opts.cwd || '').trim(),
        prompt: String(opts.prompt || ''),
        status: 'queued',
        text: '',
        error: '',
        files: [],
        createdAt: now,
        updatedAt: now,
      }
      turns.set(id, turn)
      return turn
    },

    /** @param {string} id */
    getTurn(id) {
      return turns.get(String(id || '').trim()) || null
    },

    /**
     * @param {string} id
     * @param {Partial<TurnRecord>} patch
     */
    patchTurn(id, patch) {
      const turn = turns.get(String(id || '').trim())
      if (!turn) return null
      Object.assign(turn, patch, { updatedAt: Date.now() })
      return turn
    },

    /**
     * Public snapshot for phone poll (no resolve fn).
     * @param {string} [turnId]
     */
    listPendings(turnId) {
      const tid = String(turnId || '').trim()
      /** @type {Array<Record<string, unknown>>} */
      const out = []
      for (const p of pendings.values()) {
        if (tid && p.turnId !== tid) continue
        out.push({
          requestId: p.requestId,
          turnId: p.turnId,
          sessionId: p.sessionId,
          tool: p.tool,
          reason: p.reason,
          kind: p.kind || 'approval',
          purpose: p.purpose || '',
          pathname: p.pathname || '',
          createdAt: p.createdAt,
        })
      }
      return out
    },

    /**
     * @param {{ turnId: string, sessionId: string, tool: string, reason: string, kind?: string, purpose?: string }} opts
     * @returns {Promise<string>}
     */
    waitApproval(opts) {
      const requestId = randomUUID()
      const kind = opts.kind === 'material' ? 'material' : 'approval'
      const purpose = String(opts.purpose || opts.reason || '').trim()
      const audio = /录音|麦克风|mic|record/i.test(purpose)
      const pathname =
        kind === 'material'
          ? `material/${requestId}.${audio ? 'wav' : 'jpg'}`
          : ''
      return new Promise((resolve) => {
        pendings.set(requestId, {
          requestId,
          turnId: String(opts.turnId || '').trim(),
          sessionId: String(opts.sessionId || '').trim(),
          tool: String(opts.tool || '').trim(),
          reason: String(opts.reason || '').trim(),
          kind,
          purpose,
          pathname,
          createdAt: Date.now(),
          resolve,
        })
        const turn = turns.get(String(opts.turnId || '').trim())
        if (turn && turn.status === 'running') {
          turn.status = 'pending'
          turn.updatedAt = Date.now()
        }
      })
    },

    /** @param {string} requestId */
    getPending(requestId) {
      const id = String(requestId || '').trim()
      const p = pendings.get(id)
      if (!p) return null
      return {
        requestId: p.requestId,
        turnId: p.turnId,
        kind: p.kind || 'approval',
        purpose: p.purpose || '',
        pathname: p.pathname || '',
      }
    },

    /**
     * @param {string} cwd
     * @param {string} rel
     */
    fileIsNoted(cwd, rel) {
      const root = path.resolve(String(cwd || ''))
      const name = String(rel || '').replace(/\\/g, '/').replace(/^\.\//, '')
      if (!root || !name) return false
      for (const turn of turns.values()) {
        if (path.resolve(String(turn.cwd || '')) !== root) continue
        if (Array.isArray(turn.files) && turn.files.includes(name)) return true
      }
      return false
    },

    /**
     * @param {string} requestId
     * @param {string} outcome
     */
    resolveApproval(requestId, outcome) {
      const id = String(requestId || '').trim()
      const p = pendings.get(id)
      if (!p) return { ok: false, error: 'pending_not_found' }
      pendings.delete(id)
      const o = String(outcome || '').trim() || 'rejected'
      p.resolve(o)
      const turn = turns.get(p.turnId)
      if (turn && turn.status === 'pending') {
        turn.status = 'running'
        turn.updatedAt = Date.now()
      }
      return { ok: true, requestId: id, outcome: o }
    },

    /**
     * @param {string} turnId
     * @param {string} rel
     */
    noteTurnFile(turnId, rel) {
      const turn = turns.get(String(turnId || '').trim())
      const name = String(rel || '').replace(/\\/g, '/').trim()
      if (!turn || !name) return null
      if (!Array.isArray(turn.files)) turn.files = []
      if (!turn.files.includes(name)) turn.files.push(name)
      turn.updatedAt = Date.now()
      return turn.files.slice()
    },

    /** Snapshot for poll / state. */
    snapshot(turnId) {
      const turn = this.getTurn(turnId)
      return {
        turn: turn
          ? {
              id: turn.id,
              sessionId: turn.sessionId,
              cwd: turn.cwd,
              prompt: turn.prompt,
              status: turn.status,
              text: turn.text,
              error: turn.error,
              files: Array.isArray(turn.files) ? turn.files.slice() : [],
              updatedAt: turn.updatedAt,
            }
          : null,
        files: turn && Array.isArray(turn.files) ? turn.files.slice() : [],
        pendings: this.listPendings(turnId),
      }
    },
  }
}
