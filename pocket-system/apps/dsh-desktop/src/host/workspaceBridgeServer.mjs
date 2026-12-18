/**
 * Loopback HTTP API for phone_host → DeepSeek agent-loop turns.
 * Bind 127.0.0.1 only. Cordis Host owns the runner; saas worker must not run loop.
 */

import http from 'node:http'
import { createWorkspaceBridgeStore } from './workspaceBridgeStore.mjs'
import {
  readWorkspaceAsset,
  resolveInsideWorkspace,
  writeWorkspaceFile,
} from './workspacePaths.mjs'
import { HISTORY_PAGE_SIZE, latestSessionId, pageChatEvents } from './chatHistoryPage.mjs'
import { createMenuChatOwner, isMenuBindKey } from './menuChatOwner.mjs'

export const DEFAULT_WORKSPACE_BRIDGE_PORT = 38474

/**
 * @typedef {{
 *   startTurn: (opts: {
 *     turnId: string,
 *     spaceId: string,
 *     cwd: string,
 *     prompt: string,
 *     sessionId?: string,
 *     provider?: string,
 *     model?: string,
 *   }) => Promise<void> | void,
 *   cancelTurn: (turnId: string) => Promise<void> | void,
 *   resolveDeepSeekRoute: (opts: { spaceId: string, cwd: string }) =>
 *     Promise<{ ok: true, sessionId: string, provider: string, model: string, cwd: string } |
 *             { ok: false, error: string }>,
 * }} WorkspaceBridgeRunner
 */

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = []
    req.on('data', (c) => chunks.push(c))
    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8')
      if (!raw) return resolve({})
      try {
        resolve(JSON.parse(raw))
      } catch (err) {
        reject(err)
      }
    })
    req.on('error', reject)
  })
}

function sendJson(res, status, body) {
  const data = JSON.stringify(body)
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
  })
  res.end(data)
}

/**
 * @param {{
 *   port?: number,
 *   store?: ReturnType<typeof createWorkspaceBridgeStore>,
 *   runner: WorkspaceBridgeRunner,
 * }} opts
 */
export function startWorkspaceBridgeServer(opts) {
  const store = opts.store || createWorkspaceBridgeStore()
  const runner = opts.runner
  const owner = opts.owner || createMenuChatOwner()
  const rawPort =
    opts.port !== undefined && opts.port !== null
      ? opts.port
      : process.env.SEPZOK_WORKSPACE_BRIDGE_PORT !== undefined &&
          String(process.env.SEPZOK_WORKSPACE_BRIDGE_PORT).trim() !== ''
        ? process.env.SEPZOK_WORKSPACE_BRIDGE_PORT
        : DEFAULT_WORKSPACE_BRIDGE_PORT
  const preferred = Number(rawPort)
  const listenPort =
    Number.isFinite(preferred) && preferred >= 0
      ? preferred
      : DEFAULT_WORKSPACE_BRIDGE_PORT

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url || '/', 'http://127.0.0.1')
    const path = url.pathname
    try {
      if (req.method === 'POST' && path === '/shutdown') {
        sendJson(res, 200, { ok: true, stopping: true })
        setTimeout(() => server.close(), 30)
        return
      }

      if (req.method === 'GET' && path === '/health') {
        let agentsReady = false
        try {
          const route = await runner.resolveDeepSeekRoute({
            spaceId: '',
            cwd: '',
          })
          agentsReady = route.ok || route.error !== 'agents_unavailable'
        } catch {
          agentsReady = false
        }
        return sendJson(res, 200, {
          ok: true,
          service: 'sepzok-workspace-bridge',
          deepseek: true,
          agentsReady,
        })
      }

      if (req.method === 'POST' && path === '/v1/ensure') {
        const body = /** @type {Record<string, unknown>} */ (await readBody(req))
        const spaceId = String(body.spaceId || '').trim()
        const cwdHint = String(body.cwd || '').trim()
        const bindKey = String(body.bindKey || '').trim()
        if (isMenuBindKey(bindKey)) {
          if (!spaceId) return sendJson(res, 400, { ok: false, error: 'spaceId_required' })
          if (!cwdHint) return sendJson(res, 409, { ok: false, error: 'cwd_required' })
          let sessionId = ''
          try {
            const ids = await owner.listSessionIds(spaceId, bindKey)
            if (ids.length > 1 && typeof runner.readSessionEvents === 'function') {
              const eventsById = new Map()
              for (const id of ids) {
                eventsById.set(id, (await runner.readSessionEvents(id)) || [])
              }
              sessionId = latestSessionId(ids, eventsById)
            } else {
              sessionId = ids.length ? ids[ids.length - 1] : ''
            }
          } catch (err) {
            return sendJson(res, 503, {
              ok: false,
              error: err instanceof Error ? err.message : 'menu_sessions_unavailable',
            })
          }
          const held = store.getSpace(bindKey)
          if (!sessionId && held?.sessionId) sessionId = held.sessionId
          if (!sessionId) {
            if (typeof runner.createMenuSession !== 'function') {
              return sendJson(res, 501, { ok: false, error: 'menu_session_unavailable' })
            }
            const created = await runner.createMenuSession({
              cwd: cwdHint,
              provider: 'deepseek',
              model: 'deepseek-chat',
            })
            if (!created?.ok || !created.sessionId) {
              return sendJson(res, 409, {
                ok: false,
                error: created?.error || 'menu_session_unavailable',
              })
            }
            sessionId = created.sessionId
          }
          store.ensureSpace({
            spaceId: bindKey,
            cwd: cwdHint,
            sessionId,
            provider: 'deepseek',
            model: 'deepseek-chat',
          })
          return sendJson(res, 200, {
            ok: true,
            spaceId,
            cwd: cwdHint,
            sessionId,
            provider: 'deepseek',
            model: 'deepseek-chat',
            bindKey,
          })
        }
        const route = await runner.resolveDeepSeekRoute({
          spaceId,
          cwd: cwdHint,
        })
        if (!route.ok) {
          return sendJson(res, 409, { ok: false, error: route.error })
        }
        store.ensureSpace({
          spaceId,
          cwd: route.cwd,
          sessionId: route.sessionId,
          provider: route.provider,
          model: route.model,
        })
        return sendJson(res, 200, {
          ok: true,
          spaceId,
          cwd: route.cwd,
          sessionId: route.sessionId,
          provider: route.provider,
          model: route.model,
          ...(bindKey ? { bindKey } : {}),
        })
      }

      if (req.method === 'GET' && path === '/v1/history') {
        const spaceId = String(url.searchParams.get('spaceId') || '').trim()
        const bindKey = String(url.searchParams.get('bindKey') || '').trim()
        const beforeRaw = url.searchParams.get('before')
        const before = beforeRaw ? Number(beforeRaw) : null
        if (!spaceId) return sendJson(res, 400, { ok: false, error: 'spaceId_required' })
        if (!isMenuBindKey(bindKey)) {
          return sendJson(res, 400, { ok: false, error: 'menu_bind_required' })
        }
        if (typeof runner.readSessionEvents !== 'function') {
          return sendJson(res, 501, { ok: false, error: 'history_unavailable' })
        }
        let ids = []
        try {
          ids = await owner.listSessionIds(spaceId, bindKey)
        } catch (err) {
          return sendJson(res, 503, {
            ok: false,
            error: err instanceof Error ? err.message : 'menu_sessions_unavailable',
          })
        }
        const held = store.getSpace(bindKey)
        if (!ids.length && held?.sessionId) ids = [held.sessionId]
        /** @type {Map<string, any[]>} */
        const eventsById = new Map()
        try {
          for (const id of ids) {
            eventsById.set(id, (await runner.readSessionEvents(id)) || [])
          }
        } catch (err) {
          return sendJson(res, 503, {
            ok: false,
            error: err instanceof Error ? err.message : 'history_unavailable',
          })
        }
        /** @type {any[]} */
        const events = []
        for (const id of ids) {
          for (const ev of eventsById.get(id) || []) events.push({ ...ev, sessionId: id })
        }
        const page = pageChatEvents(events, { before, limit: HISTORY_PAGE_SIZE })
        return sendJson(res, 200, {
          ok: true,
          spaceId,
          bindKey,
          sessionId: latestSessionId(ids, eventsById),
          messages: page.messages,
          nextBefore: page.nextBefore,
        })
      }

      if (req.method === 'POST' && path === '/v1/turns') {
        const body = /** @type {Record<string, unknown>} */ (await readBody(req))
        const spaceId = String(body.spaceId || '').trim()
        const bindKey = String(body.bindKey || '').trim()
        const prompt = String(body.prompt || body.text || '').trim()
        if (!spaceId) return sendJson(res, 400, { error: 'spaceId_required' })
        if (!prompt) return sendJson(res, 400, { error: 'prompt_required' })
        const storeKey = isMenuBindKey(bindKey) ? bindKey : spaceId
        let space = store.getSpace(storeKey)
        if (!space && !isMenuBindKey(bindKey)) {
          const route = await runner.resolveDeepSeekRoute({
            spaceId,
            cwd: String(body.cwd || '').trim(),
          })
          if (!route.ok) {
            return sendJson(res, 409, { ok: false, error: route.error })
          }
          space = store.ensureSpace({
            spaceId,
            cwd: route.cwd,
            sessionId: route.sessionId,
            provider: route.provider,
            model: route.model,
          })
        }
        if (!space && isMenuBindKey(bindKey)) {
          return sendJson(res, 409, { ok: false, error: 'session_missing' })
        }
        if (!space?.cwd) {
          return sendJson(res, 409, { ok: false, error: 'cwd_required' })
        }
        if (!/^deepseek/i.test(String(space.provider || '').trim())) {
          return sendJson(res, 409, {
            ok: false,
            error: 'model_not_deepseek',
            provider: space.provider,
          })
        }
        const turn = store.createTurn({
          sessionId: space.sessionId,
          cwd: space.cwd,
          prompt,
        })
        store.patchTurn(turn.id, { status: 'running' })
        // Fire and forget — phone polls /v1/turns/:id
        Promise.resolve(
          runner.startTurn({
            turnId: turn.id,
            spaceId,
            bindKey,
            cwd: space.cwd,
            prompt,
            sessionId: space.sessionId,
            provider: space.provider,
            model: space.model,
            onAccepted: isMenuBindKey(bindKey)
              ? async (sessionId) => {
                  await owner.register(spaceId, bindKey, sessionId || space.sessionId)
                }
              : undefined,
          }),
        ).catch((err) => {
          store.patchTurn(turn.id, {
            status: 'error',
            error: err instanceof Error ? err.message : String(err),
          })
        })
        return sendJson(res, 200, {
          ok: true,
          turnId: turn.id,
          sessionId: space.sessionId,
          turn,
        })
      }

      const turnMatch = /^\/v1\/turns\/([^/]+)$/.exec(path)
      if (req.method === 'GET' && turnMatch) {
        const snap = store.snapshot(turnMatch[1])
        if (!snap.turn) return sendJson(res, 404, { error: 'turn_not_found' })
        return sendJson(res, 200, { ok: true, ...snap })
      }

      const cancelMatch = /^\/v1\/turns\/([^/]+)\/cancel$/.exec(path)
      if (req.method === 'POST' && cancelMatch) {
        const id = cancelMatch[1]
        store.patchTurn(id, { status: 'cancelled' })
        await runner.cancelTurn(id)
        return sendJson(res, 200, { ok: true, turnId: id })
      }

      if (req.method === 'GET' && path === '/v1/pending') {
        const turnId = url.searchParams.get('turnId') || ''
        return sendJson(res, 200, {
          ok: true,
          pendings: store.listPendings(turnId),
        })
      }

      if (req.method === 'POST' && path === '/v1/resolve') {
        const body = /** @type {Record<string, unknown>} */ (await readBody(req))
        const requestId = String(body.requestId || '').trim()
        const outcome = String(body.outcome || body.decision || 'rejected').trim()
        const mapped =
          outcome === 'accept' || outcome === 'allowed' || outcome === 'allowed-once'
            ? 'allowed-once'
            : outcome === 'reject' || outcome === 'denied'
              ? 'rejected'
              : outcome
        const pending = store.getPending(requestId)
        if (pending?.kind === 'material' && mapped === 'allowed-once') {
          return sendJson(res, 409, { error: 'material_file_required' })
        }
        const result = store.resolveApproval(requestId, mapped)
        return sendJson(res, result.ok ? 200 : 404, result)
      }

      if (req.method === 'GET' && path === '/v1/files') {
        const turnId = url.searchParams.get('turnId') || ''
        const snap = store.snapshot(turnId)
        return sendJson(res, 200, { ok: true, files: snap.files || [] })
      }

      if (req.method === 'GET' && path === '/v1/asset') {
        const spaceId = url.searchParams.get('spaceId') || ''
        const pathname = url.searchParams.get('pathname') || ''
        const space = store.getSpace(spaceId)
        if (!space?.cwd) {
          return sendJson(res, 409, { error: 'space_path_empty' })
        }
        try {
          resolveInsideWorkspace(space.cwd, pathname)
          if (!store.fileIsNoted(space.cwd, pathname)) {
            return sendJson(res, 404, { error: 'file_not_noted' })
          }
          const asset = await readWorkspaceAsset(space.cwd, pathname)
          return sendJson(res, 200, { ok: true, ...asset })
        } catch (err) {
          const status = Number(err && err.status) || 400
          return sendJson(res, status, {
            error: err instanceof Error ? err.message : String(err),
          })
        }
      }

      if (req.method === 'POST' && path === '/v1/material') {
        const body = /** @type {Record<string, unknown>} */ (await readBody(req))
        const spaceId = String(body.spaceId || '').trim()
        const requestId = String(body.requestId || '').trim()
        const b64 = String(body.base64 || '').trim()
        if (!requestId) {
          return sendJson(res, 400, { error: 'pending_required' })
        }
        const pending = store.getPending(requestId)
        if (!pending) {
          return sendJson(res, 404, { error: 'pending_not_found' })
        }
        if (pending.kind !== 'material' || !pending.pathname) {
          return sendJson(res, 409, { error: 'not_material' })
        }
        const pathname = pending.pathname
        const turnId = pending.turnId
        const space = store.getSpace(spaceId)
        const turn = turnId ? store.getTurn(turnId) : null
        const cwd = turn?.cwd || space?.cwd || ''
        if (!cwd) {
          return sendJson(res, 409, { error: 'space_path_empty' })
        }
        if (!b64) {
          return sendJson(res, 400, { error: 'body_required' })
        }
        try {
          const bytes = Buffer.from(b64, 'base64')
          await writeWorkspaceFile(cwd, pathname, bytes)
          if (turnId) store.noteTurnFile(turnId, pathname)
          const resolved = store.resolveApproval(requestId, 'allowed-once')
          return sendJson(res, 200, {
            ok: true,
            pathname,
            bytes: bytes.length,
            homeEnv: spaceId,
            shape: 'file',
            ...resolved,
          })
        } catch (err) {
          const status = Number(err && err.status) || 400
          return sendJson(res, status, {
            error: err instanceof Error ? err.message : String(err),
          })
        }
      }

      if (req.method === 'GET' && path === '/v1/state') {
        const spaceId = url.searchParams.get('spaceId') || ''
        const turnId = url.searchParams.get('turnId') || ''
        const space = spaceId ? store.getSpace(spaceId) : null
        const snap = turnId ? store.snapshot(turnId) : { turn: null, pendings: store.listPendings() }
        return sendJson(res, 200, {
          ok: true,
          ready: true,
          space,
          ...snap,
        })
      }

      sendJson(res, 404, { error: 'not_found' })
    } catch (err) {
      sendJson(res, 500, {
        error: err instanceof Error ? err.message : String(err),
      })
    }
  })

  return new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(listenPort, '127.0.0.1', () => {
      const addr = server.address()
      const port =
        addr && typeof addr === 'object' ? addr.port : listenPort
      resolve({
        port,
        baseUrl: `http://127.0.0.1:${port}`,
        store,
        close: () =>
          new Promise((resClose, rejClose) => {
            server.close((err) => (err ? rejClose(err) : resClose()))
          }),
      })
    })
  })
}

export { createWorkspaceBridgeStore }
