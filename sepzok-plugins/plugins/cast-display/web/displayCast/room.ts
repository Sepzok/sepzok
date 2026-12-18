/**
 * Display-cast handshake state. Same rules as cloud/shared/display-store.mjs.
 * Scan/open only creates a request; ownerToken on the display must approve.
 */
import {
  normalizeXferEncoding,
  packageChunkProgress,
  sanitizeXferPath,
  xferByteProgress,
  XFER_CHUNK_CHARS,
  XFER_MAX_BYTES,
  type XferDirection,
  type XferEncoding,
  type XferFileMeta,
  type XferKind,
  type XferStatus,
} from './xfer.ts'

export const REQUEST_TTL_MS = 30_000
export const SESSION_TTL_MS = 15 * 60_000
export const PACKAGE_MAX_BYTES = 32 * 1024 * 1024
/** Keep under CloudBase HTTP ~100KB payload (413 has no CORS). CJK is 3 bytes/char. */
export const PACKAGE_CHUNK_CHARS = 16_000
/** 32MB ASCII at 16k chars/chunk needs ~2098 parts; keep headroom. */
export const PACKAGE_MAX_CHUNKS = 4096
export const PACKAGE_UPLOAD_TTL_MS = 120_000
export const MATCH_CODE_LEN = 4

export type DisplayRequestStatus = 'pending' | 'approved' | 'denied' | 'expired'

export type DisplayRequest = {
  requestId: string
  matchCode: string
  createdAt: number
  expiresAt: number
  status: DisplayRequestStatus
  claimToken: string | null
}

export type DisplayRoom = {
  roomId: string
  code: string
  claimNonce: string
  ownerToken: string
  packageTicket: string
  occupierClaimToken: string | null
  packageText: string | null
  appName: string
  lastHeartbeatAt: number
  createdAt: number
  updatedAt: number
  requests: DisplayRequest[]
  packageUpload?: {
    uploadId: string
    total: number
    chunks: Array<string | null>
    createdAt: number
  } | null
  xfer?: DisplayXfer | null
}

export type DisplayXfer = {
  uploadId: string
  kind: XferKind
  direction: XferDirection
  name: string
  appId: string
  status: XferStatus
  ticket: string
  files: Record<
    string,
    { chunks: Array<string | null>; total: number; bytes: number; encoding: XferEncoding }
  >
  createdAt: number
}

export type DisplayPhase = 'waiting' | 'pending' | 'occupied'

export class DisplayHttpError extends Error {
  status: number
  code: string
  constructor(status: number, message: string, code: string) {
    super(message)
    this.status = status
    this.code = code
  }
}

function randomToken(bytes = 24): string {
  const buf = new Uint8Array(bytes)
  crypto.getRandomValues(buf)
  let bin = ''
  for (const b of buf) bin += String.fromCharCode(b)
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '')
}

export function randomCode(): string {
  const buf = new Uint8Array(5)
  crypto.getRandomValues(buf)
  return Array.from(buf, (b) => b.toString(16).padStart(2, '0'))
    .join('')
    .slice(0, 8)
}

function isRequestOpen(row: DisplayRequest, now: number): boolean {
  return row.status === 'pending' && row.expiresAt > now
}

export function expireStale(room: DisplayRoom, now = Date.now()): DisplayRoom {
  const requests = (room.requests || []).map((row) => {
    if (row.status === 'pending' && row.expiresAt <= now) {
      return { ...row, status: 'expired' as const, claimToken: null }
    }
    return row
  })
  let occupierClaimToken = room.occupierClaimToken
  let packageText = room.packageText
  let appName = room.appName
  let lastHeartbeatAt = room.lastHeartbeatAt
  if (
    occupierClaimToken &&
    lastHeartbeatAt > 0 &&
    now - lastHeartbeatAt > SESSION_TTL_MS
  ) {
    occupierClaimToken = null
    packageText = null
    appName = ''
    lastHeartbeatAt = 0
    room = { ...room, packageUpload: null, xfer: null }
  }
  let packageUpload = room.packageUpload || null
  if (
    packageUpload &&
    now - Number(packageUpload.createdAt || 0) > PACKAGE_UPLOAD_TTL_MS
  ) {
    packageUpload = null
  }
  return {
    ...room,
    requests,
    occupierClaimToken,
    packageText,
    appName,
    lastHeartbeatAt,
    packageUpload,
  }
}

export function roomPhase(room: DisplayRoom, now = Date.now()): DisplayPhase {
  const fresh = expireStale(room, now)
  if (fresh.occupierClaimToken) return 'occupied'
  if (fresh.requests.some((row) => isRequestOpen(row, now))) return 'pending'
  return 'waiting'
}

export function nextMatchCode(room: DisplayRoom, now = Date.now()): string {
  const used = new Set(
    (room.requests || [])
      .filter((row) => isRequestOpen(row, now))
      .map((row) => row.matchCode),
  )
  for (let i = 0; i < 80; i++) {
    const n = crypto.getRandomValues(new Uint16Array(1))[0] % 10000
    const code = String(n).padStart(MATCH_CODE_LEN, '0')
    if (!used.has(code)) return code
  }
  throw new DisplayHttpError(503, '待确认太多，请稍后再试', 'match_exhausted')
}

export function publicState(
  room: DisplayRoom,
  opts: { includeOwner?: boolean } = {},
  now = Date.now(),
): Record<string, unknown> {
  const fresh = expireStale(room, now)
  const phase = roomPhase(fresh, now)
  const pending = fresh.requests
    .filter((row) => isRequestOpen(row, now))
    .map((row) => {
      const item: { matchCode: string; requestId?: string } = {
        matchCode: row.matchCode,
      }
      if (opts.includeOwner) item.requestId = row.requestId
      return item
    })
  const out: Record<string, unknown> = {
    ok: true,
    status: phase,
    code: fresh.code,
    pending,
  }
  if (phase === 'occupied') {
    out.appName = fresh.appName || ''
    out.hasPackage = Boolean(fresh.packageText)
    if (opts.includeOwner) out.packageTicket = fresh.packageTicket
    if (!fresh.packageText) {
      const pack = packageChunkProgress(fresh.packageUpload)
      if (pack) out.packageProgress = pack
    }
    const xfer = fresh.xfer
    if (xfer) {
      const files: XferFileMeta[] = Object.entries(xfer.files).map(([path, row]) => ({
        path,
        bytes: row.bytes,
        encoding: row.encoding,
      }))
      const bytes = xferByteProgress(xfer.files, xfer.status)
      out.xfer = {
        uploadId: xfer.uploadId,
        kind: xfer.kind,
        direction: xfer.direction,
        name: xfer.name,
        appId: xfer.appId || undefined,
        status: xfer.status,
        files,
        ticket: xfer.ticket,
        receivedBytes: bytes.receivedBytes,
        totalBytes: bytes.totalBytes,
      }
    }
  } else if (opts.includeOwner) {
    out.claimNonce = fresh.claimNonce
  }
  return out
}

export function publicRequest(row: DisplayRequest, now = Date.now()) {
  let status = row.status
  if (status === 'pending' && row.expiresAt <= now) status = 'expired'
  const out: Record<string, unknown> = {
    ok: true,
    requestId: row.requestId,
    matchCode: row.matchCode,
    status,
  }
  if (status === 'approved' && row.claimToken) out.claimToken = row.claimToken
  return out
}

export function createBlankRoom(): DisplayRoom {
  const createdAt = Date.now()
  return {
    roomId: `d_${randomToken(10)}`,
    code: randomCode(),
    claimNonce: randomCode(),
    ownerToken: randomToken(32),
    packageTicket: randomToken(16),
    occupierClaimToken: null,
    packageText: null,
    appName: '',
    lastHeartbeatAt: 0,
    createdAt,
    updatedAt: createdAt,
    requests: [],
    packageUpload: null,
    xfer: null,
  }
}

export function applyCreateRequest(
  room: DisplayRoom,
  now = Date.now(),
): { room: DisplayRoom; request: DisplayRequest } {
  let next = expireStale(room, now)
  if (next.occupierClaimToken) {
    throw new DisplayHttpError(409, '已经有人在用', 'occupied')
  }
  const request: DisplayRequest = {
    requestId: `q_${randomToken(12)}`,
    matchCode: nextMatchCode(next, now),
    createdAt: now,
    expiresAt: now + REQUEST_TTL_MS,
    status: 'pending',
    claimToken: null,
  }
  next = { ...next, requests: [...next.requests, request], updatedAt: now }
  return { room: next, request }
}

export function applyApprove(
  room: DisplayRoom,
  ownerToken: string,
  requestId: string,
  now = Date.now(),
): { room: DisplayRoom; claimToken: string } {
  let next = expireStale(room, now)
  if (!ownerToken || ownerToken !== next.ownerToken) {
    throw new DisplayHttpError(403, '只有这台大屏可以允许投屏', 'owner_required')
  }
  if (next.occupierClaimToken) {
    throw new DisplayHttpError(409, '已经有人在用', 'occupied')
  }
  const target = next.requests.find((row) => row.requestId === requestId)
  if (!target) throw new DisplayHttpError(404, '没有这条申请', 'not_found')
  if (!isRequestOpen(target, now)) {
    throw new DisplayHttpError(410, '这条申请已过期', 'expired')
  }
  const claimToken = randomToken(32)
  const requests = next.requests.map((row) => {
    if (row.requestId === requestId) return { ...row, status: 'approved' as const, claimToken }
    if (row.status === 'pending') return { ...row, status: 'denied' as const, claimToken: null }
    return row
  })
  next = {
    ...next,
    requests,
    occupierClaimToken: claimToken,
    packageText: null,
    appName: '',
    lastHeartbeatAt: now,
    packageUpload: null,
    updatedAt: now,
  }
  return { room: next, claimToken }
}

export function applyDeny(
  room: DisplayRoom,
  ownerToken: string,
  requestId: string,
  now = Date.now(),
): DisplayRoom {
  const next = expireStale(room, now)
  if (!ownerToken || ownerToken !== next.ownerToken) {
    throw new DisplayHttpError(403, '只有这台大屏可以允许投屏', 'owner_required')
  }
  if (!next.requests.some((row) => row.requestId === requestId)) {
    throw new DisplayHttpError(404, '没有这条申请', 'not_found')
  }
  return {
    ...next,
    requests: next.requests.map((row) =>
      row.requestId === requestId
        ? { ...row, status: 'denied' as const, claimToken: null }
        : row,
    ),
    updatedAt: now,
  }
}

export function applyPutPackage(
  room: DisplayRoom,
  claimToken: string,
  packageText: string,
  appName = '',
  now = Date.now(),
): DisplayRoom {
  const next = expireStale(room, now)
  if (!claimToken || claimToken !== next.occupierClaimToken) {
    throw new DisplayHttpError(403, '投屏已换人或已不存在', 'claim_required')
  }
  const text = String(packageText || '')
  const bytes = new TextEncoder().encode(text).byteLength
  if (bytes > PACKAGE_MAX_BYTES) {
    throw new DisplayHttpError(413, '应用包太大，换一个不超过 32MB 的', 'package_too_large')
  }
  if (!text) throw new DisplayHttpError(400, '缺少应用包', 'bad_request')
  let parsed: { format?: string; app?: { files?: unknown; name?: string } }
  try {
    parsed = JSON.parse(text) as typeof parsed
  } catch {
    throw new DisplayHttpError(400, '应用包不是合法 JSON', 'bad_package')
  }
  if (!parsed || parsed.format !== 'sepzok-app' || !parsed.app?.files) {
    throw new DisplayHttpError(400, '不是轻应用包', 'bad_package')
  }
  return {
    ...next,
    packageTicket: randomToken(16),
    packageText: text,
    appName: String(appName || parsed.app.name || '').trim().slice(0, 80),
    lastHeartbeatAt: now,
    updatedAt: now,
    packageUpload: null,
  }
}

function requireUpload(
  room: DisplayRoom,
  uploadId: string,
): NonNullable<DisplayRoom['packageUpload']> {
  const up = room.packageUpload
  if (!up || up.uploadId !== uploadId) {
    throw new DisplayHttpError(400, '上传已失效，请再选一次应用', 'upload_stale')
  }
  return up
}

export function applyBeginPackage(
  room: DisplayRoom,
  claimToken: string,
  bytes: number,
  now = Date.now(),
): { room: DisplayRoom; uploadId: string; chunkSize: number } {
  const next = expireStale(room, now)
  if (!claimToken || claimToken !== next.occupierClaimToken) {
    throw new DisplayHttpError(403, '投屏已换人或已不存在', 'claim_required')
  }
  if (Number(bytes) > PACKAGE_MAX_BYTES) {
    throw new DisplayHttpError(413, '应用包太大，换一个不超过 32MB 的', 'package_too_large')
  }
  const uploadId = randomToken(12)
  return {
    room: {
      ...next,
      packageUpload: { uploadId, total: 0, chunks: [], createdAt: now },
      lastHeartbeatAt: now,
      updatedAt: now,
    },
    uploadId,
    chunkSize: PACKAGE_CHUNK_CHARS,
  }
}

export function applyPutChunk(
  room: DisplayRoom,
  claimToken: string,
  input: { uploadId: string; index: number; total: number; data: string },
  now = Date.now(),
): DisplayRoom {
  const next = expireStale(room, now)
  if (!claimToken || claimToken !== next.occupierClaimToken) {
    throw new DisplayHttpError(403, '投屏已换人或已不存在', 'claim_required')
  }
  const up = requireUpload(next, String(input.uploadId || ''))
  const index = Math.floor(Number(input.index))
  const total = Math.floor(Number(input.total))
  const data = typeof input.data === 'string' ? input.data : ''
  if (!Number.isFinite(index) || !Number.isFinite(total) || total < 1 || total > PACKAGE_MAX_CHUNKS) {
    throw new DisplayHttpError(400, '上传分段不对', 'bad_chunk')
  }
  if (index < 0 || index >= total) {
    throw new DisplayHttpError(400, '上传分段不对', 'bad_chunk')
  }
  if (data.length > PACKAGE_CHUNK_CHARS + 200) {
    throw new DisplayHttpError(400, '这一段太大', 'chunk_too_large')
  }
  if (up.total && up.total !== total) {
    throw new DisplayHttpError(400, '上传分段不对', 'bad_chunk')
  }
  const chunks = up.chunks.slice()
  while (chunks.length < total) chunks.push(null)
  chunks[index] = data
  return {
    ...next,
    packageUpload: { ...up, total, chunks, createdAt: now },
    lastHeartbeatAt: now,
    updatedAt: now,
  }
}

export function applyCommitPackage(
  room: DisplayRoom,
  claimToken: string,
  uploadId: string,
  appName = '',
  now = Date.now(),
): DisplayRoom {
  const next = expireStale(room, now)
  if (!claimToken || claimToken !== next.occupierClaimToken) {
    throw new DisplayHttpError(403, '投屏已换人或已不存在', 'claim_required')
  }
  const up = requireUpload(next, String(uploadId || ''))
  if (!up.total || up.chunks.length !== up.total || up.chunks.some((c) => c == null)) {
    throw new DisplayHttpError(400, '上传还没齐', 'upload_incomplete')
  }
  return applyPutPackage(
    { ...next, packageUpload: null },
    claimToken,
    up.chunks.join(''),
    appName,
    now,
  )
}

export function applyHeartbeat(
  room: DisplayRoom,
  claimToken: string,
  now = Date.now(),
): DisplayRoom {
  const next = expireStale(room, now)
  if (!claimToken || claimToken !== next.occupierClaimToken) {
    throw new DisplayHttpError(403, '投屏已换人或已不存在', 'claim_required')
  }
  return { ...next, lastHeartbeatAt: now, updatedAt: now }
}

export function applyRelease(
  room: DisplayRoom,
  claimToken: string,
  now = Date.now(),
): DisplayRoom {
  const next = expireStale(room, now)
  if (!claimToken || claimToken !== next.occupierClaimToken) {
    throw new DisplayHttpError(403, '投屏已换人或已不存在', 'claim_required')
  }
  return {
    ...next,
    claimNonce: randomCode(),
    packageTicket: randomToken(16),
    occupierClaimToken: null,
    packageText: null,
    appName: '',
    lastHeartbeatAt: 0,
    requests: [],
    packageUpload: null,
    xfer: null,
    updatedAt: now,
  }
}

function requireXferActor(
  room: DisplayRoom,
  actor: { claimToken?: string; ownerToken?: string },
  direction: XferDirection,
): void {
  const claimOk = Boolean(actor.claimToken && actor.claimToken === room.occupierClaimToken)
  const ownerOk = Boolean(actor.ownerToken && actor.ownerToken === room.ownerToken)
  if (direction === 'to-pc' && !claimOk) {
    throw new DisplayHttpError(403, '投屏已换人或已不存在', 'claim_required')
  }
  if (direction === 'to-phone' && !claimOk && !ownerOk) {
    throw new DisplayHttpError(403, '投屏已换人或已不存在', 'claim_required')
  }
}

export function applyBeginXfer(
  room: DisplayRoom,
  actor: { claimToken?: string; ownerToken?: string },
  input: {
    kind: XferKind
    direction: XferDirection
    name: string
    appId?: string
    files: XferFileMeta[]
  },
  now = Date.now(),
): { room: DisplayRoom; uploadId: string } {
  const next = expireStale(room, now)
  requireXferActor(next, actor, input.direction)
  const kind = input.kind
  const direction = input.direction
  if (
    (kind !== 'cast' && kind !== 'file') ||
    (direction !== 'to-pc' && direction !== 'to-phone')
  ) {
    throw new DisplayHttpError(400, '传输类型不对', 'bad_xfer')
  }
  const metas: XferFileMeta[] = []
  let total = 0
  for (const row of input.files || []) {
    const path = sanitizeXferPath(row.path)
    const bytes = Number(row.bytes) || 0
    if (!path || bytes < 0) continue
    if (bytes > XFER_MAX_BYTES) {
      throw new DisplayHttpError(413, '这个文件太大', 'xfer_too_large')
    }
    total += bytes
    metas.push({ path, bytes, encoding: normalizeXferEncoding(row.encoding) })
  }
  if (!metas.length) throw new DisplayHttpError(400, '没有可传的文件', 'empty_xfer')
  if (total > XFER_MAX_BYTES) {
    throw new DisplayHttpError(413, '传的内容太大', 'xfer_too_large')
  }
  const uploadId = randomToken(12)
  const files: DisplayXfer['files'] = {}
  for (const meta of metas) {
    files[meta.path] = {
      chunks: [],
      total: 0,
      bytes: meta.bytes,
      encoding: normalizeXferEncoding(meta.encoding),
    }
  }
  return {
    room: {
      ...next,
      xfer: {
        uploadId,
        kind,
        direction,
        name: String(input.name || '').slice(0, 80),
        appId: String(input.appId || '').slice(0, 64),
        status: 'uploading',
        ticket: randomToken(16),
        files,
        createdAt: now,
      },
      lastHeartbeatAt: now,
      updatedAt: now,
    },
    uploadId,
  }
}

export function applyPutXferChunk(
  room: DisplayRoom,
  actor: { claimToken?: string; ownerToken?: string },
  input: { uploadId: string; path: string; index: number; total: number; data: string },
  now = Date.now(),
): DisplayRoom {
  const next = expireStale(room, now)
  const xfer = next.xfer
  if (!xfer) throw new DisplayHttpError(400, '传输已失效', 'xfer_stale')
  requireXferActor(next, actor, xfer.direction)
  if (!xfer || xfer.uploadId !== input.uploadId) {
    throw new DisplayHttpError(400, '传输已失效', 'xfer_stale')
  }
  const path = sanitizeXferPath(input.path)
  const slot = path ? xfer.files[path] : null
  if (!slot) throw new DisplayHttpError(400, '没有这个文件', 'bad_xfer_path')
  const total = Number(input.total)
  const index = Number(input.index)
  if (total < 1 || total > 2048 || index < 0 || index >= total) {
    throw new DisplayHttpError(400, '上传分段不对', 'bad_chunk')
  }
  const data = String(input.data || '')
  if (data.length > XFER_CHUNK_CHARS + 200) {
    throw new DisplayHttpError(400, '这一段太大', 'chunk_too_large')
  }
  if (slot.total !== 0 && slot.total !== total) {
    throw new DisplayHttpError(400, '上传分段不对', 'bad_chunk')
  }
  const chunks = slot.chunks.slice()
  while (chunks.length < total) chunks.push(null)
  chunks[index] = data
  return {
    ...next,
    xfer: {
      ...xfer,
      files: {
        ...xfer.files,
        [path]: { chunks, total, bytes: slot.bytes, encoding: slot.encoding },
      },
      createdAt: now,
    },
    lastHeartbeatAt: now,
    updatedAt: now,
  }
}

export function applyCommitXfer(
  room: DisplayRoom,
  actor: { claimToken?: string; ownerToken?: string },
  uploadId: string,
  now = Date.now(),
): DisplayRoom {
  const next = expireStale(room, now)
  const xfer = next.xfer
  if (!xfer || xfer.uploadId !== uploadId) {
    throw new DisplayHttpError(400, '传输已失效', 'xfer_stale')
  }
  requireXferActor(next, actor, xfer.direction)
  for (const slot of Object.values(xfer.files)) {
    if (slot.total < 1 || slot.chunks.length !== slot.total || slot.chunks.some((c) => c == null)) {
      throw new DisplayHttpError(400, '上传还没齐', 'upload_incomplete')
    }
  }
  return {
    ...next,
    xfer: { ...xfer, status: 'ready', createdAt: now },
    lastHeartbeatAt: now,
    updatedAt: now,
    appName: xfer.kind === 'file' ? xfer.name : next.appName,
  }
}

export function readXferFile(room: DisplayRoom, uploadId: string, path: string): string {
  const xfer = room.xfer
  if (!xfer || xfer.uploadId !== uploadId || xfer.status !== 'ready') {
    throw new DisplayHttpError(404, '还没有这份文件', 'not_found')
  }
  const clean = sanitizeXferPath(path)
  const slot = clean ? xfer.files[clean] : null
  if (!slot) throw new DisplayHttpError(404, '还没有这份文件', 'not_found')
  return slot.chunks.join('')
}

export function applyAckXfer(
  room: DisplayRoom,
  actor: { ownerToken?: string; claimToken?: string },
  uploadId: string,
  now = Date.now(),
): DisplayRoom {
  const next = expireStale(room, now)
  const xfer = next.xfer
  if (!xfer || xfer.uploadId !== uploadId) {
    throw new DisplayHttpError(400, '传输已失效', 'xfer_stale')
  }
  const ownerOk = Boolean(actor.ownerToken && actor.ownerToken === next.ownerToken)
  const claimOk = Boolean(actor.claimToken && actor.claimToken === next.occupierClaimToken)
  if (!ownerOk && !claimOk) {
    throw new DisplayHttpError(403, '不能结束传输', 'forbidden')
  }
  return { ...next, xfer: null, updatedAt: now }
}
