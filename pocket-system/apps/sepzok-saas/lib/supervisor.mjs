/**
 * SaaS supervisor — single process table in services.json.
 * CLI and DSH plugin must both call this module (no private ChildProcess table).
 */
import { spawn } from 'node:child_process'
import { randomInt } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  assertDataRootAllowed,
  assertSaasHomeAllowed,
  resolveSaasHome,
} from './home.mjs'
import { identityPath, loadOrCreateIdentity } from './identity.mjs'
import { assertCodeSafe, buildConnectionCode } from './connectionCode.mjs'
import {
  dialableLanWireOrigin,
  isLocalSepzokDevOrigin,
  resolveLanAdvertiseForLocalOrigin,
} from './lanHost.mjs'
import {
  clearStaleWorkerLock,
  pidAlive,
  readLockPid,
  terminatePid,
  workerLockPath,
} from './workerLock.mjs'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const WORKER = path.join(__dirname, 'worker.mjs')
const MANIFEST = 'services.json'
const NAME_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

/**
 * @typedef {{
 *   name: string,
 *   dataRoot: string,
 *   httpsOrigin: string,
 *   spaceId: string | null,
 *   pid: number | null,
 *   replicaPort: number | null,
 *   controlPort: number | null,
 *   lastError: string | null,
 * }} ServiceRow
 */

/**
 * @param {unknown} raw
 * @returns {ServiceRow | null}
 */
function normalizeServiceRow(raw) {
  if (!raw || typeof raw !== 'object') return null
  const o = /** @type {Record<string, unknown>} */ (raw)
  const name = String(o.name || '').trim()
  if (!name) return null
  const spaceRaw = o.spaceId
  const spaceId =
    typeof spaceRaw === 'string' && spaceRaw.trim() ? spaceRaw.trim() : null
  return {
    name,
    dataRoot: String(o.dataRoot || ''),
    httpsOrigin: String(o.httpsOrigin || ''),
    spaceId,
    pid: typeof o.pid === 'number' ? o.pid : null,
    replicaPort: typeof o.replicaPort === 'number' ? o.replicaPort : null,
    controlPort: typeof o.controlPort === 'number' ? o.controlPort : null,
    lastError: typeof o.lastError === 'string' ? o.lastError : null,
  }
}

/**
 * Stable slug for space-bound services (NAME_RE).
 * @param {string} spaceId
 * @param {string} [title]
 */
export function slugFromSpace(spaceId, title) {
  const seed = String(title || spaceId || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40)
  if (seed && NAME_RE.test(seed)) return seed
  const hex = String(spaceId || '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')
    .slice(0, 12)
  const fallback = `space-${hex || 'node'}`
  return NAME_RE.test(fallback) ? fallback : 'space-node'
}

/**
 * @param {{ env?: NodeJS.ProcessEnv, home?: string, platform?: NodeJS.Platform }} [opts]
 */
export function resolveHomeOrThrow(opts = {}) {
  const env = opts.env || process.env
  const home = opts.home
  const platform = opts.platform || process.platform
  const saasHome = resolveSaasHome(env, home, platform)
  const check = assertSaasHomeAllowed(saasHome, env, home)
  if (!check.ok) throw new Error(check.error)
  return check.home
}

/**
 * @param {string} saasHome
 */
function manifestPath(saasHome) {
  return path.join(saasHome, MANIFEST)
}

/**
 * @param {string} saasHome
 * @returns {{ services: ServiceRow[] }}
 */
export function readManifest(saasHome) {
  const file = manifestPath(saasHome)
  if (!fs.existsSync(file)) return { services: [] }
  const raw = JSON.parse(fs.readFileSync(file, 'utf8'))
  const services = Array.isArray(raw.services) ? raw.services : []
  /** @type {ServiceRow[]} */
  const out = []
  for (const item of services) {
    const row = normalizeServiceRow(item)
    if (row) out.push(row)
  }
  return { services: out }
}

/**
 * @param {string} saasHome
 * @param {{ services: ServiceRow[] }} manifest
 */
function writeManifest(saasHome, manifest) {
  fs.mkdirSync(saasHome, { recursive: true })
  fs.writeFileSync(
    manifestPath(saasHome),
    `${JSON.stringify(manifest, null, 2)}\n`,
    'utf8',
  )
}

/**
 * @param {string} name
 */
export function validateServiceName(name) {
  const n = String(name || '').trim()
  if (!NAME_RE.test(n)) {
    return {
      ok: false,
      error: '名字只使用小写字母、数字和连字符',
    }
  }
  return { ok: true, name: n }
}

/**
 * @param {string} origin
 */
export function validateHttpsOrigin(origin) {
  const o = String(origin || '')
    .trim()
    .replace(/\/+$/, '')
  if (!o.startsWith('https://')) {
    return { ok: false, error: 'https 地址须以 https:// 开头' }
  }
  if (o.startsWith('http://')) {
    return { ok: false, error: '拒绝 http:// origin' }
  }
  return { ok: true, origin: o }
}

async function controlHealth(controlPort) {
  if (!controlPort) return false
  try {
    const r = await fetch(`http://127.0.0.1:${controlPort}/control/health`, {
      signal: AbortSignal.timeout(2000),
    })
    if (!r.ok) return false
    const body = await r.json()
    return body && body.ok !== false
  } catch {
    return false
  }
}

/**
 * @param {ServiceRow} row
 */
export async function classifyStatus(row) {
  if (!row.pid || !pidAlive(row.pid)) {
    if (row.lastError) return { status: 'start_failed', labelZh: '启动失败', labelEn: 'Start failed' }
    return { status: 'stopped', labelZh: '已停止', labelEn: 'Stopped' }
  }
  const ok = await controlHealth(row.controlPort)
  if (!ok) {
    return { status: 'start_failed', labelZh: '启动失败', labelEn: 'Start failed', pidAlive: true }
  }
  return { status: 'running', labelZh: '运行中', labelEn: 'Running' }
}

/**
 * @param {{
 *   name: string,
 *   httpsOrigin: string,
 *   spaceId?: string | null,
 *   env?: NodeJS.ProcessEnv,
 *   home?: string,
 * }} opts
 */
export function createService(opts) {
  const nameCheck = validateServiceName(opts.name)
  if (!nameCheck.ok) throw new Error(nameCheck.error)
  const originCheck = validateHttpsOrigin(opts.httpsOrigin)
  if (!originCheck.ok) throw new Error(originCheck.error)
  const saasHome = resolveHomeOrThrow(opts)
  const dataRoot = path.join(saasHome, 'services', nameCheck.name)
  const dataCheck = assertDataRootAllowed(dataRoot, opts.env || process.env, opts.home)
  if (!dataCheck.ok) throw new Error(dataCheck.error)

  const manifest = readManifest(saasHome)
  if (manifest.services.some((s) => s.name === nameCheck.name)) {
    throw new Error(`服务名已存在：${nameCheck.name}`)
  }
  const clashOrigin = manifest.services.find((s) => s.httpsOrigin === originCheck.origin)
  if (clashOrigin) {
    throw new Error(`https 地址与「${clashOrigin.name}」冲突`)
  }
  const clashRoot = manifest.services.find((s) => s.dataRoot === dataRoot)
  if (clashRoot) {
    throw new Error(`数据目录与「${clashRoot.name}」冲突`)
  }

  const spaceId =
    typeof opts.spaceId === 'string' && opts.spaceId.trim()
      ? opts.spaceId.trim()
      : null
  if (spaceId) {
    const clashSpace = manifest.services.find((s) => s.spaceId === spaceId)
    if (clashSpace) {
      throw new Error(`空间已绑定节点「${clashSpace.name}」`)
    }
  }

  fs.mkdirSync(dataRoot, { recursive: true })
  /** @type {ServiceRow} */
  const row = {
    name: nameCheck.name,
    dataRoot,
    httpsOrigin: originCheck.origin,
    spaceId,
    pid: null,
    replicaPort: null,
    controlPort: null,
    lastError: null,
  }
  manifest.services.push(row)
  writeManifest(saasHome, manifest)
  return row
}

/**
 * Idempotent: one service per spaceId.
 * @param {{
 *   spaceId: string,
 *   httpsOrigin: string,
 *   title?: string,
 *   env?: NodeJS.ProcessEnv,
 *   home?: string,
 * }} opts
 */
export function ensureSpaceService(opts) {
  const spaceId = String(opts.spaceId || '').trim()
  if (!spaceId) throw new Error('缺少 spaceId')
  const originCheck = validateHttpsOrigin(opts.httpsOrigin)
  if (!originCheck.ok) throw new Error(originCheck.error)
  const saasHome = resolveHomeOrThrow(opts)
  const manifest = readManifest(saasHome)
  const existing = manifest.services.find((s) => s.spaceId === spaceId)
  if (existing) {
    if (existing.httpsOrigin !== originCheck.origin) {
      const clashOrigin = manifest.services.find(
        (s) => s.httpsOrigin === originCheck.origin && s.name !== existing.name,
      )
      if (clashOrigin) {
        throw new Error(`https 地址与「${clashOrigin.name}」冲突`)
      }
      existing.httpsOrigin = originCheck.origin
      writeManifest(saasHome, manifest)
    }
    return { ...existing, created: false }
  }

  let base = slugFromSpace(spaceId, opts.title)
  let name = base
  let n = 2
  while (manifest.services.some((s) => s.name === name)) {
    name = `${base}-${n}`
    n += 1
    if (n > 99) throw new Error('无法分配节点名')
  }
  const row = createService({
    name,
    httpsOrigin: originCheck.origin,
    spaceId,
    env: opts.env,
    home: opts.home,
  })
  return { ...row, created: true }
}

/**
 * @param {{ spaceId: string, env?: NodeJS.ProcessEnv, home?: string }} opts
 */
export function findServiceBySpace(opts) {
  const spaceId = String(opts.spaceId || '').trim()
  if (!spaceId) return null
  const saasHome = resolveHomeOrThrow(opts)
  return readManifest(saasHome).services.find((s) => s.spaceId === spaceId) || null
}

/**
 * Wait for worker READY / worker-ready.json
 * @param {string} dataRoot
 * @param {number} timeoutMs
 */
async function waitReady(dataRoot, timeoutMs = 30_000) {
  const file = path.join(dataRoot, 'worker-ready.json')
  const start = Date.now()
  while (Date.now() - start < timeoutMs) {
    if (fs.existsSync(file)) {
      try {
        const raw = JSON.parse(fs.readFileSync(file, 'utf8'))
        if (raw.ok && raw.replica_port && raw.control_port) return raw
      } catch {
        /* */
      }
    }
    await new Promise((r) => setTimeout(r, 100))
  }
  throw new Error('工作进程启动超时')
}

/**
 * @param {{ name: string, env?: NodeJS.ProcessEnv, home?: string }} opts
 */
/**
 * Read worker-ready.json if present.
 * @param {string} dataRoot
 * @returns {{ replica_port?: number, control_port?: number } | null}
 */
function readReadyFile(dataRoot) {
  try {
    const raw = JSON.parse(
      fs.readFileSync(path.join(dataRoot, 'worker-ready.json'), 'utf8'),
    )
    if (!raw || typeof raw !== 'object') return null
    return raw
  } catch {
    return null
  }
}

/**
 * If a live lock holder already serves this dataRoot, adopt into the row.
 * Unhealthy holders are terminated so a fresh worker can claim the lock.
 * @param {ServiceRow} row
 * @returns {Promise<{ adopted: true, row: ServiceRow } | { adopted: false }>}
 */
async function reconcileDataRootLock(row) {
  clearStaleWorkerLock(row.dataRoot)
  const lockFile = workerLockPath(row.dataRoot)
  const lockPid = readLockPid(lockFile)
  if (!lockPid || !pidAlive(lockPid)) {
    clearStaleWorkerLock(row.dataRoot)
    return { adopted: false }
  }

  const ready = readReadyFile(row.dataRoot)
  const controlPort =
    (ready && Number(ready.control_port)) || row.controlPort || null
  const replicaPort =
    (ready && Number(ready.replica_port)) || row.replicaPort || null
  const healthy = await controlHealth(controlPort)
  if (healthy && controlPort && replicaPort) {
    row.pid = lockPid
    row.controlPort = Number(controlPort)
    row.replicaPort = Number(replicaPort)
    row.lastError = null
    return { adopted: true, row }
  }

  await terminatePid(lockPid)
  clearStaleWorkerLock(row.dataRoot)
  try {
    fs.unlinkSync(path.join(row.dataRoot, 'worker-ready.json'))
  } catch {
    /* */
  }
  return { adopted: false }
}

export async function startService(opts) {
  const saasHome = resolveHomeOrThrow(opts)
  const manifest = readManifest(saasHome)
  const idx = manifest.services.findIndex((s) => s.name === opts.name)
  if (idx < 0) throw new Error(`没有服务：${opts.name}`)
  const row = manifest.services[idx]

  if (row.pid && pidAlive(row.pid)) {
    const healthy = await controlHealth(row.controlPort)
    if (healthy) {
      return { ...row, reused: true }
    }
    await terminatePid(row.pid)
    clearStaleWorkerLock(row.dataRoot)
  }

  const reconciled = await reconcileDataRootLock(row)
  if (reconciled.adopted) {
    manifest.services[idx] = reconciled.row
    writeManifest(saasHome, manifest)
    return { ...reconciled.row, reused: true }
  }

  try {
    fs.unlinkSync(path.join(row.dataRoot, 'worker-ready.json'))
  } catch {
    /* */
  }

  const sessionDataUrl = String(
    (opts.env && opts.env.RECORD_STORE_URL) ||
      process.env.RECORD_STORE_URL ||
      'http://127.0.0.1:4531',
  )
    .trim()
    .replace(/\/+$/, '')
  /** @type {Record<string, string>} */
  const workerEnv = {
    ...process.env,
    ...(opts.env || {}),
    SEPZOK_SAAS_DATA: row.dataRoot,
    SEPZOK_SAAS_HTTPS_ORIGIN: row.httpsOrigin,
    SEPZOK_SAAS_NAME: row.name,
  }
  if (opts.advertiseHost) {
    workerEnv.SEPZOK_SAAS_ADVERTISE_HOST = String(opts.advertiseHost).trim()
  }
  if (row.spaceId) {
    workerEnv.SEPZOK_DSH_SPACE_ID = row.spaceId
    workerEnv.RECORD_STORE_URL = sessionDataUrl
  }
  // Local placeholder HTTPS has no public DNS — phone QR needs LAN wire_origin.
  const lanHost = resolveLanAdvertiseForLocalOrigin(row.httpsOrigin, workerEnv)
  if (lanHost) {
    workerEnv.SEPZOK_SAAS_BIND_LAN = '1'
    workerEnv.SEPZOK_SAAS_ADVERTISE_HOST = lanHost
  }
  const child = spawn(process.execPath, [WORKER], {
    env: workerEnv,
    stdio: ['ignore', 'pipe', 'pipe'],
    detached: true,
  })
  child.unref()
  let stderr = ''
  child.stderr?.on('data', (d) => {
    stderr += String(d)
  })

  try {
    const ready = await waitReady(row.dataRoot)
    if (Number(ready.replica_port) === 8787 || Number(ready.control_port) === 8787) {
      try {
        process.kill(child.pid, 'SIGTERM')
      } catch {
        /* */
      }
      throw new Error('工作进程不得占用 8787')
    }
    row.pid = child.pid
    row.replicaPort = Number(ready.replica_port)
    row.controlPort = Number(ready.control_port)
    row.lastError = null
    manifest.services[idx] = row
    writeManifest(saasHome, manifest)
    return { ...row, reused: false }
  } catch (e) {
    row.pid = null
    row.replicaPort = null
    row.controlPort = null
    row.lastError = e instanceof Error ? e.message : String(e)
    if (stderr) row.lastError += `；${stderr.slice(-200)}`
    manifest.services[idx] = row
    writeManifest(saasHome, manifest)
    if (child.pid) await terminatePid(child.pid)
    clearStaleWorkerLock(row.dataRoot)
    throw e
  }
}

/**
 * @param {{ name: string, env?: NodeJS.ProcessEnv, home?: string }} opts
 */
export async function stopService(opts) {
  const saasHome = resolveHomeOrThrow(opts)
  const manifest = readManifest(saasHome)
  const idx = manifest.services.findIndex((s) => s.name === opts.name)
  if (idx < 0) throw new Error(`没有服务：${opts.name}`)
  const row = manifest.services[idx]
  const lockPid = readLockPid(workerLockPath(row.dataRoot))
  const targets = new Set()
  if (row.pid && pidAlive(row.pid)) targets.add(row.pid)
  if (lockPid && pidAlive(lockPid)) targets.add(lockPid)
  for (const pid of targets) {
    await terminatePid(pid)
  }
  row.pid = null
  row.replicaPort = null
  row.controlPort = null
  row.lastError = null
  clearStaleWorkerLock(row.dataRoot)
  try {
    fs.unlinkSync(path.join(row.dataRoot, 'worker-ready.json'))
  } catch {
    /* */
  }
  manifest.services[idx] = row
  writeManifest(saasHome, manifest)
  return row
}

/**
 * @param {{ env?: NodeJS.ProcessEnv, home?: string }} [opts]
 */
export function listServices(opts = {}) {
  const saasHome = resolveHomeOrThrow(opts)
  return readManifest(saasHome).services
}

/**
 * Stop if needed, drop from manifest, remove dataRoot (e2e / lab cleanup).
 * @param {{ name: string, env?: NodeJS.ProcessEnv, home?: string }} opts
 */
export async function removeService(opts) {
  const saasHome = resolveHomeOrThrow(opts)
  const manifest = readManifest(saasHome)
  const idx = manifest.services.findIndex((s) => s.name === opts.name)
  if (idx < 0) throw new Error(`没有服务：${opts.name}`)
  const row = manifest.services[idx]
  const lockPid = readLockPid(workerLockPath(row.dataRoot))
  const targets = new Set()
  if (row.pid && pidAlive(row.pid)) targets.add(row.pid)
  if (lockPid && pidAlive(lockPid)) targets.add(lockPid)
  for (const pid of targets) {
    await terminatePid(pid)
  }
  manifest.services.splice(idx, 1)
  writeManifest(saasHome, manifest)
  try {
    fs.rmSync(row.dataRoot, { recursive: true, force: true })
  } catch {
    /* */
  }
  return { name: row.name, removed: true }
}

/**
 * Connection code only after replica is listening and identity is on disk.
 * @param {{ name: string, env?: NodeJS.ProcessEnv, home?: string }} opts
 */
export async function connectionCode(opts) {
  const saasHome = resolveHomeOrThrow(opts)
  const manifest = readManifest(saasHome)
  const row = manifest.services.find((s) => s.name === opts.name)
  if (!row) throw new Error(`没有服务：${opts.name}`)
  if (!row.pid || !pidAlive(row.pid) || !row.replicaPort) {
    throw new Error('服务未监听，请先启动')
  }
  const healthy = await controlHealth(row.controlPort)
  if (!healthy) throw new Error('控制口无应答，请先启动')

  // Probe replica HTTP
  const v1 = await fetch(`http://127.0.0.1:${row.replicaPort}/v1`, {
    signal: AbortSignal.timeout(3000),
  })
  if (!v1.ok) throw new Error('副本 HTTP 无应答')
  const body = await v1.json()
  if (body?.protocol !== 'open-app') throw new Error('副本合同不符')

  if (!fs.existsSync(identityPath(row.dataRoot))) {
    throw new Error('identity.json 未落盘')
  }
  const identity = loadOrCreateIdentity(row.dataRoot)
  const dialOrigin = resolveDialOriginForCode(row)
  const code = buildConnectionCode({
    origin: dialOrigin,
    anonymousId: identity.anonymous_id,
    name: row.name,
  })
  assertCodeSafe(code, identity.owner_token)
  return {
    code,
    anonymousId: identity.anonymous_id,
    httpsOrigin: row.httpsOrigin,
    origin: dialOrigin,
  }
}

/**
 * Prefer LAN wire_origin from worker-ready; hosted keeps httpsOrigin.
 * @param {ServiceRow} row
 */
function resolveDialOriginForCode(row) {
  const readyPath = path.join(row.dataRoot, 'worker-ready.json')
  if (fs.existsSync(readyPath)) {
    try {
      const ready = JSON.parse(fs.readFileSync(readyPath, 'utf8'))
      const lan = dialableLanWireOrigin(ready?.wire_origin)
      if (lan) return lan
    } catch {
      /* fall through */
    }
  }
  if (isLocalSepzokDevOrigin(row.httpsOrigin)) {
    throw new Error(
      '本机节点未通告局域网地址，请停止后重新启动再出示连接码',
    )
  }
  return row.httpsOrigin
}

/**
 * Strip secrets from worker control status offers (never return owner_token).
 * @param {unknown} raw
 */
function sanitizeOffer(raw) {
  if (!raw || typeof raw !== 'object') return null
  const o = /** @type {Record<string, unknown>} */ (raw)
  const offerId = String(o.offer_id || '').trim()
  const pairCode = String(o.pair_code || '').trim()
  if (!offerId || !pairCode) return null
  return {
    offer_id: offerId,
    from_origin: String(o.from_origin || '').trim(),
    display_name: String(o.display_name || '').trim(),
    pair_code: pairCode,
    short_code: String(o.short_code || '').trim(),
    anonymous_id: String(o.anonymous_id || '').trim(),
    created_at: typeof o.created_at === 'number' ? o.created_at : undefined,
  }
}

/**
 * @param {{ name: string, env?: NodeJS.ProcessEnv, home?: string }} opts
 */
async function requireRunningControl(opts) {
  const saasHome = resolveHomeOrThrow(opts)
  const manifest = readManifest(saasHome)
  const row = manifest.services.find((s) => s.name === opts.name)
  if (!row) throw new Error(`没有服务：${opts.name}`)
  if (!row.pid || !pidAlive(row.pid) || !row.controlPort) {
    throw new Error('服务未运行')
  }
  const healthy = await controlHealth(row.controlPort)
  if (!healthy) throw new Error('控制口无应答')
  return row
}

/**
 * Owner inbox for a running node (pair offers waiting for Allow).
 * @param {{ name: string, env?: NodeJS.ProcessEnv, home?: string }} opts
 */
export async function servicePairInbox(opts) {
  const row = await requireRunningControl(opts)
  const res = await fetch(`http://127.0.0.1:${row.controlPort}/control/status`, {
    signal: AbortSignal.timeout(5000),
  })
  if (!res.ok) throw new Error(`控制口状态 HTTP ${res.status}`)
  const body = await res.json()
  const raw = Array.isArray(body.incoming_offers) ? body.incoming_offers : []
  const offers = []
  for (const item of raw) {
    const clean = sanitizeOffer(item)
    if (clean) offers.push(clean)
  }
  return {
    name: row.name,
    httpsOrigin: row.httpsOrigin,
    offers,
  }
}

/**
 * @param {{ name: string, offerId: string, env?: NodeJS.ProcessEnv, home?: string }} opts
 */
export async function acceptServicePair(opts) {
  const row = await requireRunningControl(opts)
  const offerId = String(opts.offerId || '').trim()
  if (!offerId) throw new Error('缺少 offer_id')
  const res = await fetch(
    `http://127.0.0.1:${row.controlPort}/control/accept-pair`,
    {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ offer_id: offerId }),
      signal: AbortSignal.timeout(20_000),
    },
  )
  const body = await res.json().catch(() => ({}))
  if (!res.ok) {
    throw new Error(
      (body && typeof body.error === 'string' && body.error) ||
        `允许配对失败 HTTP ${res.status}`,
    )
  }
  return { ok: true, name: row.name, offer_id: offerId, ...body }
}

/**
 * @param {{ name: string, offerId: string, env?: NodeJS.ProcessEnv, home?: string }} opts
 */
export async function rejectServicePair(opts) {
  const row = await requireRunningControl(opts)
  const offerId = String(opts.offerId || '').trim()
  if (!offerId) throw new Error('缺少 offer_id')
  const res = await fetch(
    `http://127.0.0.1:${row.controlPort}/control/reject-pair`,
    {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ offer_id: offerId }),
      signal: AbortSignal.timeout(10_000),
    },
  )
  const body = await res.json().catch(() => ({}))
  if (!res.ok) {
    throw new Error(
      (body && typeof body.error === 'string' && body.error) ||
        `拒绝配对失败 HTTP ${res.status}`,
    )
  }
  return { ok: true, name: row.name, offer_id: offerId }
}

/**
 * DEV / e2e: post a pair-offer onto the worker replica (scanned-node side).
 * @param {{
 *   name: string,
 *   offerId?: string,
 *   fromOrigin: string,
 *   pairCode?: string,
 *   displayName?: string,
 *   env?: NodeJS.ProcessEnv,
 *   home?: string,
 * }} opts
 */
export async function injectServicePairOffer(opts) {
  const row = await requireRunningControl(opts)
  if (!row.replicaPort) throw new Error('副本口未就绪')
  const offerId =
    String(opts.offerId || '').trim() ||
    `po_e2e_${Date.now().toString(36)}`
  const pairCode =
    String(opts.pairCode || '').trim() ||
    String(randomInt(0, 1_000_000)).padStart(6, '0')
  const from = String(opts.fromOrigin || '')
    .trim()
    .replace(/\/+$/, '')
  if (!from) throw new Error('缺少 from_origin')
  const res = await fetch(
    `http://127.0.0.1:${row.replicaPort}/v1/replica/pair-offers`,
    {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        offer_id: offerId,
        from_origin: from,
        pair_code: pairCode,
        display_name: String(opts.displayName || 'e2e-peer'),
        short_code: 'E2E',
      }),
      signal: AbortSignal.timeout(10_000),
    },
  )
  const body = await res.json().catch(() => ({}))
  if (!res.ok) {
    throw new Error(
      (body && typeof body.error === 'string' && body.error) ||
        `注入配对请求失败 HTTP ${res.status}`,
    )
  }
  return { ok: true, offer_id: offerId, pair_code: pairCode, name: row.name }
}

/**
 * @param {{ spaceId: string, env?: NodeJS.ProcessEnv, home?: string }} opts
 */
export async function startServiceBySpace(opts) {
  const row = findServiceBySpace(opts)
  if (!row) throw new Error(`空间未绑定节点：${opts.spaceId}`)
  return startService({
    name: row.name,
    env: opts.env,
    home: opts.home,
    advertiseHost: opts.advertiseHost,
  })
}

/**
 * @param {{ spaceId: string, env?: NodeJS.ProcessEnv, home?: string }} opts
 */
export async function stopServiceBySpace(opts) {
  const row = findServiceBySpace(opts)
  if (!row) throw new Error(`空间未绑定节点：${opts.spaceId}`)
  return stopService({ name: row.name, env: opts.env, home: opts.home })
}

/**
 * @param {{ spaceId: string, env?: NodeJS.ProcessEnv, home?: string }} opts
 */
export async function connectionCodeBySpace(opts) {
  const row = findServiceBySpace(opts)
  if (!row) throw new Error(`空间未绑定节点：${opts.spaceId}`)
  return connectionCode({ name: row.name, env: opts.env, home: opts.home })
}

export { MANIFEST, NAME_RE, WORKER }
