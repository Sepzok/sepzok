/**
 * UDP discovery, /v1/replica, and peer align for the Mac Node stand-in.
 * The core process does not call install. Callers pass a mine-circle gate.
 */
import dgram from 'node:dgram'
import http from 'node:http'
import os from 'node:os'
import { randomUUID } from 'node:crypto'
import type { StorageRecord } from '../../../src/lib/replicaBridge.ts'
import {
  hostStatusBody,
  nowIso,
  readBody,
  sendJson,
  type MacosHost,
} from '../../../apps/macos-shell/host.ts'
import { encodeBeacon, OAP_DISCOVER_GROUP, OAP_DISCOVER_PORT, parseBeacon } from '../web/discover.ts'
import { mergeStorageRecord, storageRecordId } from '../web/storageRecords.ts'

export type MacosReplicaAuth =
  | { role: 'owner'; peerOrigin: null }
  | { role: 'pair'; peerOrigin: string | null }

export type MacosReplicaGate = {
  allowStorageForAuth(auth: MacosReplicaAuth, packageKey: string): boolean
}

export type MacosReplicaDeps = {
  host: MacosHost
  gate: MacosReplicaGate
  peerOwnerToken?: string
  alignCooldownMs?: number
}

type RequestListener = (req: http.IncomingMessage, res: http.ServerResponse) => void

function firstLanIPv4(): string | null {
  const nets = os.networkInterfaces()
  for (const rows of Object.values(nets)) {
    for (const row of rows ?? []) {
      if (row.family === 'IPv4' && !row.internal) return row.address
    }
  }
  return null
}

/** Origin advertised in UDP beacons (LAN IP when bound non-loopback). */
function advertiseOrigin(host: MacosHost): string {
  if (host.bindHost === '0.0.0.0' || host.bindHost === '::') {
    const ip = firstLanIPv4()
    if (ip) return `http://${ip}:${host.port}`
  }
  if (host.bindHost !== '127.0.0.1' && host.bindHost !== '::1') {
    return `http://${host.bindHost}:${host.port}`
  }
  return `http://127.0.0.1:${host.port}`
}

function listChanges(host: MacosHost) {
  const items: { stamp: string; id: string; collection: string; resource: unknown }[] = []
  for (const row of host.apps.values()) {
    if (row.deleted_at) continue
    items.push({
      stamp: row.updated_at,
      id: row.package_key,
      collection: 'packages',
      resource: {
        protocol: 'open-app',
        version: 1,
        package_key: row.package_key,
        name: row.name,
        package_version: row.package_version,
        icons: [
          { size: 32, path: 'icons/32.png' },
          { size: 128, path: 'icons/128.png' },
          { size: 512, path: 'icons/512.png' },
        ],
        entry: row.entry,
        files: row.files,
        updated_at: row.updated_at,
        deleted_at: null,
      },
    })
  }
  for (const [pk, t] of host.tombstones) {
    items.push({
      stamp: t.updated_at,
      id: pk,
      collection: 'packages',
      resource: {
        protocol: 'open-app',
        version: 1,
        package_key: pk,
        name: pk,
        icons: [],
        entry: 'index.html',
        files: { 'index.html': '<html></html>' },
        updated_at: t.updated_at,
        deleted_at: t.updated_at,
      },
    })
  }
  for (const rec of host.storage.values()) {
    items.push({
      stamp: rec.updated_at,
      id: storageRecordId(rec),
      collection: 'storage',
      resource: rec,
    })
  }
  items.sort((a, b) => a.stamp.localeCompare(b.stamp) || a.id.localeCompare(b.id))
  return items
}

export function install(httpServer: http.Server, deps: MacosReplicaDeps): { close(): void } {
  if (!deps?.gate || typeof deps.gate.allowStorageForAuth !== 'function') {
    throw new Error('macos replica install requires a mine circle gate')
  }
  const host = deps.host
  const gate = deps.gate
  const peerOwnerToken = String(deps.peerOwnerToken ?? '').trim()
  const alignCooldownMs = deps.alignCooldownMs ?? 15_000
  const pairs = new Map<
    string,
    { token: string; peer_origin: string; revoked_at: string | null }
  >()
  const peers = new Map<string, { origin: string; seen_at: number; last_align_at: number | null }>()
  const alignInFlight = new Set<string>()
  let closed = false

  function authorize(req: http.IncomingMessage): MacosReplicaAuth | null {
    const header = req.headers.authorization
    if (typeof header !== 'string' || !header.startsWith('Bearer ')) return null
    const token = header.slice(7).trim()
    if (token === host.ownerToken) return { role: 'owner', peerOrigin: null }
    for (const pair of pairs.values()) {
      if (pair.token === token && !pair.revoked_at) {
        const peer = String(pair.peer_origin ?? '').replace(/\/$/, '')
        return { role: 'pair', peerOrigin: peer || null }
      }
    }
    return null
  }

  async function alignWithPeer(
    peerOrigin: string,
    peerToken: string,
    localOrigin: string,
  ): Promise<{ applied: number; exported: number }> {
    const pairRes = await fetch(`${peerOrigin}/v1/replica/pairs`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${peerToken}`,
        'Content-Type': 'application/json',
        Accept: 'application/vnd.open-app+json',
      },
      body: JSON.stringify({ peer_origin: localOrigin }),
    })
    if (!pairRes.ok) throw new Error(`pair ${pairRes.status}`)
    const pair = (await pairRes.json()) as { token: string }
    let applied = 0
    let cursor: string | undefined
    for (;;) {
      const q = new URLSearchParams()
      q.set('limit', '100')
      if (cursor) q.set('cursor', cursor)
      const changesRes = await fetch(`${peerOrigin}/v1/replica/changes?${q}`, {
        headers: {
          Authorization: `Bearer ${pair.token}`,
          Accept: 'application/vnd.open-app+json',
        },
      })
      if (!changesRes.ok) throw new Error(`changes ${changesRes.status}`)
      const page = (await changesRes.json()) as {
        data: { collection: string; resource: StorageRecord }[]
        next_cursor: string | null
      }
      for (const item of page.data ?? []) {
        if (item.collection !== 'storage') continue
        const id = storageRecordId(item.resource)
        const merged = mergeStorageRecord(host.storage.get(id), item.resource)
        host.storage.set(id, merged.record)
        if (merged.action === 'insert' || merged.action === 'update') applied += 1
      }
      if (!page.next_cursor) break
      cursor = page.next_cursor
    }
    const pushRes = await fetch(`${peerOrigin}/v1/replica/import`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${pair.token}`,
        'Content-Type': 'application/json',
        Accept: 'application/vnd.open-app+json',
      },
      body: JSON.stringify({ storage: [...host.storage.values()] }),
    })
    if (!pushRes.ok) throw new Error(`import ${pushRes.status}`)
    return { applied, exported: host.storage.size }
  }

  function touchPeerAlignAt(peerOrigin: string) {
    const prev = peers.get(peerOrigin)
    peers.set(peerOrigin, {
      origin: peerOrigin,
      seen_at: prev?.seen_at ?? Date.now(),
      last_align_at: Date.now(),
    })
  }

  function scheduleAlignOnDiscover(peerOrigin: string, localOrigin: string) {
    if (!peerOwnerToken) return
    const row = peers.get(peerOrigin)
    const nowMs = Date.now()
    if (row?.last_align_at != null && nowMs - row.last_align_at < alignCooldownMs) return
    if (alignInFlight.has(peerOrigin)) return
    alignInFlight.add(peerOrigin)
    void alignWithPeer(peerOrigin, peerOwnerToken, localOrigin)
      .then((result) => {
        touchPeerAlignAt(peerOrigin)
        console.log(
          `macos-shell auto-align ${peerOrigin} applied=${result.applied} exported=${result.exported}`,
        )
      })
      .catch((err) => {
        touchPeerAlignAt(peerOrigin)
        console.error(`macos-shell auto-align failed ${peerOrigin}: ${err}`)
      })
      .finally(() => {
        alignInFlight.delete(peerOrigin)
      })
  }

  async function handleReplica(req: http.IncomingMessage, res: http.ServerResponse): Promise<boolean> {
    const url = new URL(req.url ?? '/', `http://127.0.0.1:${host.port}`)
    const method = req.method ?? 'GET'
    if (method === 'OPTIONS') return false
    if (method === 'GET' && url.pathname === '/api/status') {
      sendJson(res, 200, {
        ...hostStatusBody(host),
        peers: [...peers.values()].map((peer) => ({
          origin: peer.origin,
          seen_at: peer.seen_at,
          last_align_at: peer.last_align_at,
        })),
        auto_align: Boolean(peerOwnerToken),
      })
      return true
    }
    if (method === 'POST' && url.pathname === '/api/align-peer') {
      const body = (await readBody(req)) as { peer_origin?: string; owner_token?: string }
      const peerOrigin = String(body?.peer_origin ?? '').replace(/\/$/, '')
      const peerToken = String(body?.owner_token ?? '')
      if (!peerOrigin || !peerToken) {
        sendJson(res, 400, {
          code: 'validation_error',
          title: 'peer_origin and owner_token required',
          status: 400,
        })
        return true
      }
      try {
        const result = await alignWithPeer(peerOrigin, peerToken, advertiseOrigin(host))
        touchPeerAlignAt(peerOrigin)
        sendJson(res, 200, {
          ok: true,
          applied: result.applied,
          exported: result.exported,
          peers: [...peers.keys()],
        })
      } catch (err) {
        sendJson(res, 502, {
          code: 'peer_error',
          title: String(err),
          status: 502,
        })
      }
      return true
    }
    if (method === 'POST' && url.pathname === '/v1/apps') {
      if (authorize(req)?.role === 'pair') {
        sendJson(res, 401, { code: 'unauthorized', title: 'pair cannot install', status: 401 })
        return true
      }
      return false
    }
    if (!url.pathname.startsWith('/v1/replica')) return false
    const auth = authorize(req)
    if (!auth) {
      sendJson(res, 401, { code: 'unauthorized', title: 'unauthorized', status: 401 })
      return true
    }
    if (url.pathname === '/v1/replica/pairs' && method === 'POST') {
      if (auth.role !== 'owner') {
        sendJson(res, 401, { code: 'unauthorized', title: 'owner required', status: 401 })
        return true
      }
      const body = (await readBody(req)) as { peer_origin?: string }
      const token = `rp_${randomUUID().replace(/-/g, '')}`
      const id = `rp_${randomUUID().replace(/-/g, '').slice(0, 12)}`
      const peerOrigin = String(body?.peer_origin ?? '').replace(/\/$/, '')
      pairs.set(id, { token, peer_origin: peerOrigin, revoked_at: null })
      sendJson(res, 201, {
        id,
        peer_origin: peerOrigin,
        token,
        created_at: nowIso(),
        revoked_at: null,
      })
      return true
    }
    if (url.pathname === '/v1/replica/changes' && method === 'GET') {
      const data = listChanges(host)
        .filter((item) => {
          if (item.collection !== 'storage') return true
          const rec = item.resource as StorageRecord
          return gate.allowStorageForAuth(auth, rec.package_key)
        })
        .map((item) => ({
          collection: item.collection,
          resource: item.resource,
        }))
      sendJson(res, 200, { data, next_cursor: null })
      return true
    }
    if (url.pathname === '/v1/replica/import' && method === 'POST') {
      const body = (await readBody(req)) as {
        packages?: Record<string, unknown>[]
        storage?: StorageRecord[]
      }
      for (const pack of body?.packages ?? []) {
        const pk = String(pack.package_key ?? '')
        if (!pk) continue
        if (!gate.allowStorageForAuth(auth, pk)) continue
        if (pack.deleted_at) {
          const id = host.byPackage.get(pk)
          if (id) {
            const row = host.apps.get(id)
            if (row) {
              row.deleted_at = String(pack.deleted_at)
              row.updated_at = String(pack.updated_at ?? pack.deleted_at)
            }
            host.byPackage.delete(pk)
          }
          host.tombstones.set(pk, { updated_at: String(pack.updated_at ?? pack.deleted_at) })
          continue
        }
        if (host.tombstones.has(pk)) continue
        const existingId = host.byPackage.get(pk)
        const ts = nowIso()
        if (existingId) {
          const row = host.apps.get(existingId)!
          row.name = String(pack.name ?? row.name)
          row.package_version = String(pack.package_version ?? row.package_version)
          row.files = (pack.files as Record<string, string>) ?? row.files
          row.entry = String(pack.entry ?? row.entry)
          row.updated_at = ts
        } else {
          const instance_id = `inst_${randomUUID().replace(/-/g, '').slice(0, 12)}`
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
        }
      }
      for (const remote of body?.storage ?? []) {
        if (!gate.allowStorageForAuth(auth, remote.package_key)) continue
        const id = storageRecordId(remote)
        const merged = mergeStorageRecord(host.storage.get(id), remote)
        host.storage.set(id, merged.record)
      }
      sendJson(res, 200, { ok: true })
      return true
    }
    return false
  }

  const prior = httpServer.listeners('request') as RequestListener[]
  httpServer.removeAllListeners('request')
  const onRequest: RequestListener = (req, res) => {
    void handleReplica(req, res)
      .then((handled) => {
        if (handled || res.writableEnded) return
        if (prior.length === 0) {
          sendJson(res, 404, { code: 'not_found', status: 404, title: 'not found' })
          return
        }
        for (const listener of prior) listener.call(httpServer, req, res)
      })
      .catch((err) => {
        if (res.writableEnded) return
        sendJson(res, 500, { code: 'error', title: String(err), status: 500 })
      })
  }
  httpServer.on('request', onRequest)

  const origin = advertiseOrigin(host)
  const sock = dgram.createSocket({ type: 'udp4', reuseAddr: true })
  const packet = Buffer.from(encodeBeacon(origin, host.anonymousId), 'utf8')
  sock.on('error', (err) => {
    console.error(`macos-shell discover socket: ${err.message}`)
  })
  sock.on('message', (msg) => {
    if (closed) return
    const beacon = parseBeacon(msg.toString('utf8'))
    if (!beacon || beacon.origin === origin) return
    const prev = peers.get(beacon.origin)
    peers.set(beacon.origin, {
      origin: beacon.origin,
      seen_at: Date.now(),
      last_align_at: prev?.last_align_at ?? null,
    })
    scheduleAlignOnDiscover(beacon.origin, origin)
  })
  sock.bind(OAP_DISCOVER_PORT, () => {
    if (closed) return
    try {
      sock.setMulticastTTL(1)
      sock.addMembership(OAP_DISCOVER_GROUP)
    } catch {
      /* multicast unavailable on this interface */
    }
  })
  const timer = setInterval(() => {
    if (closed) return
    try {
      sock.send(packet, OAP_DISCOVER_PORT, OAP_DISCOVER_GROUP)
    } catch {
      /* socket closed */
    }
  }, 2000)

  return {
    close() {
      if (closed) return Promise.resolve()
      closed = true
      clearInterval(timer)
      httpServer.removeListener('request', onRequest)
      for (const listener of prior) httpServer.on('request', listener)
      return new Promise<void>((resolve) => {
        sock.once('close', () => resolve())
        try {
          sock.close()
        } catch {
          resolve()
        }
      })
    },
  }
}
