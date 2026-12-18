import assert from 'node:assert/strict'
import { afterEach, beforeEach, describe, it } from 'node:test'
import { withFakeReplicaBridge } from '../../../node-nearby/web/fakeReplicaBridge.ts'
import '../../../../src/lib/replicaBridge.install.test.ts'
import {
  dismissSameNetworkModal,
  getPeerLinkSnapshot,
  resetPeerLinkStoreForTests,
} from './peerLinkStore.ts'
import { connectScannedPeer } from './peerScanFlow.ts'

const ORIGIN = 'http://192.168.1.9:8765'

function ok(body: Record<string, unknown>) {
  return JSON.stringify({ ok: true, status: 200, body })
}

function bridge(opts: { reachable: boolean; paired?: boolean }) {
  return (method: string) => {
    if (method === 'status') {
      return ok({
        peers: [
          {
            origin: ORIGIN,
            anonymous_id: 'anon-9',
            short_code: 'ABCD',
            label: 'ABCD',
            paired: Boolean(opts.paired),
          },
        ],
      })
    }
    if (method === 'probePeer') return ok({ reachable: opts.reachable })
    if (method === 'requestPair') return ok({ pair_code: '654321' })
    return ok({})
  }
}

describe('connectScannedPeer', () => {
  beforeEach(() => resetPeerLinkStoreForTests())
  afterEach(() => resetPeerLinkStoreForTests())

  it('unreachable peer leaves a sticky same-network entry', async () => {
    await withFakeReplicaBridge(bridge({ reachable: false }), async () => {
      const out = await connectScannedPeer({ origin: ORIGIN })
      assert.equal(out.kind, 'unreachable')
      const snap = getPeerLinkSnapshot()
      assert.equal(snap.needSameNetworkPeer?.origin, ORIGIN)
      assert.equal(snap.sameNetworkModalPeer?.origin, ORIGIN)
      assert.equal(snap.pendingPair, null)
      dismissSameNetworkModal()
      assert.equal(getPeerLinkSnapshot().needSameNetworkPeer?.origin, ORIGIN)
    })
  })

  it('reachable unpaired peer sends a pair request and waits in the store', async () => {
    await withFakeReplicaBridge(bridge({ reachable: true }), async () => {
      const out = await connectScannedPeer({ origin: ORIGIN })
      assert.equal(out.kind, 'pairRequested')
      assert.equal(getPeerLinkSnapshot().pendingPair?.code, '654321')
      assert.equal(getPeerLinkSnapshot().needSameNetworkPeer, null)
    })
  })

  it('already paired peer is handed back without a new pair request', async () => {
    let pairCalls = 0
    const inner = bridge({ reachable: true, paired: true })
    await withFakeReplicaBridge(
      (m) => {
        if (m === 'requestPair') pairCalls += 1
        return inner(m)
      },
      async () => {
        const out = await connectScannedPeer({ origin: ORIGIN })
        assert.equal(out.kind, 'paired')
        assert.equal(pairCalls, 0)
      },
    )
  })

  it('a silent peer times out instead of hanging', async () => {
    const g = globalThis as unknown as { window: Record<string, unknown> }
    const prev = g.window
    g.window = {
      __sepzokHostBridgeToken: 'tok',
      SepzokAndroid: { openAppReplicaRpcStart: () => {} },
    }
    try {
      const started = Date.now()
      const out = await connectScannedPeer({ origin: ORIGIN }, { timeoutMs: 40 })
      assert.equal(out.kind, 'timeout')
      assert.ok(Date.now() - started < 1000)
      assert.equal(getPeerLinkSnapshot().needSameNetworkPeer?.origin, ORIGIN)
    } finally {
      g.window = prev
    }
  })

  it('aborting a pending scan ends it and keeps the store clean', async () => {
    const g = globalThis as unknown as { window: Record<string, unknown> }
    const prev = g.window
    g.window = {
      __sepzokHostBridgeToken: 'tok',
      SepzokAndroid: { openAppReplicaRpcStart: () => {} },
    }
    try {
      const ctl = new AbortController()
      const pending = connectScannedPeer({ origin: ORIGIN }, { signal: ctl.signal })
      setTimeout(() => ctl.abort(), 10)
      const out = await pending
      assert.equal(out.kind, 'cancelled')
      assert.equal(getPeerLinkSnapshot().needSameNetworkPeer, null)
      assert.equal(getPeerLinkSnapshot().pendingPair, null)
    } finally {
      g.window = prev
    }
  })
})
