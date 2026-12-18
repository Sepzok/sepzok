import assert from 'node:assert/strict'
import { afterEach, beforeEach, describe, it } from 'node:test'
import { confirmMineJoin, ensureLocalMineDevice, noteOtherPeerDevice, proposeMineJoin } from '../../../src/lib/mineBridge.ts'
import '../../../src/lib/replicaBridge.install.test.ts'
import { MINE_DEVICES_KEY } from '../../../src/lib/mineBridge.ts'
import {
  resolveHostCapabilitySlotNoPick,
  setHostCapabilityMeshTestHooks,
} from './hostCapabilityMesh.ts'
import { callHostCapability } from './capabilityPick.ts'
import '../../../src/lib/mineBridge.install.test.ts'

const mem = new Map<string, string>()

beforeEach(() => {
  mem.clear()
  const g = globalThis as unknown as { localStorage?: Storage }
  g.localStorage = {
    getItem: (k: string) => mem.get(k) ?? null,
    setItem: (k: string, v: string) => {
      mem.set(k, String(v))
    },
    removeItem: (k: string) => {
      mem.delete(k)
    },
    clear: () => mem.clear(),
    key: () => null,
    get length() {
      return mem.size
    },
  } as Storage
})

function clearMineStore() {
  try {
    localStorage.removeItem(MINE_DEVICES_KEY)
  } catch {
    /* node */
  }
}

describe('hostCapabilityMesh', () => {
  afterEach(() => {
    setHostCapabilityMeshTestHooks(null)
    clearMineStore()
  })

  it('prefers local when truly ready', async () => {
    setHostCapabilityMeshTestHooks({
      localReady: { 'chat.reply': true },
      peerAdverts: {
        'http://192.168.1.10:8765': [{ slot: 'chat.reply', ready: true }],
      },
    })
    ensureLocalMineDevice('手机')
    proposeMineJoin({
      deviceId: 'desk',
      suggestedName: '电脑',
      origin: 'http://192.168.1.10:8765',
    })
    confirmMineJoin('desk', 'Desk')
    const r = await resolveHostCapabilitySlotNoPick('chat.reply')
    assert.equal(r.kind, 'local')
  })

  it('routes to single mine peer when local not ready', async () => {
    setHostCapabilityMeshTestHooks({
      localReady: { 'chat.reply': false },
      peerAdverts: {
        'http://192.168.1.10:8765': [{ slot: 'chat.reply', ready: true }],
      },
    })
    ensureLocalMineDevice('手机')
    proposeMineJoin({
      deviceId: 'desk',
      suggestedName: '电脑',
      origin: 'http://192.168.1.10:8765',
    })
    confirmMineJoin('desk', 'Desk')
    const r = await resolveHostCapabilitySlotNoPick('chat.reply')
    assert.equal(r.kind, 'peer')
    if (r.kind === 'peer') {
      assert.equal(r.origin, 'http://192.168.1.10:8765')
    }
  })

  it('session.data picks when local and peer are both ready', async () => {
    setHostCapabilityMeshTestHooks({
      localReady: { 'session.data': true },
      peerAdverts: {
        'http://192.168.1.10:8765': [{ slot: 'session.data', ready: true }],
      },
    })
    ensureLocalMineDevice('手机')
    proposeMineJoin({
      deviceId: 'desk',
      suggestedName: '电脑',
      origin: 'http://192.168.1.10:8765',
    })
    confirmMineJoin('desk', 'Desk')
    const r = await resolveHostCapabilitySlotNoPick('session.data')
    assert.equal(r.kind, 'pick')
    if (r.kind === 'pick') {
      assert.ok(r.candidates.some((c) => c.origin === '__local__'))
      assert.ok(
        r.candidates.some((c) => c.origin === 'http://192.168.1.10:8765'),
      )
    }
  })

  it('session.data uses sole peer without pick', async () => {
    setHostCapabilityMeshTestHooks({
      localReady: { 'session.data': false },
      peerAdverts: {
        'http://192.168.1.10:8765': [{ slot: 'session.data', ready: true }],
      },
    })
    ensureLocalMineDevice('手机')
    proposeMineJoin({
      deviceId: 'desk',
      suggestedName: '电脑',
      origin: 'http://192.168.1.10:8765',
    })
    confirmMineJoin('desk', 'Desk')
    const r = await resolveHostCapabilitySlotNoPick('session.data')
    assert.equal(r.kind, 'peer')
  })

  it('asks to pick when multiple mine peers ready', async () => {
    setHostCapabilityMeshTestHooks({
      localReady: { 'chat.reply': false },
      peerAdverts: {
        'http://192.168.1.10:8765': [{ slot: 'chat.reply', ready: true }],
        'http://192.168.1.11:8765': [{ slot: 'chat.reply', ready: true }],
      },
    })
    ensureLocalMineDevice('手机')
    proposeMineJoin({
      deviceId: 'a',
      suggestedName: 'A',
      origin: 'http://192.168.1.10:8765',
    })
    confirmMineJoin('a', 'A')
    proposeMineJoin({
      deviceId: 'b',
      suggestedName: 'B',
      origin: 'http://192.168.1.11:8765',
    })
    confirmMineJoin('b', 'B')
    const r = await resolveHostCapabilitySlotNoPick('chat.reply')
    assert.equal(r.kind, 'pick')
    if (r.kind === 'pick') assert.equal(r.candidates.length, 2)
  })

  it('sticky prefer skips pick when preferred peer still ready', async () => {
    const { savePreferredMineOrigin } = await import('./mineDevicePick.ts')
    setHostCapabilityMeshTestHooks({
      localReady: { 'chat.reply': false },
      peerAdverts: {
        'http://192.168.1.10:8765': [{ slot: 'chat.reply', ready: true }],
        'http://192.168.1.11:8765': [{ slot: 'chat.reply', ready: true }],
      },
    })
    ensureLocalMineDevice('手机')
    proposeMineJoin({
      deviceId: 'a',
      suggestedName: 'A',
      origin: 'http://192.168.1.10:8765',
    })
    confirmMineJoin('a', 'A')
    proposeMineJoin({
      deviceId: 'b',
      suggestedName: 'B',
      origin: 'http://192.168.1.11:8765',
    })
    confirmMineJoin('b', 'B')
    savePreferredMineOrigin('chat.reply', 'http://192.168.1.11:8765')
    const r = await resolveHostCapabilitySlotNoPick('chat.reply')
    assert.equal(r.kind, 'peer')
    if (r.kind === 'peer') {
      assert.equal(r.origin, 'http://192.168.1.11:8765')
    }
  })

  it('hostRpc rejects non-mine origin', async () => {
    ensureLocalMineDevice('手机')
    noteOtherPeerDevice({
      deviceId: 'stranger',
      name: 'X',
      origin: 'http://192.168.1.99:8765',
    })
    const env = await callHostCapability({
      id: 'chat.reply',
      method: 'chat',
      target: 'http://192.168.1.99:8765',
      body: {},
    })
    assert.equal(env.ok, false)
    assert.equal(env.code, 'target_not_ready')
  })

  it('hostRpc uses test hook for mine peer', async () => {
    setHostCapabilityMeshTestHooks({
      hostRpc: () => ({
        ok: true,
        status: 200,
        body: { text: 'hi' },
      }),
    })
    ensureLocalMineDevice('手机')
    proposeMineJoin({
      deviceId: 'desk',
      suggestedName: '电脑',
      origin: 'http://192.168.1.10:8765',
    })
    confirmMineJoin('desk', 'Desk')
    const env = await callHostCapability({
      id: 'chat.reply',
      method: 'chat',
      target: 'http://192.168.1.10:8765',
      body: { prompt: 'x' },
    })
    assert.equal(env.ok, true)
    assert.equal(env.body.text, 'hi')
  })
})
