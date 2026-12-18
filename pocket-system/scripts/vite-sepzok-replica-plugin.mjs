/**
 * Web replica owner for Vite: start SepzokStoreHeadless against the shared
 * sepzok-data root and proxy /__sepzok_replica/* to its control HTTP.
 *
 * Product (Darwin): SEPZOK_DATA_DIR + stable SEPZOK_PREFS_SUITE.
 * Set SEPZOK_REPLICA_OWNER=0 to skip. Non-Darwin: ok endpoint reports unavailable.
 */
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import http from 'node:http'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { resolvePocketDataDir } from './lib/sepzok-data-dir.mjs'
import { PRODUCT_REPLICA_PREFS_SUITE } from './lib/sepzok-replica-owner-env.mjs'

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const PRODUCT_PREFS_SUITE = PRODUCT_REPLICA_PREFS_SUITE
const LOCK_NAME = 'replica-owner.lock'
const OWNER_META = 'replica-owner.json'

/** @type {{ control: string, origin: string, ownerToken: string, child: import('node:child_process').ChildProcess | null, lockPath: string | null, dispose: () => void } | null} */
let ownerState = null

function sendJson(res, status, body) {
  res.statusCode = status
  res.setHeader('Content-Type', 'application/json')
  res.end(JSON.stringify(body))
}

/** @param {string} path */
function isAllowedPeerGetJsonPath(path) {
  if (path === '/v1' || path === '/v1/space-menus') return true
  const prefix = '/v1/space-open/'
  if (!path.startsWith(prefix)) return false
  const rest = path.slice(prefix.length)
  return rest.length > 0 && !rest.includes('/') && !rest.includes('?')
}

function sameSite(req) {
  const origin = req.headers.origin
  if (!origin) return true
  const host = req.headers.host
  if (!host) return false
  try {
    return new URL(origin).host === host
  } catch {
    return false
  }
}

function readJson(req) {
  return new Promise((resolve, reject) => {
    const chunks = []
    req.on('data', (c) => chunks.push(c))
    req.on('end', () => {
      try {
        const raw = Buffer.concat(chunks).toString('utf8')
        resolve(raw ? JSON.parse(raw) : {})
      } catch (err) {
        reject(err)
      }
    })
    req.on('error', reject)
  })
}

function proxyControl(controlBase, method, controlPath, bodyObj) {
  const url = new URL(controlPath, controlBase)
  const body =
    bodyObj == null || method === 'GET' ? null : JSON.stringify(bodyObj)
  return new Promise((resolve, reject) => {
    const req = http.request(
      url,
      {
        method,
        headers: body
          ? {
              'Content-Type': 'application/json',
              'Content-Length': Buffer.byteLength(body),
            }
          : undefined,
      },
      (res) => {
        const chunks = []
        res.on('data', (c) => chunks.push(c))
        res.on('end', () => {
          const raw = Buffer.concat(chunks).toString('utf8')
          let parsed = {}
          try {
            parsed = raw ? JSON.parse(raw) : {}
          } catch {
            parsed = { ok: false, error: 'invalid control json' }
          }
          resolve({ status: res.statusCode || 502, body: parsed })
        })
      },
    )
    req.on('error', reject)
    if (body) req.write(body)
    req.end()
  })
}

/** Same SPA method → headless control route table as the Swift/Kotlin proxies. */
const CONTROL_PASSTHROUGH = {
  setDiscoverChannels: '/control/set-discover-channels',
  alignNow: '/control/align',
  peerCatalog: '/control/peer-catalog',
  pullPackage: '/control/pull-package',
  pushPackage: '/control/push-package',
  invokeAction: '/control/invoke-action',
  hostCapabilities: '/control/host-capabilities',
  hostRpc: '/control/host-rpc',
  hostSession: '/control/host-session',
  setMinePeer: '/control/set-mine-peer',
  setHostShare: '/control/set-host-share',
  getHostShare: '/control/get-host-share',
  grantLinkedStorage: '/control/grant-linked-storage',
  setStorage: '/control/storage/set',
}

/**
 * Map SPA openAppReplicaRpc methods onto headless /control/*.
 * @param {string} method
 * @param {Record<string, unknown> | null} body
 */
async function rpcViaControl(method, body) {
  if (!ownerState?.control) {
    return {
      ok: false,
      status: 503,
      error: 'replica owner unavailable',
      body: { error: 'replica owner unavailable' },
    }
  }
  const control = ownerState.control
  const m = String(method || '').trim()
  try {
    if (m === 'available' || m === 'status' || m === 'start' || m === 'startListen') {
      const r = await proxyControl(control, 'GET', '/control/status', null)
      const b = r.body && typeof r.body === 'object' ? r.body : {}
      return {
        ok: r.status >= 200 && r.status < 300 && b.ok !== false,
        status: r.status,
        body: {
          ...b,
          running: true,
          exposed: Boolean(b.exposed),
          origin: String(b.origin || ownerState.origin || ''),
          display_name: String(b.display_name || ''),
          anonymous_id: String(b.anonymous_id || ''),
          short_code: String(b.short_code || ''),
          peers: Array.isArray(b.peers) ? b.peers : [],
          incoming_offers: Array.isArray(b.incoming_offers)
            ? b.incoming_offers
            : [],
          incoming_mine_claims: Array.isArray(b.incoming_mine_claims)
            ? b.incoming_mine_claims
            : [],
          resolved_mine_claims: Array.isArray(b.resolved_mine_claims)
            ? b.resolved_mine_claims
            : [],
        },
      }
    }
    if (m === 'setExposed') {
      const r = await proxyControl(control, 'POST', '/control/set-exposed', body)
      if (r.status >= 300 || r.body?.ok === false) {
        return {
          ok: false,
          status: r.status,
          error: String(r.body?.error || 'setExposed failed'),
          body: r.body,
        }
      }
      return rpcViaControl('status', null)
    }
    if (m === 'setDiscoverTransport') {
      const r = await proxyControl(
        control,
        'POST',
        '/control/set-discover-transport',
        body,
      )
      if (r.status >= 300 || r.body?.ok === false) {
        return {
          ok: false,
          status: r.status,
          error: String(r.body?.error || 'setDiscoverTransport failed'),
          body: r.body,
        }
      }
      return rpcViaControl('status', null)
    }
    if (m === 'requestPair') {
      const r = await proxyControl(control, 'POST', '/control/request-pair', body)
      return { ok: r.status < 300 && r.body?.ok !== false, status: r.status, body: r.body }
    }
    if (m === 'connect') {
      const r = await proxyControl(control, 'POST', '/control/connect', body)
      return { ok: r.status < 300 && r.body?.ok !== false, status: r.status, body: r.body }
    }
    if (m === 'acceptPair') {
      const r = await proxyControl(control, 'POST', '/control/accept-pair', body)
      return { ok: r.status < 300 && r.body?.ok !== false, status: r.status, body: r.body }
    }
    if (m === 'rejectPair') {
      const r = await proxyControl(control, 'POST', '/control/reject-pair', body)
      return { ok: r.status < 300 && r.body?.ok !== false, status: r.status, body: r.body }
    }
    if (m === 'requestMineClaim') {
      const r = await proxyControl(control, 'POST', '/control/request-mine-claim', body)
      return { ok: r.status < 300 && r.body?.ok !== false, status: r.status, body: r.body }
    }
    if (m === 'acceptMineClaim') {
      const r = await proxyControl(control, 'POST', '/control/accept-mine-claim', body)
      return { ok: r.status < 300 && r.body?.ok !== false, status: r.status, body: r.body }
    }
    if (m === 'rejectMineClaim') {
      const r = await proxyControl(control, 'POST', '/control/reject-mine-claim', body)
      return { ok: r.status < 300 && r.body?.ok !== false, status: r.status, body: r.body }
    }
    if (m === 'takeMineClaimResolved') {
      const r = await proxyControl(
        control,
        'POST',
        '/control/take-mine-claim-resolved',
        body,
      )
      return { ok: r.status < 300 && r.body?.ok !== false, status: r.status, body: r.body }
    }
    if (m === 'probePeer') {
      const r = await proxyControl(control, 'POST', '/control/probe-peer', body)
      return { ok: r.status < 300 && r.body?.ok !== false, status: r.status, body: r.body }
    }
    if (m === 'peerGetJson') {
      const peer = String(body?.peer_origin || '')
        .trim()
        .replace(/\/+$/, '')
      const path = String(body?.path || '').trim()
      if (!peer || !path) {
        return { ok: false, status: 400, body: { error: 'peer_origin and path required' } }
      }
      if (!/^https?:\/\//i.test(peer)) {
        return { ok: false, status: 400, body: { error: 'peer_origin must be http(s)' } }
      }
      if (!isAllowedPeerGetJsonPath(path)) {
        return { ok: false, status: 400, body: { error: 'path not allowed' } }
      }
      try {
        const headers = {
          Accept: 'application/json, application/vnd.open-app+json',
        }
        if (path !== '/v1') {
          try {
            const tok = await proxyControl(control, 'POST', '/control/peer-token', {
              peer_origin: peer,
            })
            const token = String(tok.body?.token || '').trim()
            if (token) headers.Authorization = `Bearer ${token}`
          } catch {
            /* no bond token; a real node answers 401 */
          }
        }
        const res = await fetch(`${peer}${path}`, {
          headers,
          signal: AbortSignal.timeout(8000),
        })
        const text = await res.text()
        let json = {}
        try {
          json = text ? JSON.parse(text) : {}
        } catch {
          return { ok: false, status: 502, body: { error: 'peer JSON parse failed' } }
        }
        if (!res.ok) {
          return {
            ok: false,
            status: res.status,
            body: { error: `peer GET ${path} HTTP ${res.status}` },
          }
        }
        return {
          ok: true,
          status: 200,
          body: { ok: true, http_status: res.status, json },
        }
      } catch (err) {
        return {
          ok: false,
          status: 503,
          body: { error: err instanceof Error ? err.message : String(err) },
        }
      }
    }
    if (m === 'pushLanOrigins') {
      const r = await proxyControl(control, 'POST', '/control/push-lan-origins', body)
      return { ok: r.status < 300 && r.body?.ok !== false, status: r.status, body: r.body }
    }
    if (m === 'shareLanStart') {
      const r = await proxyControl(control, 'POST', '/control/share-lan-start', body)
      return { ok: r.status < 300 && r.body?.ok !== false, status: r.status, body: r.body }
    }
    if (m === 'shareLanStop') {
      const r = await proxyControl(control, 'POST', '/control/share-lan-stop', body)
      return { ok: r.status < 300 && r.body?.ok !== false, status: r.status, body: r.body }
    }
    if (m === 'shareLanStatus') {
      const r = await proxyControl(control, 'POST', '/control/share-lan-status', body)
      return { ok: r.status < 300 && r.body?.ok !== false, status: r.status, body: r.body }
    }
    if (m === 'notePeer') {
      const r = await proxyControl(control, 'POST', '/control/note-peer', body)
      return { ok: r.status < 300 && r.body?.ok !== false, status: r.status, body: r.body }
    }
    if (m === 'forgetPeer') {
      const r = await proxyControl(control, 'POST', '/control/forget-peer', body)
      return { ok: r.status < 300 && r.body?.ok !== false, status: r.status, body: r.body }
    }
    if (m === 'setAutoConnect') {
      const r = await proxyControl(control, 'POST', '/control/set-auto-connect', body)
      return { ok: r.status < 300 && r.body?.ok !== false, status: r.status, body: r.body }
    }
    if (m === 'setPeerAffinity') {
      const r = await proxyControl(control, 'POST', '/control/set-peer-affinity', body)
      return { ok: r.status < 300 && r.body?.ok !== false, status: r.status, body: r.body }
    }
    if (m === 'setPeerToken') {
      const r = await proxyControl(control, 'POST', '/control/set-peer-token', body)
      return { ok: r.status < 300 && r.body?.ok !== false, status: r.status, body: r.body }
    }
    if (m === 'listOffers') {
      const r = await proxyControl(control, 'GET', '/control/status', null)
      const offers = Array.isArray(r.body?.incoming_offers)
        ? r.body.incoming_offers
        : []
      return { ok: r.status < 300, status: r.status, body: { offers } }
    }
    const controlPath = CONTROL_PASSTHROUGH[m]
    if (controlPath) {
      const r = await proxyControl(
        control,
        'POST',
        controlPath,
        m === 'getHostShare' ? {} : body,
      )
      return { ok: r.status < 300 && r.body?.ok !== false, status: r.status, body: r.body }
    }
    return {
      ok: false,
      status: 501,
      error: `unsupported method ${m}`,
      body: { error: `unsupported method ${m}` },
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    return { ok: false, status: 502, error: message, body: { error: message } }
  }
}

/** Lock file holds the claiming Vite pid; a dead pid means the claimer was killed. */
function lockHolderAlive(lockPath) {
  try {
    const pid = Number.parseInt(fs.readFileSync(lockPath, 'utf8').trim(), 10)
    if (!Number.isFinite(pid) || pid <= 0) return false
    process.kill(pid, 0)
    return true
  } catch (err) {
    return err?.code === 'EPERM'
  }
}

function tryClaimLock(dataRoot) {
  const lockPath = path.join(dataRoot, LOCK_NAME)
  try {
    fs.mkdirSync(dataRoot, { recursive: true })
    if (fs.existsSync(lockPath) && !lockHolderAlive(lockPath)) {
      fs.unlinkSync(lockPath)
    }
    const fd = fs.openSync(lockPath, 'wx')
    fs.writeFileSync(fd, `${process.pid}\n`, 'utf8')
    fs.closeSync(fd)
    return lockPath
  } catch {
    return null
  }
}

function releaseLock(lockPath) {
  if (!lockPath) return
  try {
    fs.unlinkSync(lockPath)
  } catch {
    /* */
  }
}

function writeOwnerMeta(dataRoot, meta) {
  const file = path.join(dataRoot, OWNER_META)
  fs.writeFileSync(file, `${JSON.stringify(meta, null, 2)}\n`, 'utf8')
}

function readOwnerMeta(dataRoot) {
  try {
    const raw = fs.readFileSync(path.join(dataRoot, OWNER_META), 'utf8')
    return JSON.parse(raw)
  } catch {
    return null
  }
}

function clearOwnerMeta(dataRoot) {
  try {
    fs.unlinkSync(path.join(dataRoot, OWNER_META))
  } catch {
    /* */
  }
}

async function controlAlive(controlBase) {
  try {
    const r = await proxyControl(controlBase, 'GET', '/control/status', null)
    return r.status >= 200 && r.status < 300 && r.body?.ok !== false
  } catch {
    return false
  }
}

/**
 * Reuse a live StoreCore owner (headless or Sepzok Desktop) via replica-owner.json.
 * @param {string} dataRoot
 */
async function adoptExistingOwner(dataRoot) {
  const meta = readOwnerMeta(dataRoot)
  const control = String(meta?.control || '').trim()
  if (!control) return null
  if (!(await controlAlive(control))) return null
  const status = await proxyControl(control, 'GET', '/control/status', null)
  const body = status.body && typeof status.body === 'object' ? status.body : {}
  return {
    child: null,
    control,
    origin: String(body.origin || meta.origin || ''),
    ownerToken: String(meta.owner_token || ''),
    lockPath: null,
    dispose: () => {},
  }
}

async function startProductHeadless(dataRoot) {
  if (process.env.SEPZOK_REPLICA_OWNER === '0') return null
  if (process.platform !== 'darwin') return null
  const adoptedFirst = await adoptExistingOwner(dataRoot)
  if (adoptedFirst) {
    console.log(
      `[sepzok-replica] adopting existing owner ${adoptedFirst.origin} control=${adoptedFirst.control}`,
    )
    return adoptedFirst
  }
  const lockPath = tryClaimLock(dataRoot)
  if (!lockPath) {
    const adopted = await adoptExistingOwner(dataRoot)
    if (adopted) {
      console.log(
        `[sepzok-replica] lock held — adopting ${adopted.origin} control=${adopted.control}`,
      )
      return adopted
    }
    console.warn(
      '[sepzok-replica] another owner holds replica-owner.lock and control is unreachable',
    )
    return null
  }
  const env = {
    ...process.env,
    SEPZOK_DATA_DIR: dataRoot,
    SEPZOK_PREFS_SUITE: PRODUCT_PREFS_SUITE,
    SEPZOK_PREFER_LAN: process.env.SEPZOK_PREFER_LAN || '1',
  }
  const child = spawn(
    'bash',
    [path.join(REPO_ROOT, 'scripts/macos-store.sh'), 'headless'],
    {
      cwd: REPO_ROOT,
      env,
      stdio: ['ignore', 'pipe', 'pipe'],
      detached: true,
    },
  )
  let stderr = ''
  child.stderr?.on('data', (d) => {
    stderr += String(d)
  })
  /** @type {{ origin: string, owner_token: string, control: string } | null} */
  let ready = null
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`headless READY timeout: ${stderr.slice(-600)}`))
    }, 90_000)
    const onData = (chunk) => {
      const text = String(chunk)
      const line = text
        .split('\n')
        .map((s) => s.trim())
        .find((s) => s.startsWith('READY '))
      if (!line) return
      try {
        ready = JSON.parse(line.slice('READY '.length))
        clearTimeout(timer)
        child.stdout?.off('data', onData)
        resolve(undefined)
      } catch (err) {
        clearTimeout(timer)
        reject(err)
      }
    }
    child.stdout?.on('data', onData)
    child.on('exit', (code) => {
      if (!ready) {
        clearTimeout(timer)
        reject(new Error(`headless exited ${code}: ${stderr.slice(-600)}`))
      }
    })
  }).catch((err) => {
    releaseLock(lockPath)
    clearOwnerMeta(dataRoot)
    try {
      if (child.pid) process.kill(-child.pid, 'SIGTERM')
    } catch {
      try {
        child.kill('SIGTERM')
      } catch {
        /* */
      }
    }
    throw err
  })
  if (!ready?.control || !ready.origin) {
    releaseLock(lockPath)
    clearOwnerMeta(dataRoot)
    throw new Error('headless missing READY fields')
  }
  writeOwnerMeta(dataRoot, {
    control: ready.control,
    origin: ready.origin,
    owner_token: ready.owner_token || '',
    prefs_suite: PRODUCT_PREFS_SUITE,
    pid: child.pid || null,
  })
  const dispose = () => {
    releaseLock(lockPath)
    clearOwnerMeta(dataRoot)
    try {
      if (child.pid) process.kill(-child.pid, 'SIGTERM')
    } catch {
      try {
        child.kill('SIGTERM')
      } catch {
        /* */
      }
    }
  }
  process.once('exit', dispose)
  process.once('SIGINT', () => {
    dispose()
    process.exit(130)
  })
  process.once('SIGTERM', () => {
    dispose()
    process.exit(143)
  })
  return {
    child,
    control: ready.control,
    origin: ready.origin,
    ownerToken: ready.owner_token || '',
    lockPath,
    dispose,
  }
}

function attachReplicaMiddleware(server) {
  server.middlewares.use(async (req, res, next) => {
    const url = req.url?.split('?')[0] || ''
    if (!url.startsWith('/__sepzok_replica/')) return next()
    if (!sameSite(req)) {
      sendJson(res, 403, { ok: false, error: 'forbidden origin' })
      return
    }
    try {
      if (req.method === 'GET' && url === '/__sepzok_replica/ok') {
        sendJson(res, 200, {
          ok: true,
          available: Boolean(ownerState?.control),
          origin: ownerState?.origin || null,
          platform: process.platform,
        })
        return
      }
      if (req.method === 'POST' && url === '/__sepzok_replica/rpc') {
        const body = await readJson(req)
        const method = String(body.method || '').trim()
        const args =
          body.body && typeof body.body === 'object'
            ? /** @type {Record<string, unknown>} */ (body.body)
            : null
        const result = await rpcViaControl(method, args)
        sendJson(res, 200, result)
        return
      }
      sendJson(res, 404, { ok: false, error: 'not found' })
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err)
      sendJson(res, 500, { ok: false, error: message })
    }
  })
}

export function sepzokReplicaPlugin() {
  const dataRoot = resolvePocketDataDir()
  return {
    name: 'sepzok-replica',
    apply: 'serve',
    configureServer(server) {
      // Middleware first so /__sepzok_dsh/ok (and replica routes) listen without
      // waiting on StoreCore headless READY — cold Vite host start must not block.
      attachReplicaMiddleware(server)
      if (process.env.SEPZOK_REPLICA_OWNER === '0') {
        console.log('[sepzok-replica] owner disabled (SEPZOK_REPLICA_OWNER=0)')
        return
      }
      if (process.platform !== 'darwin') {
        console.log(
          '[sepzok-replica] non-Darwin: Linked failure visible (no multicast owner)',
        )
        return
      }
      void startProductHeadless(dataRoot)
        .then((started) => {
          if (started) {
            ownerState = started
            console.log(
              `[sepzok-replica] owner ${started.origin} control=${started.control} data=${dataRoot}`,
            )
          }
        })
        .catch((err) => {
          const message = err instanceof Error ? err.message : String(err)
          console.warn(`[sepzok-replica] failed to start owner: ${message}`)
        })
    },
  }
}
