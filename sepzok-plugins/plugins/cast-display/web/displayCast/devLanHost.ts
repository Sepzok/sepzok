/**
 * DEV Vite LAN session for 投到大屏. Same HTTP contract as Android DisplayLanCore.
 * The Vite plugin binds DISPLAY_LAN_PORT; this file only holds room state + dispatch.
 */
import { DISPLAY_CODE_RE } from './codes.ts'
import { DISPLAY_LAN_PORT, displayLanHref } from './lanCode.ts'

export { DISPLAY_LAN_PORT }
import {
  applyAckXfer,
  applyApprove,
  applyBeginPackage,
  applyBeginXfer,
  applyCommitPackage,
  applyCommitXfer,
  applyCreateRequest,
  applyDeny,
  applyHeartbeat,
  applyPutChunk,
  applyPutPackage,
  applyPutXferChunk,
  applyRelease,
  createBlankRoom,
  DisplayHttpError,
  expireStale,
  PACKAGE_CHUNK_CHARS,
  publicRequest,
  publicState,
  readXferFile,
  roomPhase,
  type DisplayRoom,
} from './room.ts'
import type { XferDirection, XferFileMeta, XferKind } from './xfer.ts'
import type { DisplayLanStartResult, DisplayLanStatus } from './lan.ts'
import {
  claimDisplayDesk,
  createDisplayDesk,
  DISPLAY_DESK_FAIL_LIMIT,
  displayOwnerToken,
  randomDeskCode,
  type DisplayDesk,
} from './displayDesk.ts'

export type DevLanPages = {
  landingHtml?: string
  guestHtml?: string
  claimHtml?: string
}

export type DevLanHostOpts = {
  detectIp: () => string | null
}

export type DevLanHttpReq = {
  method: string
  path: string
  query: Record<string, string>
  headers: Record<string, string>
  body: string
}

export type DevLanDispatchResult = {
  status: number
  contentType: string
  body: Uint8Array
  headers?: Record<string, string>
}

const FALLBACK_LANDING = '<!doctype html><html><body><p>投到大屏</p></body></html>'
const FALLBACK_GUEST =
  '<!doctype html><html><body><h1>投到大屏</h1><p>__CLAIM_URL__</p><p>__CODE__</p></body></html>'
const FALLBACK_CLAIM =
  '<!doctype html><html><body><p>__CODE__</p><p>用随造打开</p></body></html>'
const BODY_CAP = 32 * 1024 * 1024 + 64 * 1024

function decode(value: string): string {
  try {
    return decodeURIComponent(value.replace(/\+/g, ' '))
  } catch {
    return value
  }
}

function parseUrl(raw: string): { path: string; query: Record<string, string> } {
  const qIndex = raw.indexOf('?')
  const path = qIndex >= 0 ? raw.slice(0, qIndex) : raw
  const query: Record<string, string> = {}
  if (qIndex >= 0) {
    for (const pair of raw.slice(qIndex + 1).split('&')) {
      const eq = pair.indexOf('=')
      if (eq < 0) continue
      query[decode(pair.slice(0, eq))] = decode(pair.slice(eq + 1))
    }
  }
  return { path, query }
}

function jsonBody(raw: string): Record<string, unknown> {
  if (!raw.trim()) return {}
  try {
    const parsed = JSON.parse(raw) as unknown
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>
    }
  } catch {
    /* ignore */
  }
  return {}
}

function asXferFiles(raw: unknown): XferFileMeta[] {
  if (!Array.isArray(raw)) return []
  const out: XferFileMeta[] = []
  for (const row of raw) {
    if (!row || typeof row !== 'object' || Array.isArray(row)) continue
    const rec = row as Record<string, unknown>
    out.push({
      path: String(rec.path || ''),
      bytes: Number(rec.bytes) || 0,
      encoding: rec.encoding === 'base64' ? 'base64' : 'utf8',
    })
  }
  return out
}

function utf8(text: string): Uint8Array {
  return new TextEncoder().encode(text)
}

function htmlBytes(text: string): DevLanDispatchResult {
  return {
    status: 200,
    contentType: 'text/html; charset=utf-8',
    body: utf8(text),
  }
}

function jsonBytes(
  status: number,
  obj: Record<string, unknown>,
  headers?: Record<string, string>,
): DevLanDispatchResult {
  return {
    status,
    contentType: 'application/json; charset=utf-8',
    body: utf8(JSON.stringify(obj)),
    headers,
  }
}

function qrPlaceholder(nonce: string): DevLanDispatchResult {
  const safe = String(nonce || '').replace(/[^a-z0-9]/gi, '')
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 80"><rect width="240" height="80" fill="#fff"/><text x="120" y="46" text-anchor="middle" font-size="22" font-family="monospace">${safe}</text></svg>`
  return {
    status: 200,
    contentType: 'image/svg+xml; charset=utf-8',
    body: utf8(svg),
  }
}

export function parseDevLanUrl(raw: string): { path: string; query: Record<string, string> } {
  return parseUrl(raw)
}

export const DEV_LAN_BODY_CAP = BODY_CAP

export function createDevLanHost(opts: DevLanHostOpts) {
  const detectIp = opts.detectIp

  let listening = false
  let room: DisplayRoom | null = null
  let desk: DisplayDesk | null = null
  let lanIp: string | null = null
  let port = 0
  let landingHtml = FALLBACK_LANDING
  let guestHtml = FALLBACK_GUEST
  let claimHtml = FALLBACK_CLAIM

  function available(): boolean {
    return detectIp() != null
  }

  function status(): DisplayLanStatus {
    const current = room ? expireStale(room) : null
    if (current) room = current
    return {
      available: available(),
      listening,
      lanUrl: lanIp ? displayLanHref(lanIp) : undefined,
      loopbackUrl: port > 0 ? `http://127.0.0.1:${port}` : undefined,
      port: port || undefined,
      roomCode: current && desk?.session ? current.code : null,
      deskCode:
        desk && !desk.session && desk.failures < DISPLAY_DESK_FAIL_LIMIT ? desk.code : null,
      claimNonce: current?.claimNonce ?? null,
      phase: current ? roomPhase(current) : 'idle',
    }
  }

  function loadRoom(codeRaw: string): DisplayRoom {
    const code = String(codeRaw || '').toLowerCase()
    if (!DISPLAY_CODE_RE.test(code)) {
      throw new DisplayHttpError(404, '没有这个大屏', 'not_found')
    }
    const current = room
    if (!current) throw new DisplayHttpError(404, '没有这个大屏', 'not_found')
    const fresh = expireStale(current)
    room = fresh
    if (fresh.code !== code && fresh.claimNonce !== code) {
      throw new DisplayHttpError(404, '没有这个大屏', 'not_found')
    }
    return fresh
  }

  function fillGuest(current: DisplayRoom): string {
    const ip = lanIp || '127.0.0.1'
    const p = port || DISPLAY_LAN_PORT
    return guestHtml
      .replaceAll('__CODE__', current.code)
      .replaceAll('__CLAIM_URL__', `http://${ip}:${p}/display`)
  }

  function claimDesk(req: DevLanHttpReq): DevLanDispatchResult {
    const current = room
    const currentDesk = desk
    if (!current || !currentDesk) {
      return jsonBytes(404, { ok: false, error: 'not_found', message: '没有这个大屏' })
    }
    const body = jsonBody(req.body)
    const result = claimDisplayDesk(currentDesk, String(body.deskCode || ''), current.code)
    if (result.ok) {
      return jsonBytes(200, { ok: true, code: result.roomCode }, { 'Set-Cookie': result.setCookie })
    }
    return jsonBytes(result.status, {
      ok: false,
      error: result.error,
      message: result.message,
    })
  }

  function actorOf(req: DevLanHttpReq, current: DisplayRoom): { claimToken: string; ownerToken: string } {
    return {
      ownerToken: displayOwnerToken({
        ownerHeader: req.headers['x-sepzok-display-owner'] || '',
        cookieHeader: req.headers.cookie || '',
        deskSession: desk?.session ?? null,
        roomOwnerToken: current.ownerToken,
      }),
      claimToken: (req.headers['x-sepzok-display-claim'] || '').trim(),
    }
  }

  function roomRoute(req: DevLanHttpReq): DevLanDispatchResult {
    const rest = req.path.replace(/^\/v1\/display\/r\//, '')
    const slash = rest.indexOf('/')
    const code = slash < 0 ? rest : rest.slice(0, slash)
    const tail = slash < 0 ? '' : rest.slice(slash)
    const current = loadRoom(code)
    const actor = actorOf(req, current)
    const body = jsonBody(req.body)

    if (req.method === 'GET' && tail === '') return htmlBytes(fillGuest(current))
    if (req.method === 'GET' && tail === '/state') {
      return jsonBytes(
        200,
        publicState(current, { includeOwner: actor.ownerToken === current.ownerToken }),
      )
    }
    if (req.method === 'GET' && tail === '/qr.svg') {
      if (actor.ownerToken !== current.ownerToken) {
        throw new DisplayHttpError(403, '只有这台大屏能看二维码', 'forbidden')
      }
      if (roomPhase(current) === 'occupied') {
        throw new DisplayHttpError(404, '投屏进行中', 'occupied')
      }
      return qrPlaceholder(current.claimNonce)
    }
    if (req.method === 'POST' && tail === '/request') {
      const out = applyCreateRequest(current)
      room = out.room
      return jsonBytes(200, {
        ok: true,
        requestId: out.request.requestId,
        matchCode: out.request.matchCode,
      })
    }
    if (req.method === 'POST' && tail === '/approve') {
      const out = applyApprove(current, actor.ownerToken, String(body.requestId || ''))
      room = out.room
      return jsonBytes(200, { ok: true, status: 'occupied' })
    }
    if (req.method === 'POST' && tail === '/deny') {
      room = applyDeny(current, actor.ownerToken, String(body.requestId || ''))
      return jsonBytes(200, { ok: true })
    }
    if (req.method === 'PUT' && tail === '/package') {
      const text =
        typeof body.packageText === 'string' ? body.packageText : JSON.stringify(body)
      room = applyPutPackage(current, actor.claimToken, text, String(body.appName || ''))
      return jsonBytes(200, { ok: true, appName: room.appName })
    }
    if (req.method === 'POST' && tail === '/package/begin') {
      const out = applyBeginPackage(current, actor.claimToken, Number(body.bytes) || 0)
      room = out.room
      return jsonBytes(200, {
        ok: true,
        uploadId: out.uploadId,
        chunkSize: out.chunkSize || PACKAGE_CHUNK_CHARS,
      })
    }
    if (req.method === 'POST' && tail === '/package/chunk') {
      room = applyPutChunk(current, actor.claimToken, {
        uploadId: String(body.uploadId || ''),
        index: Number(body.index),
        total: Number(body.total),
        data: String(body.data || ''),
      })
      return jsonBytes(200, { ok: true })
    }
    if (req.method === 'POST' && tail === '/package/commit') {
      room = applyCommitPackage(
        current,
        actor.claimToken,
        String(body.uploadId || ''),
        String(body.appName || ''),
      )
      return jsonBytes(200, { ok: true, appName: room.appName })
    }
    if (req.method === 'GET' && tail === '/package') {
      const ticket = req.query.ticket || ''
      const ok =
        (ticket && ticket === current.packageTicket) ||
        actor.ownerToken === current.ownerToken
      if (!ok) throw new DisplayHttpError(403, '不能拉取这个应用', 'forbidden')
      if (!current.packageText) throw new DisplayHttpError(404, '还没有应用包', 'not_found')
      return jsonBytes(200, {
        ok: true,
        packageText: current.packageText,
        appName: current.appName,
      })
    }
    if (req.method === 'POST' && tail === '/heartbeat') {
      room = applyHeartbeat(current, actor.claimToken)
      return jsonBytes(200, { ok: true })
    }
    if (req.method === 'POST' && tail === '/release') {
      room = applyRelease(current, actor.claimToken)
      return jsonBytes(200, {
        ok: true,
        code: room.code,
        claimNonce: room.claimNonce,
      })
    }
    if (req.method === 'POST' && tail === '/xfer/begin') {
      const out = applyBeginXfer(current, actor, {
        kind: String(body.kind || '') as XferKind,
        direction: String(body.direction || '') as XferDirection,
        name: String(body.name || ''),
        appId: body.appId != null ? String(body.appId) : '',
        files: asXferFiles(body.files),
      })
      room = out.room
      return jsonBytes(200, { ok: true, uploadId: out.uploadId })
    }
    if (req.method === 'POST' && tail === '/xfer/chunk') {
      room = applyPutXferChunk(current, actor, {
        uploadId: String(body.uploadId || ''),
        path: String(body.path || ''),
        index: Number(body.index),
        total: Number(body.total),
        data: String(body.data || ''),
      })
      return jsonBytes(200, { ok: true })
    }
    if (req.method === 'POST' && tail === '/xfer/commit') {
      room = applyCommitXfer(current, actor, String(body.uploadId || ''))
      return jsonBytes(200, { ok: true })
    }
    if (req.method === 'GET' && tail === '/xfer/file') {
      const uploadId = req.query.uploadId || ''
      const path = req.query.path || ''
      const ticket = req.query.ticket || ''
      const xfer = current.xfer
      const ok =
        (ticket && xfer != null && ticket === xfer.ticket) ||
        actor.ownerToken === current.ownerToken ||
        actor.claimToken === current.occupierClaimToken
      if (!ok) throw new DisplayHttpError(403, '不能拉取这份文件', 'forbidden')
      return jsonBytes(200, {
        ok: true,
        data: readXferFile(current, uploadId, path),
      })
    }
    if (req.method === 'POST' && tail === '/xfer/ack') {
      room = applyAckXfer(current, actor, String(body.uploadId || ''))
      return jsonBytes(200, { ok: true })
    }
    return jsonBytes(404, { ok: false, error: 'not_found', message: '没有这个大屏' })
  }

  function requestRoute(req: DevLanHttpReq): DevLanDispatchResult {
    if (req.method !== 'GET') {
      return jsonBytes(405, { ok: false, error: 'bad_request', message: '方法不对' })
    }
    const id = req.path.replace(/^\/v1\/display\/request\//, '')
    const current = room ? expireStale(room) : null
    if (current) room = current
    const found = current?.requests.find((row) => row.requestId === id)
    if (!found) throw new DisplayHttpError(404, '没有这条申请', 'not_found')
    return jsonBytes(200, publicRequest(found))
  }

  function claimRoute(req: DevLanHttpReq): DevLanDispatchResult {
    const code = req.path.replace(/^\/v1\/display\/claim\//, '')
    const current = loadRoom(code)
    const occupied = roomPhase(current) === 'occupied'
    const html = claimHtml
      .replaceAll('__CODE__', current.code)
      .replace('用随造打开', occupied ? '已经有人在用' : '用随造打开')
    return htmlBytes(html)
  }

  function dispatch(req: DevLanHttpReq): DevLanDispatchResult {
    if (req.method === 'OPTIONS') {
      return { status: 204, contentType: 'text/plain; charset=utf-8', body: new Uint8Array(0) }
    }
    try {
      if (req.method === 'GET' && req.path === '/ready') {
        return jsonBytes(200, { ok: true, listening })
      }
      if (
        req.method === 'GET' &&
        (req.path === '/' || req.path === '/display' || req.path === '/v1/display')
      ) {
        return htmlBytes(landingHtml)
      }
      if (req.method === 'POST' && req.path === '/v1/display/rooms') {
        return jsonBytes(403, { ok: false, error: 'forbidden', message: '建房只在手机上开始' })
      }
      if (req.method === 'POST' && req.path === '/v1/display/desk') {
        return claimDesk(req)
      }
      if (req.path.startsWith('/v1/display/r/')) return roomRoute(req)
      if (req.path.startsWith('/v1/display/request/')) return requestRoute(req)
      if (req.path.startsWith('/v1/display/claim/')) return claimRoute(req)
      return jsonBytes(404, { ok: false, error: 'not_found', message: '没有这个大屏' })
    } catch (err) {
      if (err instanceof DisplayHttpError) {
        return jsonBytes(err.status, {
          ok: false,
          error: err.code,
          message: err.message,
        })
      }
      return jsonBytes(500, {
        ok: false,
        error: 'error',
        message: err instanceof Error ? err.message : String(err),
      })
    }
  }

  function start(pages: DevLanPages = {}): DisplayLanStartResult {
    const ip = detectIp()
    if (!ip) {
      throw new Error('现在没有同一 Wi-Fi，这条路不可用')
    }
    if (pages.landingHtml) landingHtml = pages.landingHtml
    if (pages.guestHtml) guestHtml = pages.guestHtml
    if (pages.claimHtml) claimHtml = pages.claimHtml
    room = createBlankRoom()
    desk = createDisplayDesk(randomDeskCode())
    lanIp = ip
    port = DISPLAY_LAN_PORT
    return {
      lanUrl: displayLanHref(ip),
      loopbackUrl: `http://127.0.0.1:${port}`,
      port,
    }
  }

  function markBound(boundPort: number): void {
    port = boundPort
    listening = true
  }

  function stop(): void {
    listening = false
    lanIp = null
    port = 0
    room = null
    desk = null
    landingHtml = FALLBACK_LANDING
    guestHtml = FALLBACK_GUEST
    claimHtml = FALLBACK_CLAIM
  }

  return {
    available,
    status,
    start,
    stop,
    markBound,
    dispatch,
  }
}

export type DevLanHost = ReturnType<typeof createDevLanHost>
