/**
 * Single-device run + store for the Mac Node stand-in.
 * No peer discovery and no replica routes.
 */
import http from 'node:http'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { randomUUID } from 'node:crypto'
import { shortCodeFromAnonymousId, storageRecordId } from '../../src/lib/openAppWire.ts'
import type { StorageRecord } from '../../src/lib/replicaBridge.ts'

/** Default listen port for `npm run dev:macos-shell`. Free ports skip the file lock. */
export const DEFAULT_PORT = 8791
const DEFAULT_OWNER_TOKEN = 'host-token'

export type AppRow = {
  package_key: string
  instance_id: string
  name: string
  package_version: string
  updated_at: string
  deleted_at: string | null
  files: Record<string, string>
  entry: string
}

export type MacosHost = {
  port: number
  bindHost: string
  ownerToken: string
  anonymousId: string
  shortCode: string
  apps: Map<string, AppRow>
  byPackage: Map<string, string>
  storage: Map<string, StorageRecord>
  tombstones: Map<string, { updated_at: string }>
  /**
   * Set by a caller that mounts circle policy onto storage writes.
   * This process leaves it null.
   */
  onStorageSet: ((packageKey: string) => void) | null
}

export function nowIso(): string {
  return new Date().toISOString()
}

export function corsHeaders(): Record<string, string> {
  return {
    'access-control-allow-origin': '*',
    'access-control-allow-methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
    'access-control-allow-headers': 'Authorization, Content-Type, Accept',
  }
}

export function sendJson(res: http.ServerResponse, status: number, body: unknown) {
  const raw = JSON.stringify(body)
  res.writeHead(status, {
    'content-type': 'application/vnd.open-app+json',
    'content-length': Buffer.byteLength(raw),
    ...corsHeaders(),
  })
  res.end(raw)
}

export async function readBody(req: http.IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = []
  for await (const c of req) chunks.push(Buffer.from(c))
  if (!chunks.length) return null
  return JSON.parse(Buffer.concat(chunks).toString('utf8'))
}

export function hostStatusBody(host: MacosHost): {
  apps: AppRow[]
  storage: StorageRecord[]
  compose: false
} {
  return {
    apps: [...host.apps.values()].filter((a) => !a.deleted_at),
    storage: [...host.storage.values()],
    compose: false,
  }
}

function pidAlive(pid: number): boolean {
  if (!pid || pid <= 0) return false
  try {
    process.kill(pid, 0)
    return true
  } catch {
    return false
  }
}

/**
 * Only one default-port instance (8791). Tests use free PORT and skip this.
 * @returns held lock fd + path, or null when not locking
 */
function claimDefaultPortLock(
  listenPort: number,
  host: string,
): { fd: number; lockPath: string } | null {
  if (listenPort !== DEFAULT_PORT) return null
  const dir = path.join(os.tmpdir(), 'sepzok-macos-shell')
  fs.mkdirSync(dir, { recursive: true })
  const safeHost = host.replace(/[^a-zA-Z0-9._-]+/g, '_')
  const lockPath = path.join(dir, `${safeHost}-${listenPort}.lock`)
  if (fs.existsSync(lockPath)) {
    try {
      const old = Number(fs.readFileSync(lockPath, 'utf8').trim())
      if (!old || !pidAlive(old)) fs.unlinkSync(lockPath)
    } catch {
      try {
        fs.unlinkSync(lockPath)
      } catch {
        /* */
      }
    }
  }
  try {
    const fd = fs.openSync(lockPath, 'wx')
    fs.writeFileSync(fd, `${process.pid}\n`, 'utf8')
    return { fd, lockPath }
  } catch (err) {
    const code =
      err && typeof err === 'object' && 'code' in err
        ? String((err as { code?: string }).code)
        : ''
    if (code === 'EEXIST') {
      let holder = '?'
      try {
        holder = fs.readFileSync(lockPath, 'utf8').trim() || '?'
      } catch {
        /* */
      }
      console.error(
        `macos-shell: port ${listenPort} already claimed (lock pid ${holder})`,
      )
      process.exit(1)
    }
    throw err
  }
}

export function releaseDefaultPortLock(
  held: { fd: number; lockPath: string } | null,
): void {
  if (!held) return
  try {
    fs.closeSync(held.fd)
  } catch {
    /* */
  }
  try {
    const pid = Number(fs.readFileSync(held.lockPath, 'utf8').trim())
    if (!pid || pid === process.pid) fs.unlinkSync(held.lockPath)
  } catch {
    /* */
  }
}

export function createMacosHost(env: NodeJS.ProcessEnv): {
  host: MacosHost
  releaseLock: () => void
} {
  const anonymousId =
    String(env.ANONYMOUS_ID ?? '').trim() ||
    `anon_${randomUUID().replace(/-/g, '').slice(0, 16)}`
  const port = Number(env.PORT ?? DEFAULT_PORT)
  const ownerToken = env.OWNER_TOKEN ?? DEFAULT_OWNER_TOKEN
  /** Default loopback. LAN bind requires a non-default OWNER_TOKEN. */
  const requestedHost = env.HOST ?? '127.0.0.1'
  const bindHost = (() => {
    if (requestedHost === '0.0.0.0' || requestedHost === '::') {
      if (ownerToken === DEFAULT_OWNER_TOKEN) {
        console.error(
          'macos-shell: HOST=0.0.0.0 requires OWNER_TOKEN other than the default host-token',
        )
        process.exit(1)
      }
      return requestedHost
    }
    return requestedHost
  })()
  const heldPortLock = claimDefaultPortLock(port, bindHost)
  const host: MacosHost = {
    port,
    bindHost,
    ownerToken,
    anonymousId,
    shortCode: shortCodeFromAnonymousId(anonymousId),
    apps: new Map(),
    byPackage: new Map(),
    storage: new Map(),
    tombstones: new Map(),
    onStorageSet: null,
  }
  return {
    host,
    releaseLock: () => releaseDefaultPortLock(heldPortLock),
  }
}

export async function handleCore(
  req: http.IncomingMessage,
  res: http.ServerResponse,
  host: MacosHost,
): Promise<void> {
  const url = new URL(req.url ?? '/', `http://127.0.0.1:${host.port}`)
  const method = req.method ?? 'GET'
  try {
    if (method === 'OPTIONS') {
      res.writeHead(204, corsHeaders())
      res.end()
      return
    }
    if (method === 'GET' && url.pathname === '/') {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
      res.end(`<!DOCTYPE html><html lang="zh"><head><meta charset="utf-8"/><title>运行存储</title>
<style>body{font:14px system-ui;margin:24px;background:#f4f5f7}button,input{appearance:none;font:inherit;padding:8px 12px;border-radius:6px;border:1px solid #1d4e89}
button{background:#1d4e89;color:#fff}</style></head>
<body><h1>运行存储</h1><p>这里只提供运行与存储。</p>
<pre id="s"></pre>
<script>
async function refresh(){const r=await fetch('/api/status');document.getElementById('s').textContent=JSON.stringify(await r.json(),null,2)}
refresh();setInterval(refresh,2000);
</script></body></html>`)
      return
    }
    if (method === 'GET' && url.pathname === '/api/status') {
      sendJson(res, 200, hostStatusBody(host))
      return
    }
    if (method === 'GET' && url.pathname === '/v1') {
      sendJson(res, 200, {
        protocol: 'open-app',
        version: 1,
        host: {
          id: 'macos_store',
          display_name: '运行存储',
          anonymous_id: host.anonymousId,
          short_code: host.shortCode,
        },
        capabilities: { open: true, install: true, handoff: false, invoke: false },
        bridges: ['storage.get', 'storage.set', 'storage.remove', 'storage.clear'],
      })
      return
    }
    if (method === 'POST' && url.pathname === '/v1/apps') {
      const pack = (await readBody(req)) as Record<string, unknown>
      const pk = String(pack.package_key ?? '')
      if (!pk || host.tombstones.has(pk)) {
        sendJson(res, 400, { code: 'validation_error', title: 'cannot install', status: 400 })
        return
      }
      const instance_id = `inst_${randomUUID().replace(/-/g, '').slice(0, 12)}`
      const ts = nowIso()
      host.apps.set(instance_id, {
        package_key: pk,
        instance_id,
        name: String(pack.name ?? pk),
        package_version: String(pack.package_version ?? '1.0.0'),
        updated_at: ts,
        deleted_at: null,
        files: (pack.files as Record<string, string>) ?? { 'index.html': '<html></html>' },
        entry: String(pack.entry ?? 'index.html'),
      })
      host.byPackage.set(pk, instance_id)
      sendJson(res, 201, { app: host.apps.get(instance_id), updated: true })
      return
    }
    if (method === 'POST' && url.pathname === '/api/storage/set') {
      const body = (await readBody(req)) as { package_key?: string; key?: string; value?: string }
      const pk = String(body.package_key ?? '')
      const key = String(body.key ?? '')
      if (!pk || !key) {
        sendJson(res, 400, { code: 'validation_error', title: 'package_key and key required', status: 400 })
        return
      }
      const rec: StorageRecord = {
        package_key: pk,
        key,
        value: String(body.value ?? ''),
        updated_at: nowIso(),
        deleted_at: null,
        sync: 'linked',
      }
      host.storage.set(storageRecordId({ package_key: pk, key }), rec)
      if (host.onStorageSet) host.onStorageSet(pk)
      sendJson(res, 200, { ok: true, record: rec })
      return
    }
    sendJson(res, 404, { code: 'not_found', status: 404, title: 'not found' })
  } catch (err) {
    sendJson(res, 500, { code: 'error', title: String(err), status: 500 })
  }
}

export function openMacosServer(host: MacosHost, releaseLock: () => void): http.Server {
  const server = http.createServer((req, res) => {
    void handleCore(req, res, host)
  })
  server.on('error', (err: NodeJS.ErrnoException) => {
    releaseLock()
    if (err.code === 'EADDRINUSE') {
      console.error(`macos-shell: port ${host.port} already in use (${host.bindHost})`)
      process.exit(1)
    }
    console.error(`macos-shell: listen failed: ${err.message}`)
    process.exit(1)
  })
  return server
}

export function holdMacosProcess(releaseLock: () => void): void {
  const release = () => releaseLock()
  process.on('exit', release)
  process.on('SIGTERM', () => {
    release()
    process.exit(0)
  })
  process.on('SIGINT', () => {
    release()
    process.exit(0)
  })
}

export function listenMacosHost(host: MacosHost, releaseLock: () => void): http.Server {
  const server = openMacosServer(host, releaseLock)
  server.listen(host.port, host.bindHost, () => {
    console.log(
      `macos-shell store http://${host.bindHost}:${host.port} bind=${host.bindHost}`,
    )
  })
  return server
}
