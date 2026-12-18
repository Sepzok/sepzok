import assert from 'node:assert/strict'
import { describe, it, beforeEach } from 'node:test'
import {
  OTHER_PEER_OFFLINE_FORGET_MS,
  noteOtherPeerReachability,
  otherPeerOfflineSinceMs,
  recoverMinePeerLinks,
  resetPeerLinkStabilityStateForTests,
} from './peerLinkStability.ts'

describe('recoverMinePeerLinks', () => {
  beforeEach(() => {
    resetPeerLinkStabilityStateForTests()
  })

  it('connects reachable mine origins and leaves unreachable offline', async () => {
    const connected: string[] = []
    const reachable = new Set(['http://a:1'])
    const result = await recoverMinePeerLinks({
      origins: ['http://a:1/', 'http://b:1', 'http://a:1'],
      probe: (o) => reachable.has(o),
      connect: (o) => {
        connected.push(o)
      },
      now: 1_000,
    })
    assert.deepEqual(connected, ['http://a:1'])
    assert.deepEqual(result.attempted, ['http://a:1'])
    assert.deepEqual(result.connected, ['http://a:1'])
    assert.deepEqual(result.stillOffline, ['http://b:1'])
  })

  it('respects cooldown between reconnect attempts on reachable peers', async () => {
    const last = new Map<string, number>()
    const connects: string[] = []
    const probe = () => true
    const connect = (o: string) => {
      connects.push(o)
    }
    await recoverMinePeerLinks({
      origins: ['http://b:1'],
      probe,
      connect,
      now: 10_000,
      lastAttemptByOrigin: last,
    })
    await recoverMinePeerLinks({
      origins: ['http://b:1'],
      probe,
      connect,
      now: 12_000,
      lastAttemptByOrigin: last,
    })
    assert.deepEqual(connects, ['http://b:1'])
    const second = await recoverMinePeerLinks({
      origins: ['http://b:1'],
      probe,
      connect,
      now: 20_000,
      lastAttemptByOrigin: last,
    })
    assert.deepEqual(connects, ['http://b:1', 'http://b:1'])
    assert.deepEqual(second.attempted, ['http://b:1'])
  })

  it('skips cloud: origins', async () => {
    const connects: string[] = []
    await recoverMinePeerLinks({
      origins: ['cloud:official'],
      probe: () => true,
      connect: (o) => connects.push(o),
    })
    assert.deepEqual(connects, [])
  })

  it('records stillOffline when connect throws on a reachable peer', async () => {
    const result = await recoverMinePeerLinks({
      origins: ['http://x:1'],
      probe: () => true,
      connect: () => {
        throw new Error('not trusted')
      },
      now: 1_000,
    })
    assert.deepEqual(result.attempted, ['http://x:1'])
    assert.deepEqual(result.connected, [])
    assert.deepEqual(result.stillOffline, ['http://x:1'])
    assert.deepEqual(result.remapped, [])
  })

  it('connects remapped live origin after port churn probe', async () => {
    const connected: string[] = []
    const remaps: Array<{ from: string; to: string }> = []
    const result = await recoverMinePeerLinks({
      origins: ['http://192.168.1.188:55766'],
      probe: () => ({
        reachable: true,
        origin: 'http://192.168.1.188:52096',
      }),
      connect: (o) => {
        connected.push(o)
      },
      onRemap: (from, to) => {
        remaps.push({ from, to })
      },
      now: 1_000,
    })
    assert.deepEqual(connected, ['http://192.168.1.188:52096'])
    assert.deepEqual(result.connected, ['http://192.168.1.188:52096'])
    assert.deepEqual(result.remapped, [
      { from: 'http://192.168.1.188:55766', to: 'http://192.168.1.188:52096' },
    ])
    assert.deepEqual(remaps, result.remapped)
    assert.deepEqual(result.stillOffline, [])
  })
})

describe('noteOtherPeerReachability', () => {
  beforeEach(() => {
    resetPeerLinkStabilityStateForTests()
  })

  it('lists reachable others and hides unreachable without forgetting yet', async () => {
    const r = await noteOtherPeerReachability({
      peers: [{ origin: 'http://ok:1' }, { origin: 'http://down:1' }],
      isMineOrigin: () => false,
      probe: (o) => o === 'http://ok:1',
      now: 1_000,
    })
    assert.deepEqual(r.listable, ['http://ok:1'])
    assert.deepEqual(r.forget, [])
    assert.equal(otherPeerOfflineSinceMs('http://down:1', 1_000), 0)
  })

  it('does not accelerate forget when several panels poll the same offline peer', async () => {
    const peers = [{ origin: 'http://down:1' }]
    const t0 = 5_000
    await noteOtherPeerReachability({
      peers,
      isMineOrigin: () => false,
      probe: () => false,
      now: t0,
    })
    // Parallel LinkedHomePanel refresh at the same wall time.
    await noteOtherPeerReachability({
      peers,
      isMineOrigin: () => false,
      probe: () => false,
      now: t0,
    })
    await noteOtherPeerReachability({
      peers,
      isMineOrigin: () => false,
      probe: () => false,
      now: t0 + 100,
    })
    const mid = await noteOtherPeerReachability({
      peers,
      isMineOrigin: () => false,
      probe: () => false,
      now: t0 + OTHER_PEER_OFFLINE_FORGET_MS - 1,
    })
    assert.deepEqual(mid.forget, [])
    const done = await noteOtherPeerReachability({
      peers,
      isMineOrigin: () => false,
      probe: () => false,
      now: t0 + OTHER_PEER_OFFLINE_FORGET_MS,
    })
    assert.deepEqual(done.listable, [])
    assert.deepEqual(done.forget, ['http://down:1'])
    assert.equal(otherPeerOfflineSinceMs('http://down:1', t0), null)
  })

  it('never forgets mine origins even after long offline', async () => {
    const peers = [{ origin: 'http://mine:1' }]
    const t0 = 1_000
    for (let i = 0; i < 20; i++) {
      const r = await noteOtherPeerReachability({
        peers,
        isMineOrigin: (o) => o === 'http://mine:1',
        probe: () => false,
        now: t0 + i * OTHER_PEER_OFFLINE_FORGET_MS,
      })
      assert.deepEqual(r.forget, [])
      assert.deepEqual(r.listable, [])
    }
    assert.equal(otherPeerOfflineSinceMs('http://mine:1', t0), null)
  })

  it('clears offline timer when peer becomes reachable again', async () => {
    await noteOtherPeerReachability({
      peers: [{ origin: 'http://x:1' }],
      isMineOrigin: () => false,
      probe: () => false,
      now: 1_000,
    })
    assert.equal(otherPeerOfflineSinceMs('http://x:1', 1_000), 0)
    const r = await noteOtherPeerReachability({
      peers: [{ origin: 'http://x:1' }],
      isMineOrigin: () => false,
      probe: () => true,
      now: 2_000,
    })
    assert.deepEqual(r.listable, ['http://x:1'])
    assert.equal(otherPeerOfflineSinceMs('http://x:1', 2_000), null)
  })
})
