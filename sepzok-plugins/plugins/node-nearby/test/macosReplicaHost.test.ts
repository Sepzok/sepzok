import assert from 'node:assert/strict'
import http from 'node:http'
import net from 'node:net'
import { afterEach, describe, it } from 'node:test'
import { createMacosHost, handleCore } from '../../../apps/macos-shell/host.ts'
import {
  shortCodeFromAnonymousId as wireShortCode,
  storageRecordId as wireStorageId,
} from '../../../src/lib/openAppWire.ts'
import { install as installMine } from '../../node-mine/host/macosCircle.ts'
import { shortCodeFromAnonymousId as nearbyShortCode } from '../web/anonymousLabel.ts'
import { createReplicaPair, pullStorageFromPeer } from '../web/sync.ts'
import { storageRecordId, type StorageRecord } from '../web/storageRecords.ts'
import { install as installReplica } from '../host/macosReplica.ts'

function getFreePort() {
  return new Promise<number>((resolve, reject) => {
    const s = net.createServer()
    s.listen(0, '127.0.0.1', () => {
      const p = (s.address() as { port: number }).port
      s.close(() => resolve(p))
    })
    s.on('error', reject)
  })
}

type Started = {
  base: string
  close: () => Promise<void>
}

async function startReplica(env: {
  OWNER_TOKEN: string
  PEER_OWNER_TOKEN?: string
  ALIGN_COOLDOWN_MS?: string
  E2E_MINE_PEER_ORIGINS?: string
  ANONYMOUS_ID?: string
}): Promise<Started> {
  const port = await getFreePort()
  const started = createMacosHost({
    PORT: String(port),
    HOST: '127.0.0.1',
    OWNER_TOKEN: env.OWNER_TOKEN,
    ANONYMOUS_ID: env.ANONYMOUS_ID,
  })
  const gate = installMine(started.host, {
    E2E_MINE_PEER_ORIGINS: env.E2E_MINE_PEER_ORIGINS,
  })
  const server = http.createServer((req, res) => {
    void handleCore(req, res, started.host)
  })
  const replica = installReplica(server, {
    host: started.host,
    gate,
    peerOwnerToken: env.PEER_OWNER_TOKEN,
    alignCooldownMs: env.ALIGN_COOLDOWN_MS ? Number(env.ALIGN_COOLDOWN_MS) : undefined,
  })
  try {
    await new Promise<void>((resolve, reject) => {
      server.once('error', reject)
      server.listen(port, '127.0.0.1', () => resolve())
    })
  } catch (err) {
    await replica.close()
    gate.close()
    started.releaseLock()
    throw err
  }
  return {
    base: `http://127.0.0.1:${port}`,
    async close() {
      await replica.close()
      gate.close()
      await new Promise<void>((resolve) => server.close(() => resolve()))
      started.releaseLock()
    },
  }
}

const openPeers: Started[] = []

afterEach(async () => {
  const pending = openPeers.splice(0)
  for (const peer of pending) await peer.close()
})

describe('macos replica host install', () => {
  it('nearby re-exports the shared wire ids', () => {
    assert.equal(nearbyShortCode, wireShortCode)
    assert.equal(storageRecordId, wireStorageId)
    assert.equal(nearbyShortCode('anon_desk_1'), 'TFZ2')
  })

  it('install without a mine circle gate throws', async () => {
    const port = await getFreePort()
    const started = createMacosHost({
      PORT: String(port),
      HOST: '127.0.0.1',
      OWNER_TOKEN: 'tok-mac',
    })
    const server = http.createServer()
    assert.throws(
      () => installReplica(server, { host: started.host, gate: undefined as never }),
      /mine circle gate/,
    )
    started.releaseLock()
  })

  it('pair token pulls linked storage; missing token is unauthorized', async () => {
    const peer = await startReplica({ OWNER_TOKEN: 'tok-mac' })
    openPeers.push(peer)
    const pair = await createReplicaPair(peer.base, 'tok-mac', 'http://127.0.0.1:9')
    assert.ok(pair.token.startsWith('rp_'))

    const before = await pullStorageFromPeer({
      localRecords: new Map<string, StorageRecord>(),
      remoteBaseUrl: peer.base,
      remoteToken: pair.token,
    })
    assert.equal(before.applied, 0)

    await fetch(`${peer.base}/api/storage/set`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ package_key: 'demo.notes', key: 'title', value: 'Mac侧' }),
    })

    const local = new Map<string, StorageRecord>()
    const result = await pullStorageFromPeer({
      localRecords: local,
      remoteBaseUrl: peer.base,
      remoteToken: pair.token,
    })
    assert.ok(result.applied >= 1)
    const id = storageRecordId({ package_key: 'demo.notes', key: 'title' })
    assert.equal(local.get(id)?.value, 'Mac侧')

    const noAuth = await fetch(`${peer.base}/v1/replica/changes`)
    assert.equal(noAuth.status, 401)
    const opt = await fetch(`${peer.base}/v1/replica/changes`, { method: 'OPTIONS' })
    assert.equal(opt.status, 204)
  })

  it('UDP discover + PEER_OWNER_TOKEN auto-aligns storage over HTTP', async () => {
    const a = await startReplica({
      OWNER_TOKEN: 'tok-a',
      PEER_OWNER_TOKEN: 'tok-b',
      ALIGN_COOLDOWN_MS: '60000',
    })
    const b = await startReplica({ OWNER_TOKEN: 'tok-b' })
    openPeers.push(a, b)
    await fetch(`${b.base}/api/storage/set`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        package_key: 'demo.notes',
        key: 'title',
        value: '组播对齐',
      }),
    })
    const deadline = Date.now() + 20000
    let synced = false
    while (Date.now() < deadline) {
      const st = (await (await fetch(`${a.base}/api/status`)).json()) as {
        storage: StorageRecord[]
        peers: { origin: string; last_align_at: number | null }[]
        auto_align: boolean
      }
      assert.equal(st.auto_align, true)
      const hit = st.storage.find(
        (row) => row.package_key === 'demo.notes' && row.key === 'title' && row.value === '组播对齐',
      )
      if (hit && st.peers.some((peer) => peer.origin === b.base && peer.last_align_at != null)) {
        synced = true
        break
      }
      await new Promise((r) => setTimeout(r, 300))
    }
    assert.ok(synced, 'A should auto-align B storage after UDP discover')
  })

  it('UDP discover without PEER_OWNER_TOKEN does not auto-align', async () => {
    const a = await startReplica({ OWNER_TOKEN: 'tok-a' })
    const b = await startReplica({ OWNER_TOKEN: 'tok-b' })
    openPeers.push(a, b)
    await fetch(`${b.base}/api/storage/set`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        package_key: 'demo.notes',
        key: 'title',
        value: '不应自动对齐',
      }),
    })
    const deadline = Date.now() + 8000
    let sawPeer = false
    while (Date.now() < deadline) {
      const st = (await (await fetch(`${a.base}/api/status`)).json()) as {
        storage: StorageRecord[]
        peers: { origin: string; last_align_at: number | null }[]
        auto_align: boolean
      }
      assert.equal(st.auto_align, false)
      if (st.peers.some((peer) => peer.origin === b.base)) {
        sawPeer = true
        assert.equal(
          st.storage.some((row) => row.value === '不应自动对齐'),
          false,
        )
        assert.ok(st.peers.every((peer) => peer.last_align_at == null))
        break
      }
      await new Promise((r) => setTimeout(r, 300))
    }
    assert.ok(sawPeer, 'A should list B via UDP without aligning')
  })
})
