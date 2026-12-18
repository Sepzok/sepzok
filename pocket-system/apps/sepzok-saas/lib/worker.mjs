/**
 * Sepzok SaaS replica worker (Node). No UDP 48777, no BLE, loopback only.
 * Env: SEPZOK_SAAS_DATA (required), SEPZOK_SAAS_HTTPS_ORIGIN (required),
 *      SEPZOK_SAAS_NAME (optional display).
 */
import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import { randomBytes, randomInt } from 'node:crypto'
import { loadOrCreateIdentity, FORBIDDEN_TOKEN } from './identity.mjs'
import {
  createLimitStores,
  ingestByOrigin,
  ingestAnnounce,
  PAIR_MAX,
  PAIR_COALESCE_MS,
  PAIR_TTL_MS,
  MINE_MAX,
  MINE_COALESCE_MS,
  MINE_TTL_MS,
} from './rateLimit.mjs'
import {
  buildSpaceOpenPayload,
  unwrapActionRecord,
  unwrapViewRecord,
} from './spaceOpen.mjs'
import {
  loadActionForPhoneUi,
  loadListColumns,
  loadRecord,
  loadRecords,
  renderFormHtml,
  renderListHtml,
} from './spacePhoneUi.mjs'
import {
  fetchFlowdocAsset,
  fetchFlowdocPreviewHtml,
  flowdocBridgeOrigin,
  renderFlowdocPreviewErrorHtml,
} from './flowdocBridgeProxy.mjs'
import {
  isLoopbackHttpUrl,
  openLoopbackUpstream,
  parseLoopbackProxyPath,
  resolvePhoneWebpageUrl,
} from './loopbackProxy.mjs'
import {
  createPageTicketStore,
  pageBaseForTicket,
  parseTicketPath,
} from './pageTicket.mjs'
import { createPhoneHostRegistry } from './phoneHostRegistry.mjs'
import { capabilityVerdict, hostMeshCircleVerdict } from './hostMeshGate.mjs'
import { filterMenusForPhoneAdvertise } from './phoneModulePolicy.mjs'
import {
  appendPlacementMenus,
  parseOpenChatActionId,
  parseOpenViewActionId,
} from './spaceNavMenus.mjs'
import { buildOpenViewSpacePayload } from './spaceOpen.mjs'
import { acquireWorkerLock, releaseWorkerLock } from './workerLock.mjs'

/** @type {Awaited<ReturnType<typeof createPhoneHostRegistry>> | null} */
let phoneHostRegistry = null

const dataRoot = String(process.env.SEPZOK_SAAS_DATA || '').trim()
const httpsOrigin = String(process.env.SEPZOK_SAAS_HTTPS_ORIGIN || '')
  .trim()
  .replace(/\/+$/, '')
const displayName = String(process.env.SEPZOK_SAAS_NAME || '服务').trim() || '服务'
const dshSpaceId = String(process.env.SEPZOK_DSH_SPACE_ID || '').trim()
const sessionDataUrl = String(process.env.RECORD_STORE_URL || '')
  .trim()
  .replace(/\/+$/, '')

/** @type {{ fd: number, lockFile: string } | null} */
let heldLock = null

function fail(msg) {
  releaseWorkerLock(heldLock)
  heldLock = null
  process.stderr.write(`sepzok-saas-worker: ${msg}\n`)
  process.exit(1)
}

if (!dataRoot) fail('缺少 SEPZOK_SAAS_DATA')
if (!httpsOrigin.startsWith('https://')) fail('缺少或非法 SEPZOK_SAAS_HTTPS_ORIGIN（须 https）')

{
  const claimed = acquireWorkerLock(dataRoot)
  if (!claimed.ok) {
    fail(`同一数据目录已有工作进程（${claimed.error}）`)
  }
  heldLock = { fd: claimed.fd, lockFile: claimed.lockFile }
}

const officialApiBase = String(process.env.SEPZOK_OFFICIAL_API_BASE || '')
  .trim()
  .replace(/\/+$/, '')
/** Playwright / local Accept: advertise loopback HTTP instead of unreachable https host. */
const advertiseLoopback =
  String(process.env.SEPZOK_SAAS_ADVERTISE_LOOPBACK || '').trim() === '1'
/** LAN device pairing: bind replica on all interfaces (phone → Mac Wi-Fi). */
const bindLan =
  String(process.env.SEPZOK_SAAS_BIND_LAN || '').trim() === '1'
/**
 * Explicit host for wire_origin (e.g. Mac LAN IPv4). Used with BIND_LAN /
 * ADVERTISE_LOOPBACK so phones dial a reachable HTTP origin.
 */
const advertiseHost = String(process.env.SEPZOK_SAAS_ADVERTISE_HOST || '')
  .trim()
  .replace(/^https?:\/\//, '')
  .replace(/\/+$/, '')
  .replace(/:\d+$/, '')

/**
 * Origin peers should dial for pair / mine-claim Accept callbacks.
 * Production stays on httpsOrigin (reverse-proxied). Local e2e uses loopback
 * or LAN host when ADVERTISE_* is set.
 * @type {string}
 */
let wireOrigin = httpsOrigin

function peerWireOrigin() {
  return wireOrigin || httpsOrigin
}

/**
 * When Ops ownerBind is on, require a redeemable claim_permit for this origin.
 * @param {Record<string, unknown>} body
 */
async function verifyOfficialClaimPermit(body) {
  if (!officialApiBase) return { ok: true }
  try {
    const policyRes = await fetch(`${officialApiBase}/v1/mine-host/policy`)
    if (!policyRes.ok) {
      return { ok: false, status: 503, error: 'claim_permit_policy_unavailable' }
    }
    const policy = await policyRes.json()
    if (!policy?.ownerBind) return { ok: true }
    const permit = String(body.claim_permit || '').trim()
    if (!permit) {
      return { ok: false, status: 403, error: 'claim_permit_required' }
    }
    const redeemRes = await fetch(
      `${officialApiBase}/v1/mine-host/claim-permits/redeem`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ permit, apiBase: httpsOrigin }),
      },
    )
    if (!redeemRes.ok) {
      return { ok: false, status: 403, error: 'claim_permit_rejected' }
    }
    return { ok: true }
  } catch {
    return { ok: false, status: 503, error: 'claim_permit_check_failed' }
  }
}

let identity
try {
  identity = loadOrCreateIdentity(dataRoot)
} catch (e) {
  fail(e instanceof Error ? e.message : String(e))
}
if (identity.owner_token === FORBIDDEN_TOKEN) fail('owner_token 不得为 host-token')

const limits = createLimitStores()
/** @type {Map<string, object>} offerId -> offer (incoming; needs owner Allow) */
const offersById = new Map()
/**
 * When Allow cannot dial the initiator (phone firewall / closed port), stash the
 * owner decision so the initiator can claim over its working outbound path.
 * @type {Map<string, {
 *   status: 'accepted',
 *   owner_token: string,
 *   from_origin: string,
 *   anonymous_id: string,
 *   short_code: string,
 *   display_name: string,
 *   initiator: string,
 *   created_at: number,
 * }>}
 */
const deferredAccepts = new Map()
/**
 * Owner decision for mine-claims this node could not dial back (phone inbound blocked).
 * @type {Map<string, {
 *   from_origin: string,
 *   from_device_id: string,
 *   from_display_name: string,
 *   from_anonymous_id: string,
 *   created_at: number,
 * }>}
 */
const deferredMineClaims = new Map()

function pruneDeferredMineClaims() {
  const now = Date.now()
  for (const [id, row] of deferredMineClaims) {
    if (now - row.created_at > PAIR_TTL_MS) deferredMineClaims.delete(id)
  }
}
/** @type {Map<string, number>} offerId -> rejectedAt ms */
const deferredRejects = new Map()
/** @type {Map<string, { peerOrigin: string, pairCode: string, createdAt: number }>} */
const outgoingById = new Map()
/** @type {Map<string, object>} claimId -> claim */
const claimsById = new Map()
/** @type {Map<string, { token: string, peer_origin: string }>} */
const pairs = new Map()
/** Path tickets for iframe page routes; each is bound to the pair that obtained it. */
const pageTickets = createPageTicketStore({
  isPairLive: (pairId) => pairId === 'owner' || pairs.has(pairId),
})
/** Origins this node has accepted into 我的设备. Pairing alone is not enough. */
const mineOrigins = new Set()

function noteMineOrigin(origin) {
  const o = String(origin || '')
    .trim()
    .replace(/\/+$/, '')
  if (o) mineOrigins.add(o)
}

function moduleSlotRow(id) {
  return {
    id,
    shareClass: 'module',
    consent: 'none',
    sessionFreeMethods: [],
    delivery: 'runtime',
    transport: 'rpc',
    route: 'explicit',
    blobFields: [],
  }
}

function replicaCircleVerdict(auth) {
  if (!auth) return 'unauthorized'
  const origin =
    auth.role === 'peer'
      ? String(auth.peerOrigin || '')
          .trim()
          .replace(/\/+$/, '')
      : ''
  return hostMeshCircleVerdict({
    role: auth.role,
    inMineCircle: auth.role === 'peer' && mineOrigins.has(origin),
  })
}

function pruneDeferredPairDecisions() {
  const now = Date.now()
  for (const [id, row] of deferredAccepts) {
    if (now - row.created_at > PAIR_TTL_MS) deferredAccepts.delete(id)
  }
  for (const [id, at] of deferredRejects) {
    if (now - at > PAIR_TTL_MS) deferredRejects.delete(id)
  }
}

/** Network / dial failures from undici — initiator inbound is unreachable. */
function isUnreachablePeerError(err) {
  const msg = err instanceof Error ? err.message : String(err || '')
  return /fetch failed|ECONNREFUSED|EHOSTUNREACH|ENETUNREACH|ETIMEDOUT|other side closed|socket hang up|Connect Timeout|aborted due to timeout|TimeoutError/i.test(
    msg,
  )
}
/** package_key\0key → storage row (disk-backed under dataRoot). */
const storagePath = path.join(dataRoot, 'replica-storage.json')
/** @type {Map<string, {
 *   package_key: string,
 *   key: string,
 *   value: string,
 *   updated_at: string,
 *   deleted_at: string | null,
 *   sync: string,
 * }>} */
const storageById = new Map()

function storageRecordId(rec) {
  return `${rec.package_key}\u0000${rec.key}`
}

function loadStorageFromDisk() {
  try {
    if (!fs.existsSync(storagePath)) return
    const raw = JSON.parse(fs.readFileSync(storagePath, 'utf8'))
    const rows = Array.isArray(raw?.rows) ? raw.rows : []
    for (const row of rows) {
      const pk = String(row?.package_key || '').trim()
      const key = String(row?.key || '').trim()
      if (!pk || !key) continue
      const rec = {
        package_key: pk,
        key,
        value: String(row?.value ?? ''),
        updated_at: String(row?.updated_at || new Date().toISOString()),
        deleted_at:
          row?.deleted_at == null ? null : String(row.deleted_at),
        sync: row?.sync === 'linked' ? 'linked' : 'local',
      }
      storageById.set(storageRecordId(rec), rec)
    }
  } catch {
    /* corrupt → start empty */
  }
}

function persistStorage() {
  const rows = [...storageById.values()]
  fs.mkdirSync(dataRoot, { recursive: true })
  fs.writeFileSync(
    storagePath,
    JSON.stringify({ version: 1, rows }, null, 2),
    'utf8',
  )
}

loadStorageFromDisk()

/** package_key → open-app package JSON (disk-backed; phone shares apps here). */
const packagesPath = path.join(dataRoot, 'replica-packages.json')
/** @type {Map<string, Record<string, unknown>>} */
const packagesByKey = new Map()

function loadPackagesFromDisk() {
  try {
    if (!fs.existsSync(packagesPath)) return
    const raw = JSON.parse(fs.readFileSync(packagesPath, 'utf8'))
    const rows = Array.isArray(raw?.rows) ? raw.rows : []
    for (const row of rows) {
      const pk = String(row?.package_key || '').trim()
      if (pk) packagesByKey.set(pk, row)
    }
  } catch {
    /* corrupt → start empty */
  }
}

function persistPackages() {
  fs.mkdirSync(dataRoot, { recursive: true })
  fs.writeFileSync(
    packagesPath,
    JSON.stringify({ version: 1, rows: [...packagesByKey.values()] }, null, 2),
    'utf8',
  )
}

loadPackagesFromDisk()

/**
 * Apply one incoming package. Newer `updated_at` wins; a newer tombstone removes the app.
 * @returns {{ ok: true } | { ok: false, error: string }}
 */
function applyIncomingPackage(raw) {
  const pk = String(raw?.package_key || '').trim()
  if (!pk) return { ok: false, error: 'package_key required' }
  const updatedAt = String(raw?.updated_at || new Date().toISOString())
  const prev = packagesByKey.get(pk)
  if (prev && String(prev.updated_at || '') > updatedAt) {
    return { ok: true }
  }
  const deletedAt = raw?.deleted_at == null ? null : String(raw.deleted_at)
  if (!deletedAt && (!raw.files || typeof raw.files !== 'object')) {
    return { ok: false, error: 'files required' }
  }
  packagesByKey.set(pk, { ...raw, package_key: pk, updated_at: updatedAt, deleted_at: deletedAt })
  return { ok: true }
}

/**
 * Headless hosted node: after permit gate, Accept back to initiator
 * (no human on this machine to click Allow).
 * @param {{
 *   claim_id: string,
 *   from_origin: string,
 *   from_display_name?: string,
 *   from_device_id?: string,
 *   from_anonymous_id?: string,
 *   name_for_target?: string,
 * }} claim
 */
async function autoAcceptMineClaim(claim) {
  const claimId = String(claim.claim_id || '').trim()
  const initiator = String(claim.from_origin || '')
    .trim()
    .replace(/\/+$/, '')
  if (!claimId || !initiator) {
    return { ok: false, error: 'claim incomplete' }
  }
  const acceptUrl = `${initiator}/v1/replica/mine-claims/${encodeURIComponent(claimId)}/accept`
  try {
    const res = await fetch(acceptUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from_origin: peerWireOrigin(),
        from_device_id: identity.anonymous_id,
        from_display_name: displayName,
        from_anonymous_id: identity.anonymous_id,
      }),
      signal: AbortSignal.timeout(5_000),
    })
    if (!res.ok) {
      const body = await res.json().catch(() => ({}))
      return {
        ok: false,
        error:
          (body && typeof body.error === 'string' && body.error) ||
          `accept HTTP ${res.status}`,
      }
    }
    claimsById.delete(claimId)
    return { ok: true }
  } catch (err) {
    return {
      ok: false,
      unreachable: isUnreachablePeerError(err),
      error: err instanceof Error ? err.message : String(err),
    }
  }
}

function json(res, status, body) {
  const raw = JSON.stringify(body)
  res.writeHead(status, {
    'Content-Type': 'application/json',
    'Content-Length': Buffer.byteLength(raw),
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'content-type, authorization',
    Connection: 'close',
  })
  res.end(raw)
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = []
    req.on('data', (c) => chunks.push(c))
    req.on('end', () => {
      const text = Buffer.concat(chunks).toString('utf8')
      if (!text) return resolve({})
      try {
        resolve(JSON.parse(text))
      } catch {
        reject(new Error('invalid json'))
      }
    })
    req.on('error', reject)
  })
}

/**
 * @param {import('node:http').IncomingMessage} req
 * @returns {Promise<Buffer>}
 */
function readRawBody(req) {
  return new Promise((resolve, reject) => {
    /** @type {Buffer[]} */
    const chunks = []
    req.on('data', (c) => chunks.push(Buffer.isBuffer(c) ? c : Buffer.from(c)))
    req.on('end', () => resolve(Buffer.concat(chunks)))
    req.on('error', reject)
  })
}

function authorize(req) {
  const h = String(req.headers.authorization || '')
  const m = /^Bearer\s+(.+)$/i.exec(h)
  if (!m) return null
  const token = m[1].trim()
  if (token === identity.owner_token) return { role: 'owner', pairId: 'owner' }
  for (const [id, row] of pairs) {
    if (row.token === token) {
      return { role: 'peer', peerOrigin: row.peer_origin, pairId: id }
    }
  }
  return null
}

function shortCode(anon) {
  // Match desk shortCode shape enough for wire: 4 chars from id hash.
  let h = 0
  for (let i = 0; i < anon.length; i++) h = (h * 31 + anon.charCodeAt(i)) >>> 0
  const alphabet = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ'
  let out = ''
  let n = h
  for (let i = 0; i < 4; i++) {
    out += alphabet[n % alphabet.length]
    n = Math.floor(n / alphabet.length)
  }
  return out
}

/**
 * Page responses never carry a wildcard CORS header and never leak the ticket
 * through Referer.
 *
 * @param {import('node:http').ServerResponse} res
 * @param {number} status
 * @param {unknown} body
 */
function pageJson(res, status, body) {
  const raw = JSON.stringify(body)
  res.writeHead(status, {
    'Content-Type': 'application/json',
    'Content-Length': Buffer.byteLength(raw),
    'Referrer-Policy': 'no-referrer',
    Connection: 'close',
  })
  res.end(raw)
}

/**
 * Iframe page routes (phone list/form UI, loopback proxy, flowdoc bridge).
 * An iframe cannot send Authorization, so the path carries a ticket that was
 * issued to an authorized pair; see pageTicket.mjs.
 *
 * @param {import('node:http').IncomingMessage} req
 * @param {import('node:http').ServerResponse} res
 * @param {{ ticket: string, rest: string }} ticketed
 */
async function handlePageRoute(req, res, ticketed) {
  const method = (req.method || 'GET').toUpperCase()
  const rest = ticketed.rest
  const ticketRow = pageTickets.resolve(ticketed.ticket)
  if (!ticketRow) return pageJson(res, 401, { error: 'unauthorized' })
  const pageBase = pageBaseForTicket(ticketed.ticket)

  // Loopback HTTP sites that still bind 127.0.0.1 only (LAN hubs skip this).
  const loopbackProxy = parseLoopbackProxyPath(rest)
  if (loopbackProxy) {
    if (!ticketRow.loopbackPorts.has(loopbackProxy.port)) {
      return pageJson(res, 403, { error: 'loopback_port_not_registered' })
    }
    try {
      const reqUrl = new URL(req.url || '/', 'http://127.0.0.1')
      const pathWithQuery = `${loopbackProxy.upstreamPath}${reqUrl.search || ''}`
      let body = null
      if (method !== 'GET' && method !== 'HEAD') {
        body = await readRawBody(req)
      }
      /** @type {Record<string, string | string[] | undefined>} */
      const fwdHeaders = { ...req.headers }
      const upstream = await openLoopbackUpstream({
        port: loopbackProxy.port,
        pathWithQuery,
        pageBase,
        method,
        headers: fwdHeaders,
        body,
        signal: AbortSignal.timeout(30000),
      })
      res.writeHead(upstream.status, {
        ...upstream.headers,
        'Referrer-Policy': 'no-referrer',
      })
      if (Buffer.isBuffer(upstream.body)) {
        res.end(upstream.body)
      } else {
        upstream.body.pipe(res)
      }
      return
    } catch (err) {
      const status =
        err && typeof err === 'object' && 'status' in err
          ? Number(/** @type {{ status?: number }} */ (err).status) || 502
          : 502
      return pageJson(res, status, {
        error: 'loopback_proxy_failed',
        message: err instanceof Error ? err.message : String(err),
      })
    }
  }

  // Flowdoc document preview (+ assets) via local bridge — phone LAN path.
  if (method === 'GET' && rest === '/flowdoc-bridge/preview') {
    if (!dshSpaceId) {
      const html = renderFlowdocPreviewErrorHtml({
        title: '文档',
        message: '节点未绑定空间，无法打开文档。',
      })
      res.writeHead(503, {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-store',
        'Referrer-Policy': 'no-referrer',
      })
      res.end(html)
      return
    }
    const reqUrl = new URL(req.url || '/', 'http://127.0.0.1')
    const entry = String(reqUrl.searchParams.get('entry') || '').trim()
    const tree = String(reqUrl.searchParams.get('tree') || 'staging').trim()
    try {
      const html = await fetchFlowdocPreviewHtml({
        bridgeOrigin: flowdocBridgeOrigin(),
        spaceId: dshSpaceId,
        entry,
        tree,
        pageBase,
        signal: AbortSignal.timeout(20000),
      })
      res.writeHead(200, {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-store',
        'Referrer-Policy': 'no-referrer',
      })
      res.end(html)
      return
    } catch (err) {
      const status =
        err && typeof err === 'object' && 'status' in err
          ? Number(/** @type {{ status?: number }} */ (err).status) || 502
          : 502
      const html = renderFlowdocPreviewErrorHtml({
        title: '文档',
        message: err instanceof Error ? err.message : String(err),
      })
      res.writeHead(status >= 400 && status < 600 ? status : 502, {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-store',
        'Referrer-Policy': 'no-referrer',
      })
      res.end(html)
      return
    }
  }

  if (method === 'GET' && rest === '/flowdoc-bridge/asset') {
    try {
      const reqUrl = new URL(req.url || '/', 'http://127.0.0.1')
      const { buf, contentType } = await fetchFlowdocAsset({
        bridgeOrigin: flowdocBridgeOrigin(),
        search: reqUrl.search || '',
        signal: AbortSignal.timeout(20000),
      })
      res.writeHead(200, {
        'Content-Type': contentType,
        'Cache-Control': 'no-store',
        'Referrer-Policy': 'no-referrer',
      })
      res.end(buf)
      return
    } catch (err) {
      const status =
        err && typeof err === 'object' && 'status' in err
          ? Number(/** @type {{ status?: number }} */ (err).status) || 502
          : 502
      return pageJson(res, status, {
        error: 'flowdoc_asset_failed',
        message: err instanceof Error ? err.message : String(err),
      })
    }
  }

  // Phone list/form UI for space-menu leaves (iframe on 运行席).
  const spaceUiRecordMatch =
    method === 'GET'
      ? /^\/space-ui\/([^/]+)\/r\/([^/]+)$/.exec(rest)
      : null
  const spaceUiListMatch =
    method === 'GET' && !spaceUiRecordMatch
      ? /^\/space-ui\/([^/]+)$/.exec(rest)
      : null
  if (spaceUiRecordMatch || spaceUiListMatch) {
    if (!dshSpaceId || !sessionDataUrl) {
      return pageJson(res, 404, { error: 'space_ui_unavailable' })
    }
    const match = spaceUiRecordMatch || spaceUiListMatch
    let actionId = ''
    let recordId = ''
    try {
      actionId = decodeURIComponent(match[1] || '').trim()
      if (spaceUiRecordMatch) {
        recordId = decodeURIComponent(spaceUiRecordMatch[2] || '').trim()
      }
    } catch {
      actionId = String(match[1] || '').trim()
      if (spaceUiRecordMatch) {
        recordId = String(spaceUiRecordMatch[2] || '').trim()
      }
    }
    if (!actionId || (spaceUiRecordMatch && !recordId)) {
      return pageJson(res, 400, { error: 'action_id_required' })
    }
    try {
      const signal = AbortSignal.timeout(12000)
      const { model, title } = await loadActionForPhoneUi({
        sessionDataUrl,
        spaceId: dshSpaceId,
        actionId,
        signal,
      })
      if (spaceUiRecordMatch) {
        const record = await loadRecord({
          sessionDataUrl,
          spaceId: dshSpaceId,
          model,
          recordId,
          signal,
        })
        const html = renderFormHtml({ title, actionId, pageBase, record, model })
        res.writeHead(200, {
          'Content-Type': 'text/html; charset=utf-8',
          'Cache-Control': 'no-store',
        'Referrer-Policy': 'no-referrer',
        })
        res.end(html)
        return
      }
      const [columns, records] = await Promise.all([
        loadListColumns({
          sessionDataUrl,
          spaceId: dshSpaceId,
          model,
          signal,
        }),
        loadRecords({
          sessionDataUrl,
          spaceId: dshSpaceId,
          model,
          signal,
        }),
      ])
      const html = renderListHtml({ title, actionId, pageBase, columns, records, model })
      res.writeHead(200, {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-store',
        'Referrer-Policy': 'no-referrer',
      })
      res.end(html)
      return
    } catch (err) {
      const status =
        err && typeof err === 'object' && 'status' in err
          ? Number(/** @type {{ status?: number }} */ (err).status) || 502
          : 502
      return pageJson(res, status, {
        error: 'space_ui_failed',
        message: err instanceof Error ? err.message : String(err),
      })
    }
  }


  return pageJson(res, 404, { error: 'not_found' })
}

async function handleReplica(req, res, urlPath) {
  const method = (req.method || 'GET').toUpperCase()
  const ticketed = parseTicketPath(urlPath)
  if (ticketed) return handlePageRoute(req, res, ticketed)
  // Page families only exist under a ticket; the bare paths never serve.
  if (/^\/v1\/(space-ui|loopback-proxy|flowdoc-bridge)(\/|$)/.test(urlPath)) {
    return json(res, 401, { error: 'unauthorized' })
  }
  if (method === 'GET' && urlPath === '/v1') {
    /** @type {Record<string, unknown>} */
    const capabilities = {
      open: true,
      install: false,
      handoff: false,
      invoke: false,
    }
    if (dshSpaceId) {
      capabilities.space_menu_home = true
      capabilities.space_id = dshSpaceId
    }
    if (officialApiBase) capabilities.owner_bind = true
    return json(res, 200, {
      protocol: 'open-app',
      version: 1,
      host: {
        id: 'sepzok_saas',
        display_name: displayName,
        anonymous_id: identity.anonymous_id,
        short_code: shortCode(identity.anonymous_id),
      },
      capabilities,
      bridges: [],
    })
  }

  if (method === 'OPTIONS') {
    return json(res, 204, { ok: true })
  }

  // Space-bound nodes: same rail tree as DSH space home (menus + groups + chats + rail).
  if (method === 'GET' && urlPath === '/v1/space-menus') {
    if (!authorize(req)) return json(res, 401, { error: 'unauthorized' })
    if (!dshSpaceId || !sessionDataUrl) {
      return json(res, 404, { error: 'space_menu_unavailable' })
    }
    try {
      const headers = {
        'x-space-id': dshSpaceId,
        Accept: 'application/json',
      }
      const [menusRes, groupsRes, placeRes, railRes] = await Promise.all([
        fetch(`${sessionDataUrl}/v1/menus`, {
          headers,
          signal: AbortSignal.timeout(8000),
        }),
        fetch(`${sessionDataUrl}/v1/groups`, {
          headers,
          signal: AbortSignal.timeout(8000),
        }),
        fetch(`${sessionDataUrl}/v1/entry-placements`, {
          headers,
          signal: AbortSignal.timeout(8000),
        }),
        fetch(`${sessionDataUrl}/v1/rail-order`, {
          headers,
          signal: AbortSignal.timeout(8000),
        }),
      ])
      const menusBody = await menusRes.json().catch(() => ({}))
      if (!menusRes.ok) {
        return json(res, menusRes.status, {
          error: 'space_menus_upstream',
          detail: menusBody,
        })
      }
      const groupsBody = groupsRes.ok
        ? await groupsRes.json().catch(() => ({}))
        : {}
      const placeBody = placeRes.ok
        ? await placeRes.json().catch(() => ({}))
        : {}
      const railBody = railRes.ok ? await railRes.json().catch(() => ({})) : {}
      const rawMenus = Array.isArray(menusBody)
        ? menusBody
        : menusBody.menus || menusBody.records || []
      const placements = Array.isArray(placeBody.placements)
        ? placeBody.placements
        : []
      // Views + temp-sessions come from session-data GET /v1/menus (single source).
      // Phone only attaches chat/app placements as menu leaves.
      const withPlacements = appendPlacementMenus(rawMenus, placements)
      const menus = filterMenusForPhoneAdvertise(
        withPlacements,
        phoneHostRegistry?.phoneActions,
      )
      let spacePath = ''
      try {
        const spaceRes = await fetch(
          `${sessionDataUrl}/v1/spaces/${encodeURIComponent(dshSpaceId)}`,
          {
            headers: {
              Accept: 'application/json',
              'x-space-id': dshSpaceId,
              'x-user-id': 'admin',
              'x-user-groups': 'base.group_system,base.group_user',
            },
            signal: AbortSignal.timeout(8000),
          },
        )
        if (spaceRes.ok) {
          const spaceBody = await spaceRes.json().catch(() => ({}))
          const nested =
            spaceBody &&
            typeof spaceBody === 'object' &&
            spaceBody.space &&
            typeof spaceBody.space === 'object'
              ? spaceBody.space
              : spaceBody
          spacePath = String(
            (nested && (nested.path || nested.cwd || nested.root)) || '',
          ).trim()
        }
      } catch {
        spacePath = ''
      }
      return json(res, 200, {
        ok: true,
        spaceId: dshSpaceId,
        spacePath: spacePath || null,
        menus,
        groups: Array.isArray(groupsBody.groups) ? groupsBody.groups : [],
        placements,
        railLayers:
          railBody.layers && typeof railBody.layers === 'object'
            ? railBody.layers
            : {},
      })
    } catch (err) {
      return json(res, 502, {
        error: 'space_menus_fetch_failed',
        message: err instanceof Error ? err.message : String(err),
      })
    }
  }

  // Resolve a menu leaf action for phone / peer chrome (webpage URL or surface kind).
  const spaceOpenMatch =
    method === 'GET' ? /^\/v1\/space-open\/([^/]+)$/.exec(urlPath) : null
  if (spaceOpenMatch) {
    const spaceAuth = authorize(req)
    if (!spaceAuth) return json(res, 401, { error: 'unauthorized' })
    const pageTicket = pageTickets.issue(spaceAuth.pairId)
    const pageBase = pageBaseForTicket(pageTicket)
    if (!dshSpaceId || !sessionDataUrl) {
      return json(res, 404, { error: 'space_open_unavailable' })
    }
    let actionId = ''
    try {
      actionId = decodeURIComponent(spaceOpenMatch[1] || '').trim()
    } catch {
      actionId = String(spaceOpenMatch[1] || '').trim()
    }
    if (!actionId) {
      return json(res, 400, { error: 'action_id_required' })
    }
    const openViewId = parseOpenViewActionId(actionId)
    if (openViewId) {
      const opened = buildOpenViewSpacePayload({
        actionId,
        viewId: openViewId,
        spaceId: dshSpaceId,
        phoneActions: phoneHostRegistry?.phoneActions,
      })
      return json(res, opened.status, opened.body)
    }
    const openChatRef = parseOpenChatActionId(actionId)
    if (openChatRef) {
      return json(res, 200, {
        ok: true,
        kind: 'remote',
        actionId,
        title: openChatRef,
        slot: 'sepzok.workspace',
        viewId: null,
        viewMode: null,
        spaceId: dshSpaceId,
        sessionRef: openChatRef,
      })
    }
    try {
      const headers = {
        'x-space-id': dshSpaceId,
        Accept: 'application/json',
      }
      const actionRes = await fetch(
        `${sessionDataUrl}/v1/actions/${encodeURIComponent(actionId)}`,
        { headers, signal: AbortSignal.timeout(8000) },
      )
      const actionBody = await actionRes.json().catch(() => ({}))
      if (!actionRes.ok) {
        return json(res, actionRes.status, {
          error: 'space_open_action_upstream',
          detail: actionBody,
        })
      }
      const action = unwrapActionRecord(actionBody)
      const viewId = String(action.view_id || action.viewId || '').trim()
      const viewModesRaw = action.view_mode ?? action.viewMode
      const modes = Array.isArray(viewModesRaw)
        ? viewModesRaw.map((m) => String(m || '').trim().toLowerCase())
        : String(viewModesRaw || '')
            .split(',')
            .map((m) => m.trim().toLowerCase())
            .filter(Boolean)
      const wantsWebpage =
        modes.includes('webpage') ||
        String(action.res_model || action.resModel || '') === 'web_pages.page'
      /** @type {Record<string, unknown> | null} */
      let view = null
      if (wantsWebpage && viewId) {
        const viewRes = await fetch(
          `${sessionDataUrl}/v1/views/${encodeURIComponent(viewId)}`,
          { headers, signal: AbortSignal.timeout(8000) },
        )
        const viewBody = await viewRes.json().catch(() => ({}))
        if (!viewRes.ok) {
          return json(res, viewRes.status, {
            error: 'space_open_view_upstream',
            detail: viewBody,
          })
        }
        view = unwrapViewRecord(viewBody)
      }
      let resolvedWebpageUrl = ''
      if (view) {
        const arch =
          view.arch && typeof view.arch === 'object' && !Array.isArray(view.arch)
            ? /** @type {Record<string, unknown>} */ (view.arch)
            : {}
        const rawUrl = String(arch.url || arch.href || '').trim()
        if (rawUrl && isLoopbackHttpUrl(rawUrl)) {
          const picked = await resolvePhoneWebpageUrl({
            rawUrl,
            advertiseHost,
            phoneUiOrigin: peerWireOrigin(),
            pageBase,
          })
          resolvedWebpageUrl = picked.url
          if (picked.via === 'proxy' && picked.proxyPort) {
            pageTickets.allowLoopbackPort(pageTicket, picked.proxyPort)
          }
        }
      }
      const opened = buildSpaceOpenPayload({
        action,
        actionId,
        spaceId: dshSpaceId,
        view,
        advertiseHost,
        phoneUiOrigin: peerWireOrigin(),
        pageBase,
        resolvedWebpageUrl: resolvedWebpageUrl || undefined,
        phoneActions: phoneHostRegistry?.phoneActions,
      })
      return json(res, opened.status, opened.body)
    } catch (err) {
      return json(res, 502, {
        error: 'space_open_failed',
        message: err instanceof Error ? err.message : String(err),
      })
    }
  }

  if (urlPath === '/v1/replica/announce' && method === 'POST') {
    const body = await readBody(req)
    const from = String(body.origin || '')
      .trim()
      .replace(/\/+$/, '')
    const anon = String(body.anonymous_id || '').trim()
    if (!from || !anon) {
      return json(res, 400, { error: 'origin and anonymous_id required' })
    }
    const now = Date.now()
    const r = ingestAnnounce(limits.announces, limits.pairedOrigins, from, now, body)
    if (!r.ok) return json(res, 429, { error: 'too_many', ok: false })
    return json(res, 200, { ok: true, origin: from })
  }

  if (urlPath === '/v1/replica/pair-offers' && method === 'POST') {
    const body = await readBody(req)
    const offerId = String(body.offer_id || '').trim()
    const from = String(body.from_origin || '')
      .trim()
      .replace(/\/+$/, '')
    const code = String(body.pair_code || '').trim()
    if (!offerId || !from || code.length !== 6) {
      return json(res, 400, { error: 'offer_id, from_origin and pair_code required' })
    }
    const now = Date.now()
    const r = ingestByOrigin(limits.pairs, from, now, {
      max: PAIR_MAX,
      coalesceMs: PAIR_COALESCE_MS,
      ttlMs: PAIR_TTL_MS,
    }, body)
    if (!r.ok) return json(res, 429, { error: 'too_many', ok: false })
    const offer = {
      offer_id: offerId,
      from_origin: from,
      display_name: String(body.display_name || ''),
      pair_code: code,
      anonymous_id: String(body.anonymous_id || ''),
      short_code: String(body.short_code || ''),
      created_at: now / 1000,
    }
    offersById.set(offerId, offer)
    return json(res, 201, { ok: true, offer_id: offerId })
  }

  // Initiator: peer accepted — exchange tokens (no Bearer).
  {
    const m = /^\/v1\/replica\/pair-offers\/([^/]+)\/accept$/.exec(urlPath)
    if (m && method === 'POST') {
      const offerId = decodeURIComponent(m[1])
      const session = outgoingById.get(offerId)
      if (!session) {
        return json(res, 404, { error: 'offer expired or unknown', ok: false })
      }
      outgoingById.delete(offerId)
      const body = await readBody(req)
      const from = String(body.from_origin || '')
        .trim()
        .replace(/\/+$/, '')
      const peerTok = String(body.owner_token || '').trim()
      if (!from || !peerTok) {
        return json(res, 400, { error: 'from_origin and owner_token required' })
      }
      const id = `rp_${cryptoRandom().slice(0, 12)}`
      pairs.set(id, { token: peerTok, peer_origin: from })
      limits.pairedOrigins.add(from)
      return json(res, 200, {
        ok: true,
        owner_token: identity.owner_token,
        origin: peerWireOrigin(),
      })
    }
  }

  // Initiator polls after posting an offer: owner Allow may be deferred when
  // this node cannot dial the phone (inbound blocked).
  {
    const m = /^\/v1\/replica\/pair-offers\/([^/]+)\/owner-decision$/.exec(urlPath)
    if (m && method === 'GET') {
      pruneDeferredPairDecisions()
      const offerId = decodeURIComponent(m[1])
      const deferred = deferredAccepts.get(offerId)
      if (deferred && deferred.status === 'accepted') {
        return json(res, 200, {
          ok: true,
          status: 'accepted',
          owner_token: deferred.owner_token,
          from_origin: deferred.from_origin,
          anonymous_id: deferred.anonymous_id,
          short_code: deferred.short_code,
          display_name: deferred.display_name,
        })
      }
      if (deferredRejects.has(offerId)) {
        return json(res, 200, { ok: true, status: 'rejected' })
      }
      if (offersById.has(offerId)) {
        return json(res, 200, { ok: true, status: 'pending' })
      }
      return json(res, 404, { ok: false, status: 'unknown', error: 'offer expired or unknown' })
    }
  }

  // Initiator claims a deferred Allow: deliver phone owner_token to this node.
  {
    const m = /^\/v1\/replica\/pair-offers\/([^/]+)\/claim$/.exec(urlPath)
    if (m && method === 'POST') {
      pruneDeferredPairDecisions()
      const offerId = decodeURIComponent(m[1])
      const deferred = deferredAccepts.get(offerId)
      if (!deferred || deferred.status !== 'accepted') {
        return json(res, 404, { ok: false, error: 'no deferred accept' })
      }
      const body = await readBody(req)
      const from = String(body.from_origin || '')
        .trim()
        .replace(/\/+$/, '')
      const peerTok = String(body.owner_token || '').trim()
      if (!from || !peerTok) {
        return json(res, 400, { error: 'from_origin and owner_token required' })
      }
      const initiator = deferred.initiator || from
      const bondOrigin = from
      deferredAccepts.delete(offerId)
      const id = `rp_${cryptoRandom().slice(0, 12)}`
      pairs.set(id, { token: peerTok, peer_origin: bondOrigin })
      limits.pairedOrigins.add(bondOrigin)
      if (initiator && initiator !== bondOrigin) {
        limits.pairedOrigins.add(initiator)
      }
      return json(res, 200, {
        ok: true,
        owner_token: identity.owner_token,
        origin: peerWireOrigin(),
      })
    }
  }

  if (urlPath === '/v1/replica/mine-claims' && method === 'POST') {
    const body = await readBody(req)
    const claimId = String(body.claim_id || '').trim()
    const from = String(body.from_origin || '')
      .trim()
      .replace(/\/+$/, '')
    const fromDeviceId = String(body.from_device_id || '').trim()
    if (!claimId || !from || !fromDeviceId) {
      return json(res, 400, {
        error: 'claim_id, from_origin and from_device_id required',
      })
    }
    const bind = await verifyOfficialClaimPermit(body)
    if (!bind.ok) {
      return json(res, bind.status || 403, {
        error: bind.error || 'claim_forbidden',
        ok: false,
      })
    }
    const now = Date.now()
    const r = ingestByOrigin(limits.mines, from, now, {
      max: MINE_MAX,
      coalesceMs: MINE_COALESCE_MS,
      ttlMs: MINE_TTL_MS,
    }, body)
    if (!r.ok) return json(res, 429, { error: 'too_many', ok: false })
    const claim = {
      claim_id: claimId,
      from_origin: from,
      from_display_name: String(body.from_display_name || ''),
      from_device_id: fromDeviceId,
      from_anonymous_id: String(body.from_anonymous_id || ''),
      name_for_target: String(body.name_for_target || ''),
      created_at: now / 1000,
    }
    claimsById.set(claimId, claim)
    // Headless: no MineClaimHostBridge on this process — Accept immediately.
    const accepted = await autoAcceptMineClaim(claim)
    if (!accepted.ok) {
      // Keep inbox so control/accept-mine-claim can retry.
      if (accepted.unreachable) {
        noteMineOrigin(from)
        // Phone inbound is closed (firewall / MIUI): the phone claims over its own
        // outbound path via GET /v1/replica/mine-claims/:id/decision.
        pruneDeferredMineClaims()
        deferredMineClaims.set(claimId, {
          from_origin: peerWireOrigin(),
          from_device_id: identity.anonymous_id,
          from_display_name: displayName,
          from_anonymous_id: identity.anonymous_id,
          created_at: Date.now(),
        })
        claimsById.delete(claimId)
        return json(res, 201, {
          ok: true,
          claim_id: claimId,
          auto_accept: false,
          deferred: true,
        })
      }
      return json(res, 502, {
        ok: false,
        claim_id: claimId,
        error: accepted.error || 'accept failed',
      })
    }
    noteMineOrigin(from)
    return json(res, 201, { ok: true, claim_id: claimId, auto_accept: true })
  }

  // Initiator polls after posting a mine-claim when this node could not dial it back.
  {
    const m = /^\/v1\/replica\/mine-claims\/([^/]+)\/decision$/.exec(urlPath)
    if (m && method === 'GET') {
      pruneDeferredMineClaims()
      const claimId = decodeURIComponent(m[1])
      const deferred = deferredMineClaims.get(claimId)
      if (deferred) {
        return json(res, 200, { ok: true, status: 'accepted', ...deferred })
      }
      if (claimsById.has(claimId)) {
        return json(res, 200, { ok: true, status: 'pending' })
      }
      return json(res, 404, { ok: false, status: 'unknown', error: 'claim expired or unknown' })
    }
  }

  if (!urlPath.startsWith('/v1/replica')) {
    return json(res, 404, { error: 'not_found' })
  }
  const auth = authorize(req)
  if (!auth) return json(res, 401, { error: 'unauthorized' })

  // Module phone_host slots (open registry — not HostCapabilitySlot closed set).
  if (urlPath === '/v1/replica/host-capabilities' && method === 'GET') {
    const verdict = replicaCircleVerdict(auth)
    if (verdict !== 'allow') {
      return json(res, 403, {
        error: 'forbidden',
        ok: false,
        code: 'peer_not_mine',
      })
    }
    const moduleSlots = phoneHostRegistry
      ? await phoneHostRegistry.listAdverts()
      : []
    return json(res, 200, { ok: true, slots: moduleSlots })
  }
  if (urlPath === '/v1/replica/host-rpc' && method === 'POST') {
    const body = await readBody(req)
    const slot = String(body.slot || '').trim()
    const rpcMethod = String(body.method || '').trim()
    const rpcBody =
      body.body && typeof body.body === 'object' && !Array.isArray(body.body)
        ? /** @type {Record<string, unknown>} */ (body.body)
        : {}
    if (!slot || !rpcMethod) {
      return json(res, 400, {
        ok: false,
        status: 400,
        body: { error: 'slot and method required' },
      })
    }
    const installed = Boolean(phoneHostRegistry && phoneHostRegistry.has(slot))
    const origin =
      auth.role === 'peer'
        ? String(auth.peerOrigin || '')
            .trim()
            .replace(/\/+$/, '')
        : ''
    const code = capabilityVerdict(installed ? moduleSlotRow(slot) : null, {
      role: auth.role,
      inMineCircle: auth.role === 'peer' && mineOrigins.has(origin),
      method: rpcMethod,
      share: { allowCompute: true, allowSensors: true, allowSession: true },
      session: null,
      callerPeerOrigin: origin,
      moduleInstalled: installed,
      appDeclared: false,
    })
    if (code === 'unauthorized') {
      return json(res, 401, { ok: false, status: 401, body: { error: code, code } })
    }
    if (code === 'unknown_slot') {
      return json(res, 404, {
        ok: false,
        status: 404,
        body: { error: code, code, slot },
      })
    }
    if (code !== 'allow') {
      return json(res, 403, {
        error: 'forbidden',
        ok: false,
        code,
      })
    }
    try {
      const result = await phoneHostRegistry.rpc(slot, rpcMethod, rpcBody)
      return json(res, 200, { ok: true, status: 200, body: result })
    } catch (err) {
      const status =
        err && typeof err === 'object' && 'status' in err
          ? Number(/** @type {{ status?: number }} */ (err).status) || 502
          : 502
      return json(res, status, {
        ok: false,
        status,
        body: {
          error: err instanceof Error ? err.message : String(err),
        },
      })
    }
  }

  if (urlPath === '/v1/replica/pairs' && method === 'POST') {
    if (auth.role !== 'owner') return json(res, 401, { error: 'owner required' })
    const body = await readBody(req)
    const peer = String(body.peer_origin || '')
      .trim()
      .replace(/\/+$/, '')
    const token = `rp_${cryptoRandom()}`
    const id = `rp_${cryptoRandom().slice(0, 12)}`
    pairs.set(id, { token, peer_origin: peer })
    if (peer) limits.pairedOrigins.add(peer)
    return json(res, 201, {
      id,
      peer_origin: peer,
      token,
      created_at: new Date().toISOString(),
      revoked_at: null,
    })
  }
  if (urlPath === '/v1/replica/changes' && method === 'GET') {
    const packs = [...packagesByKey.values()].map((resource) => ({
      collection: 'packages',
      resource,
    }))
    const rows = [...storageById.values()]
      .filter((row) => row.sync === 'linked')
      .map((row) => ({ collection: 'storage', resource: row }))
    return json(res, 200, { data: [...packs, ...rows], next_cursor: null })
  }
  // Apps this node holds (shared by paired phones); phone Run-store lists these.
  if (urlPath === '/v1/replica/catalog' && method === 'GET') {
    const data = [...packagesByKey.values()]
      .filter((pack) => !pack.deleted_at)
      .map((pack) => {
        const row = {
          package_key: pack.package_key,
          name: String(pack.name || pack.package_key),
          exportable: true,
        }
        if (pack.icon && typeof pack.icon === 'object') row.icon = pack.icon
        return row
      })
    return json(res, 200, { data })
  }
  {
    const m = /^\/v1\/replica\/packages\/([^/]+)\/export$/.exec(urlPath)
    if (m && method === 'GET') {
      const pk = decodeURIComponent(m[1])
      const pack = packagesByKey.get(pk)
      if (!pack || pack.deleted_at) {
        return json(res, 404, { error: 'not_found', message: 'package not found' })
      }
      const wantStorage = /include_storage=(1|true)/.test(String(req.url || ''))
      const body = wantStorage
        ? {
            ...pack,
            storage: [...storageById.values()].filter(
              (row) => row.package_key === pk && row.sync === 'linked',
            ),
          }
        : pack
      const raw = JSON.stringify(body)
      res.writeHead(200, {
        'Content-Type': 'application/vnd.open-app.package+json',
        'Content-Length': Buffer.byteLength(raw),
      })
      res.end(raw)
      return
    }
  }
  if (urlPath === '/v1/replica/import' && method === 'POST') {
    const body = await readBody(req)
    const rows = Array.isArray(body.storage) ? body.storage : []
    const packs = Array.isArray(body.packages) ? body.packages : []
    let packagesApplied = 0
    /** @type {{ package_key: string, error: string }[]} */
    const errors = []
    for (const raw of packs) {
      const r = applyIncomingPackage(raw)
      if (r.ok) packagesApplied += 1
      else errors.push({ package_key: String(raw?.package_key || ''), error: r.error })
    }
    if (packagesApplied > 0) persistPackages()
    if (packs.length > 0 && packagesApplied === 0 && rows.length === 0) {
      return json(res, 400, { ok: false, error: 'no packages imported', errors })
    }
    let applied = 0
    for (const raw of rows) {
      const pk = String(raw?.package_key || '').trim()
      const key = String(raw?.key || '').trim()
      if (!pk || !key) continue
      if (raw?.sync !== 'linked') continue
      const incoming = {
        package_key: pk,
        key,
        value: String(raw?.value ?? ''),
        updated_at: String(raw?.updated_at || new Date().toISOString()),
        deleted_at:
          raw?.deleted_at == null ? null : String(raw.deleted_at),
        sync: 'linked',
      }
      const id = storageRecordId(incoming)
      const prev = storageById.get(id)
      if (!prev || incoming.updated_at >= prev.updated_at) {
        storageById.set(id, incoming)
        applied += 1
      }
    }
    if (applied > 0) persistStorage()
    return json(res, 200, {
      ok: true,
      applied,
      packages_applied: packagesApplied,
      ...(errors.length ? { errors } : {}),
    })
  }
  return json(res, 404, { error: 'not_found' })
}

function cryptoRandom() {
  return randomBytes(16).toString('hex')
}

function controlHostAllowed(hostHeader) {
  const addr = controlServer.address()
  const listenPort = addr && typeof addr === 'object' ? addr.port : 0
  if (typeof hostHeader !== 'string' || !Number.isInteger(listenPort) || listenPort <= 0) {
    return false
  }
  const value = hostHeader.trim().toLowerCase()
  const expected = String(listenPort)
  return value === `127.0.0.1:${expected}` || value === `localhost:${expected}`
}

async function handleControl(req, res, urlPath) {
  if (!controlHostAllowed(req.headers.host)) {
    req.resume()
    return json(res, 403, { ok: false, error: 'forbidden' })
  }
  const method = (req.method || 'GET').toUpperCase()
  if (method === 'GET' && urlPath === '/control/status') {
    return json(res, 200, {
      ok: true,
      origin: peerWireOrigin(),
      https_origin: httpsOrigin,
      wire_origin: peerWireOrigin(),
      owner_token: identity.owner_token,
      anonymous_id: identity.anonymous_id,
      short_code: shortCode(identity.anonymous_id),
      display_name: displayName,
      running: true,
      exposed: true,
      peers: [],
      incoming_offers: [...offersById.values()],
      incoming_mine_claims: [...claimsById.values()],
      resolved_mine_claims: [],
      replica_port: replicaPort,
      control_port: controlPort,
    })
  }
  if (method === 'GET' && urlPath === '/control/health') {
    return json(res, 200, { ok: true, replica_port: replicaPort, control_port: controlPort })
  }
  // Retry / manual: Accept a pending mine-claim (auto-accept may have failed).
  if (method === 'POST' && urlPath === '/control/accept-mine-claim') {
    const body = await readBody(req)
    const claimId = String(body.claim_id || '').trim()
    const claim = claimsById.get(claimId)
    if (!claim) {
      return json(res, 404, { ok: false, error: 'claim expired or unknown' })
    }
    const accepted = await autoAcceptMineClaim(claim)
    if (!accepted.ok) {
      return json(res, 502, {
        ok: false,
        error: accepted.error || 'accept failed',
      })
    }
    return json(res, 200, { ok: true, claim_id: claimId })
  }

  // Owner Allow on this node after being scanned / receiving a pair-offer.
  if (method === 'POST' && urlPath === '/control/accept-pair') {
    const body = await readBody(req)
    const offerId = String(body.offer_id || '').trim()
    const offer = offersById.get(offerId)
    if (!offer) {
      return json(res, 404, { ok: false, error: 'offer expired or unknown' })
    }
    const initiator = String(offer.from_origin || '')
      .trim()
      .replace(/\/+$/, '')
    if (!initiator) {
      return json(res, 400, { ok: false, error: 'offer missing from_origin' })
    }
    const acceptPayload = {
      from_origin: peerWireOrigin(),
      owner_token: identity.owner_token,
      anonymous_id: identity.anonymous_id,
      short_code: shortCode(identity.anonymous_id),
    }
    let peerTok = ''
    let bondOrigin = initiator
    let dialFailed = false
    try {
      const acceptRes = await fetch(
        `${initiator}/v1/replica/pair-offers/${encodeURIComponent(offerId)}/accept`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(acceptPayload),
          signal: AbortSignal.timeout(8_000),
        },
      )
      const data = await acceptRes.json().catch(() => ({}))
      if (!acceptRes.ok) {
        // Keep offer so owner can retry Allow after the peer is reachable.
        return json(res, acceptRes.status >= 400 ? acceptRes.status : 502, {
          ok: false,
          error:
            (data && typeof data.error === 'string' && data.error) ||
            'peer accept failed',
        })
      }
      peerTok = String(data.owner_token || '').trim()
      bondOrigin = String(data.origin || initiator)
        .trim()
        .replace(/\/+$/, '') || initiator
    } catch (e) {
      if (!isUnreachablePeerError(e)) {
        return json(res, 502, {
          ok: false,
          error: e instanceof Error ? e.message : 'peer accept failed',
        })
      }
      dialFailed = true
    }
    if (dialFailed) {
      // Phone inbound closed (common on MIUI): stash decision; phone claims via poll.
      pruneDeferredPairDecisions()
      offersById.delete(offerId)
      deferredRejects.delete(offerId)
      deferredAccepts.set(offerId, {
        status: 'accepted',
        owner_token: identity.owner_token,
        from_origin: peerWireOrigin(),
        anonymous_id: identity.anonymous_id,
        short_code: shortCode(identity.anonymous_id),
        display_name: displayName,
        initiator,
        created_at: Date.now(),
      })
      return json(res, 200, {
        ok: true,
        deferred: true,
        offer_id: offerId,
        peer_origin: initiator,
      })
    }
    if (!peerTok) {
      return json(res, 502, { ok: false, error: 'accept missing owner_token' })
    }
    offersById.delete(offerId)
    const id = `rp_${cryptoRandom().slice(0, 12)}`
    pairs.set(id, { token: peerTok, peer_origin: bondOrigin })
    limits.pairedOrigins.add(bondOrigin)
    if (bondOrigin !== initiator) limits.pairedOrigins.add(initiator)
    return json(res, 200, { ok: true, offer_id: offerId, peer_origin: bondOrigin })
  }
  if (method === 'POST' && urlPath === '/control/reject-pair') {
    const body = await readBody(req)
    const offerId = String(body.offer_id || '').trim()
    if (!offerId) {
      return json(res, 400, { ok: false, error: 'offer_id required' })
    }
    offersById.delete(offerId)
    deferredAccepts.delete(offerId)
    deferredRejects.set(offerId, Date.now())
    return json(res, 200, { ok: true, offer_id: offerId })
  }
  if (method === 'POST' && urlPath === '/control/request-pair') {
    const body = await readBody(req)
    const peer = String(body.peer_origin || '')
      .trim()
      .replace(/\/+$/, '')
    if (!peer) {
      return json(res, 400, { ok: false, error: 'peer_origin required' })
    }
    const offerId = `po_${cryptoRandom().slice(0, 16)}`
    const code = String(randomInt(0, 1_000_000)).padStart(6, '0')
    outgoingById.set(offerId, {
      peerOrigin: peer,
      pairCode: code,
      createdAt: Date.now(),
    })
    try {
      const offerRes = await fetch(`${peer}/v1/replica/pair-offers`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          offer_id: offerId,
          from_origin: peerWireOrigin(),
          display_name: displayName,
          pair_code: code,
          anonymous_id: identity.anonymous_id,
          short_code: shortCode(identity.anonymous_id),
        }),
      })
      if (!offerRes.ok) {
        outgoingById.delete(offerId)
        const data = await offerRes.json().catch(() => ({}))
        return json(res, offerRes.status >= 400 ? offerRes.status : 502, {
          ok: false,
          error:
            (data && typeof data.error === 'string' && data.error) ||
            'deliver offer failed',
        })
      }
    } catch (e) {
      outgoingById.delete(offerId)
      return json(res, 502, {
        ok: false,
        error: e instanceof Error ? e.message : 'deliver offer failed',
      })
    }
    return json(res, 200, { ok: true, offer_id: offerId, pair_code: code })
  }
  return json(res, 404, { ok: false, error: 'not_found' })
}

function makeServer(handler) {
  return http.createServer(async (req, res) => {
    try {
      const u = new URL(req.url || '/', 'http://127.0.0.1')
      await handler(req, res, u.pathname)
    } catch (e) {
      json(res, 500, { error: e instanceof Error ? e.message : String(e) })
    }
  })
}

/** @type {number} */
let replicaPort = 0
/** @type {number} */
let controlPort = 0

const replicaServer = makeServer(handleReplica)
const controlServer = makeServer(handleControl)

const LISTEN_PORT_FILE = 'replica-listen-port.json'

/**
 * Sticky replica port across restarts (survives supervisor deleting worker-ready.json).
 * @param {string} root
 * @returns {number}
 */
function loadPreferredReplicaPort(root) {
  try {
    const raw = JSON.parse(
      fs.readFileSync(path.join(root, LISTEN_PORT_FILE), 'utf8'),
    )
    const p = Number(raw.replica_port)
    if (Number.isInteger(p) && p > 0 && p < 65536 && p !== 8787) return p
  } catch {
    /* */
  }
  return 0
}

/**
 * @param {string} root
 * @param {number} port
 */
function savePreferredReplicaPort(root, port) {
  const p = Number(port)
  if (!Number.isInteger(p) || p <= 0 || p >= 65536 || p === 8787) return
  fs.writeFileSync(
    path.join(root, LISTEN_PORT_FILE),
    `${JSON.stringify({ replica_port: p }, null, 2)}\n`,
    'utf8',
  )
}

/**
 * @param {import('node:http').Server} server
 * @param {string} host
 * @param {number} [preferredPort]
 */
function listenOn(server, host, preferredPort = 0) {
  return new Promise((resolve, reject) => {
    // A saved port is the origin phones already bonded to; silently switching to a
    // random port would strand them, so a busy saved port is a visible failure
    // (after a few short retries for a previous process still closing).
    const attempt = (port, retriesLeft) => {
      const onErr = (err) => {
        server.removeListener('error', onErr)
        if (port > 0 && err && err.code === 'EADDRINUSE' && retriesLeft > 0) {
          setTimeout(() => attempt(port, retriesLeft - 1), 250)
          return
        }
        if (port > 0 && err && (err.code === 'EADDRINUSE' || err.code === 'EACCES')) {
          reject(
            new Error(
              `replica port ${port} unavailable (${err.code}); free it or remove ${LISTEN_PORT_FILE} to pick a new one`,
            ),
          )
          return
        }
        reject(err)
      }
      server.once('error', onErr)
      server.listen(port, host, () => {
        server.removeListener('error', onErr)
        const addr = server.address()
        if (!addr || typeof addr === 'string') {
          server.close()
          return reject(new Error('bind failed'))
        }
        if (addr.port === 8787) {
          server.close(() => {
            if (port === 0) attempt(0, 0)
            else reject(new Error('refusing port 8787'))
          })
          return
        }
        resolve(addr.port)
      })
    }
    const preferred =
      Number.isInteger(preferredPort) && preferredPort > 0 ? preferredPort : 0
    attempt(preferred, preferred > 0 ? 6 : 0)
  })
}

const readyPath = path.join(dataRoot, 'worker-ready.json')

;(async () => {
  if (bindLan && !advertiseHost) {
    throw new Error(
      'SEPZOK_SAAS_BIND_LAN=1 requires SEPZOK_SAAS_ADVERTISE_HOST (LAN IPv4)',
    )
  }
  phoneHostRegistry = await createPhoneHostRegistry()
  const replicaHost = bindLan ? '0.0.0.0' : '127.0.0.1'
  // Control stays loopback — only replica needs to be phone-reachable.
  const preferredReplica = loadPreferredReplicaPort(dataRoot)
  replicaPort = await listenOn(replicaServer, replicaHost, preferredReplica)
  savePreferredReplicaPort(dataRoot, replicaPort)
  controlPort = await listenOn(controlServer, '127.0.0.1')
  if (advertiseHost) {
    wireOrigin = `http://${advertiseHost}:${replicaPort}`
  } else if (advertiseLoopback) {
    wireOrigin = `http://127.0.0.1:${replicaPort}`
  }
  const ready = {
    ok: true,
    anonymous_id: identity.anonymous_id,
    owner_token: identity.owner_token,
    https_origin: httpsOrigin,
    wire_origin: peerWireOrigin(),
    replica_port: replicaPort,
    control_port: controlPort,
    control: `http://127.0.0.1:${controlPort}`,
    replica: bindLan
      ? `http://${advertiseHost || '0.0.0.0'}:${replicaPort}`
      : `http://127.0.0.1:${replicaPort}`,
    bind_lan: bindLan,
  }
  fs.writeFileSync(readyPath, `${JSON.stringify(ready, null, 2)}\n`, 'utf8')
  process.stdout.write(`READY ${JSON.stringify(ready)}\n`)
})().catch((e) => fail(e instanceof Error ? e.message : String(e)))

function shutdown() {
  try {
    fs.unlinkSync(readyPath)
  } catch {
    /* */
  }
  releaseWorkerLock(heldLock)
  heldLock = null
  replicaServer.close()
  controlServer.close()
  process.exit(0)
}
process.on('SIGTERM', shutdown)
process.on('SIGINT', shutdown)
process.on('exit', () => {
  releaseWorkerLock(heldLock)
  heldLock = null
})
