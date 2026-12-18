import assert from 'node:assert/strict'
import { afterEach, beforeEach, describe, it } from 'node:test'
import { withFakeReplicaBridge } from '../../../node-nearby/web/fakeReplicaBridge.ts'
import '../../../../src/lib/replicaBridge.install.test.ts'
import { parseReplicaStatus } from '../../../node-nearby/web/nativeBridge.ts'
import {
  PEER_LINK_IDLE_MS,
  PEER_LINK_MAX_BACKOFF_MS,
  PENDING_PAIR_TTL_MS,
  beginPendingPair,
  claimPeerLinkDialogs,
  clearNeedSameNetwork,
  consumeJustPaired,
  dismissSameNetworkModal,
  getPeerLinkSnapshot,
  nextPeerLinkDelayMs,
  noteNeedSameNetwork,
  openSameNetworkModal,
  publishPeerLinkStatus,
  refreshPeerLinkNow,
  resetPeerLinkStoreForTests,
  subscribePeerLinkStore,
} from './peerLinkStore.ts'

const PEER = {
  origin: 'http://192.168.1.9:8765',
  label: 'ABCD',
  displayName: '',
  anonymousId: 'anon-9',
  shortCode: 'ABCD',
  paired: true,
  autoConnect: false,
  affinity: 'none' as const,
  lastAlignAt: null,
}

function statusWith(paired: boolean) {
  return parseReplicaStatus({
    origin: 'http://192.168.1.2:8765',
    peers: [
      {
        origin: PEER.origin,
        anonymous_id: PEER.anonymousId,
        short_code: 'ABCD',
        label: 'ABCD',
        paired,
      },
    ],
  })
}

describe('peerLinkStore', () => {
  const mem = new Map<string, string>()
  beforeEach(() => {
    mem.clear()
    ;(globalThis as unknown as { localStorage: Storage }).localStorage = {
      getItem: (k: string) => mem.get(k) ?? null,
      setItem: (k: string, v: string) => void mem.set(k, v),
      removeItem: (k: string) => void mem.delete(k),
    } as Storage
    resetPeerLinkStoreForTests()
  })
  afterEach(() => resetPeerLinkStoreForTests())

  it('backs off per failure and caps', () => {
    assert.equal(nextPeerLinkDelayMs(PEER_LINK_IDLE_MS, 0), PEER_LINK_IDLE_MS)
    assert.equal(nextPeerLinkDelayMs(PEER_LINK_IDLE_MS, 1), PEER_LINK_IDLE_MS * 2)
    assert.equal(nextPeerLinkDelayMs(PEER_LINK_IDLE_MS, 2), PEER_LINK_IDLE_MS * 4)
    assert.equal(nextPeerLinkDelayMs(PEER_LINK_IDLE_MS, 20), PEER_LINK_MAX_BACKOFF_MS)
  })

  it('opens the same-network modal once per origin until the link recovers', () => {
    noteNeedSameNetwork(PEER)
    assert.equal(getPeerLinkSnapshot().sameNetworkModalPeer?.origin, PEER.origin)
    dismissSameNetworkModal()
    // A second panel (or the next tick) hits the same failure: sticky entry only.
    noteNeedSameNetwork(PEER)
    const snap = getPeerLinkSnapshot()
    assert.equal(snap.sameNetworkModalPeer, null)
    assert.equal(snap.needSameNetworkPeer?.origin, PEER.origin)
    openSameNetworkModal()
    assert.equal(getPeerLinkSnapshot().sameNetworkModalPeer?.origin, PEER.origin)
    dismissSameNetworkModal()
    clearNeedSameNetwork(PEER.origin)
    assert.equal(getPeerLinkSnapshot().needSameNetworkPeer, null)
    // Recovered once, so the next failure may prompt again.
    noteNeedSameNetwork(PEER)
    assert.equal(getPeerLinkSnapshot().sameNetworkModalPeer?.origin, PEER.origin)
  })

  it('a user-initiated scan always reopens the modal', () => {
    noteNeedSameNetwork(PEER)
    dismissSameNetworkModal()
    noteNeedSameNetwork(PEER, { userInitiated: true })
    assert.equal(getPeerLinkSnapshot().sameNetworkModalPeer?.origin, PEER.origin)
  })

  it('exactly one panel owns the dialogs, highest priority first', () => {
    const releaseA = claimPeerLinkDialogs('a', 0)
    assert.equal(getPeerLinkSnapshot().dialogOwner, 'a')
    const releaseB = claimPeerLinkDialogs('b', 3)
    assert.equal(getPeerLinkSnapshot().dialogOwner, 'b')
    const releaseC = claimPeerLinkDialogs('c', 3)
    assert.equal(getPeerLinkSnapshot().dialogOwner, 'b')
    releaseB()
    assert.equal(getPeerLinkSnapshot().dialogOwner, 'c')
    releaseC()
    releaseA()
    assert.equal(getPeerLinkSnapshot().dialogOwner, null)
  })

  it('settles a pending pair into justPaired once the peer is paired', () => {
    beginPendingPair({ origin: PEER.origin, label: 'ABCD', code: '123456' })
    publishPeerLinkStatus(statusWith(false))
    assert.equal(getPeerLinkSnapshot().pendingPair?.code, '123456')
    assert.equal(getPeerLinkSnapshot().justPaired, null)
    publishPeerLinkStatus(statusWith(true))
    const snap = getPeerLinkSnapshot()
    assert.equal(snap.pendingPair, null)
    assert.equal(snap.justPaired?.origin, PEER.origin)
    assert.equal(consumeJustPaired()?.origin, PEER.origin)
    assert.equal(consumeJustPaired(), null)
  })

  it('drops a pair request nobody answered', () => {
    const realNow = Date.now
    try {
      beginPendingPair({ origin: PEER.origin, label: 'ABCD', code: '123456' })
      Date.now = () => realNow() + PENDING_PAIR_TTL_MS + 1000
      publishPeerLinkStatus(statusWith(false))
      assert.equal(getPeerLinkSnapshot().pendingPair, null)
      assert.equal(getPeerLinkSnapshot().justPaired, null)
    } finally {
      Date.now = realNow
    }
  })

  it('a tick with unchanged status does not notify subscribers', async () => {
    const reply = (method: string) =>
      JSON.stringify({
        ok: true,
        status: 200,
        body:
          method === 'status'
            ? {
                origin: 'http://192.168.1.2:8765',
                peers: [],
              }
            : {},
      })
    await withFakeReplicaBridge(reply, async () => {
      await refreshPeerLinkNow()
      let notified = 0
      const off = subscribePeerLinkStore(() => {
        notified += 1
      })
      await refreshPeerLinkNow()
      await refreshPeerLinkNow()
      off()
      assert.equal(notified, 0)
    })
  })

  it('concurrent ticks share one in-flight request', async () => {
    let statusCalls = 0
    const reply = (method: string) => {
      if (method === 'status') statusCalls += 1
      return JSON.stringify({
        ok: true,
        status: 200,
        body: method === 'status' ? { peers: [] } : {},
      })
    }
    await withFakeReplicaBridge(reply, async () => {
      await Promise.all([
        refreshPeerLinkNow(),
        refreshPeerLinkNow(),
        refreshPeerLinkNow(),
      ])
    })
    assert.equal(statusCalls, 1)
  })
})
