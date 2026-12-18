import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  fetchReplicaStatus,
  isOpenAppReplicaAvailable,
  isReplicaSameNetworkError,
  parseReplicaStatus,
  pendingReplicaRpcCountForTests,
  probeReplicaPeer,
  probeWebReplicaSidecar,
  resetWebReplicaSidecarForTests,
  setReplicaRpcTimeoutForTests,
} from '../web/nativeBridge.ts'
import { shortCodeFromAnonymousId } from '../web/anonymousLabel.ts'
import { registerPluginMessages } from '../../../src/lib/i18n/pluginCatalog.ts'
import { messages } from '../web/i18n/index.ts'

registerPluginMessages(messages)

type FakeWindow = {
  SepzokMac?: unknown
  SepzokAndroid?: {
    openAppReplicaRpcStart?: (
      token: string,
      method: string,
      body: string | null,
      callId: string,
    ) => void
  }
  __sepzokHostBridgeToken?: string
  __sepzokReplicaRpcDone?: (callId: string, raw: string) => void
}

/**
 * Install an async Android bridge: each call records (method, body, callId) and
 * `reply` decides when/how the page hook is completed.
 */
function withFakeAndroidBridge<T>(
  reply: (call: {
    method: string
    body: Record<string, unknown> | null
    callId: string
    done: (raw: string) => void
  }) => void,
  run: (seen: Array<{ method: string; body: Record<string, unknown> | null; callId: string }>) => Promise<T>,
): Promise<T> {
  const g = globalThis as unknown as { window: FakeWindow }
  const prev = g.window
  const seen: Array<{
    method: string
    body: Record<string, unknown> | null
    callId: string
  }> = []
  const win: FakeWindow = {
    __sepzokHostBridgeToken: 'tok',
    SepzokAndroid: {
      openAppReplicaRpcStart: (_token, method, body, callId) => {
        const parsed =
          body == null ? null : (JSON.parse(body) as Record<string, unknown>)
        seen.push({ method, body: parsed, callId })
        reply({
          method,
          body: parsed,
          callId,
          done: (raw) => win.__sepzokReplicaRpcDone?.(callId, raw),
        })
      },
    },
  }
  g.window = win
  return run(seen).finally(() => {
    g.window = prev
    setReplicaRpcTimeoutForTests(null)
  })
}

const statusEnvelope = JSON.stringify({
  ok: true,
  status: 200,
  body: { running: true, peers: [], incoming_offers: [] },
})

describe('openApp replica nativeBridge', () => {
  it('treats an async bridge as available and resolves via the page hook', async () => {
    await withFakeAndroidBridge(
      ({ done }) => {
        setTimeout(() => done(statusEnvelope), 0)
      },
      async () => {
        assert.equal(isOpenAppReplicaAvailable(), true)
        assert.equal((await fetchReplicaStatus()).running, true)
        assert.equal(pendingReplicaRpcCountForTests(), 0)
      },
    )
  })

  it('does not treat a bridge with only the sync method as available', () => {
    const g = globalThis as unknown as { window: FakeWindow }
    const prev = g.window
    g.window = {
      SepzokAndroid: { openAppReplicaRpc: () => statusEnvelope },
      __sepzokHostBridgeToken: 'tok',
    } as unknown as FakeWindow
    try {
      assert.equal(isOpenAppReplicaAvailable(), false)
    } finally {
      g.window = prev
    }
  })

  it('rejects with a timeout when the device never answers, and ignores a late reply', async () => {
    setReplicaRpcTimeoutForTests(20)
    let late: (() => void) | null = null
    await withFakeAndroidBridge(
      ({ done }) => {
        late = () => done(statusEnvelope)
      },
      async () => {
        await assert.rejects(() => fetchReplicaStatus(), /响应超时|did not respond/i)
        assert.equal(pendingReplicaRpcCountForTests(), 0)
        assert.doesNotThrow(() => late?.())
        assert.equal(pendingReplicaRpcCountForTests(), 0)
      },
    )
  })

  it('matches concurrent calls to their own callId, even answered out of order', async () => {
    const pending: Array<{ method: string; done: (raw: string) => void }> = []
    await withFakeAndroidBridge(
      ({ method, done }) => {
        pending.push({ method, done })
      },
      async (seen) => {
        const a = fetchReplicaStatus()
        const b = probeReplicaPeer('http://p/', { fresh: true })
        assert.equal(seen.length, 2)
        assert.notEqual(seen[0]!.callId, seen[1]!.callId)
        assert.equal(pendingReplicaRpcCountForTests(), 2)
        // Answer the second call first.
        pending[1]!.done(
          JSON.stringify({
            ok: true,
            status: 200,
            body: { ok: true, reachable: false, origin: 'http://p', resolved: false },
          }),
        )
        pending[0]!.done(statusEnvelope)
        assert.equal((await a).running, true)
        assert.equal(await b, false)
      },
    )
  })

  it('surfaces a native error envelope as a thrown error', async () => {
    await withFakeAndroidBridge(
      ({ done }) => {
        setTimeout(
          () => done(JSON.stringify({ ok: false, error: 'native boom' })),
          0,
        )
      },
      async () => {
        await assert.rejects(() => fetchReplicaStatus(), /native boom/)
      },
    )
  })

  it('probeWebReplicaSidecar marks available when /ok reports owner', async () => {
    const g = globalThis as unknown as {
      window: {
        SepzokMac?: unknown
        SepzokAndroid?: unknown
      }
      fetch?: typeof fetch
    }
    const prevWindow = g.window
    const prevFetch = g.fetch
    resetWebReplicaSidecarForTests()
    g.window = {}
    g.fetch = (async () =>
      new Response(JSON.stringify({ ok: true, available: true }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })) as typeof fetch
    try {
      assert.equal(isOpenAppReplicaAvailable(), false)
      assert.equal(await probeWebReplicaSidecar(), true)
      assert.equal(isOpenAppReplicaAvailable(), true)
    } finally {
      resetWebReplicaSidecarForTests()
      g.window = prevWindow
      g.fetch = prevFetch
    }
  })

  it('probeWebReplicaSidecar stays unavailable when owner missing', async () => {
    const g = globalThis as unknown as {
      window: {
        SepzokMac?: unknown
        SepzokAndroid?: unknown
      }
      fetch?: typeof fetch
    }
    const prevWindow = g.window
    const prevFetch = g.fetch
    resetWebReplicaSidecarForTests()
    g.window = {}
    g.fetch = (async () =>
      new Response(JSON.stringify({ ok: true, available: false }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })) as typeof fetch
    try {
      assert.equal(await probeWebReplicaSidecar(), false)
      assert.equal(isOpenAppReplicaAvailable(), false)
    } finally {
      resetWebReplicaSidecarForTests()
      g.window = prevWindow
      g.fetch = prevFetch
    }
  })

  it('parses status peers with short codes before pair; trusted name after', () => {
    const anon = 'anon_peer_xyz'
    const status = parseReplicaStatus({
      running: true,
      exposed: false,
      origin: 'http://192.168.1.8:41234',
      display_name: '手机随造',
      anonymous_id: 'anon_local',
      short_code: shortCodeFromAnonymousId('anon_local'),
      peers: [
        {
          origin: 'http://192.168.1.3:8788/',
          display_name: '书房电脑',
          label: '书房电脑',
          anonymous_id: anon,
          short_code: shortCodeFromAnonymousId(anon),
          paired: true,
          auto_connect: true,
          last_align_at: 1700000000,
        },
        {
          origin: 'http://192.168.1.9:9000',
          display_name: 'SHOULD_NOT_SHOW',
          anonymous_id: anon,
          short_code: shortCodeFromAnonymousId(anon),
          paired: false,
          auto_connect: false,
          last_align_at: null,
        },
      ],
      incoming_offers: [
        {
          offer_id: 'off_1',
          from_origin: 'http://192.168.1.3:8788',
          display_name: '书房电脑',
          pair_code: '482019',
        },
      ],
    })
    assert.equal(status.running, true)
    assert.equal(status.exposed, false)
    assert.equal(status.displayName, '手机随造')
    assert.equal(status.peers.length, 2)
    const desk = status.peers.find((p) => p.origin === 'http://192.168.1.3:8788')
    const other = status.peers.find((p) => p.origin === 'http://192.168.1.9:9000')
    // Paired list title stays on the short code (hostname is secondary in UI).
    assert.equal(desk?.label, shortCodeFromAnonymousId(anon))
    assert.equal(desk?.shortCode, shortCodeFromAnonymousId(anon))
    assert.equal(desk?.displayName, '书房电脑')
    assert.equal(desk?.paired, true)
    assert.equal(desk?.autoConnect, true)
    assert.equal(desk?.affinity, 'none')
    assert.equal(other?.displayName, '')
    assert.equal(other?.affinity, 'none')
    assert.match(other?.label || '', /附近/)
    assert.doesNotMatch(other?.label || '', /SHOULD_NOT_SHOW/)
    assert.equal(other?.shortCode, shortCodeFromAnonymousId(anon))
    assert.equal(status.incomingOffers.length, 1)
    assert.equal(status.incomingOffers[0]?.pairCode, '482019')
  })

  it('skips malformed peer and offer rows', () => {
    const status = parseReplicaStatus({
      peers: [null, { origin: '' }, 'x'],
      incoming_offers: [{ offer_id: '', from_origin: 'http://a' }],
    })
    assert.deepEqual(status.peers, [])
    assert.deepEqual(status.incomingOffers, [])
  })

  it('does not re-hash short_code when anonymous_id is missing', () => {
    const status = parseReplicaStatus({
      peers: [
        {
          origin: 'http://192.168.1.3:8788',
          short_code: 'TFZ2',
          paired: false,
        },
      ],
    })
    assert.equal(status.peers[0]?.shortCode, 'TFZ2')
    // Must not treat the 4-char code as an anonymous_id seed.
    assert.notEqual(status.peers[0]?.shortCode, shortCodeFromAnonymousId('TFZ2'))
    assert.match(status.peers[0]?.anonymousId || '', /^legacy_/)
  })

  it('derives short code from shared legacy anonymous id when both missing', () => {
    const origin = 'http://192.168.1.3:8788'
    const status = parseReplicaStatus({
      peers: [{ origin, paired: false }],
    })
    assert.equal(
      status.peers[0]?.shortCode,
      shortCodeFromAnonymousId(status.peers[0]!.anonymousId),
    )
    assert.match(status.peers[0]?.anonymousId || '', /^legacy_/)
  })

  it('parses affinity frequent without forcing autoConnect on', () => {
    const status = parseReplicaStatus({
      peers: [
        {
          origin: 'http://192.168.1.3:8788',
          short_code: 'ABCD',
          paired: true,
          auto_connect: false,
          affinity: 'frequent',
        },
      ],
    })
    assert.equal(status.peers[0]?.affinity, 'frequent')
    assert.equal(status.peers[0]?.autoConnect, false)
  })

  it('parses multicast_receive_ok tri-state', () => {
    assert.equal(
      parseReplicaStatus({ multicast_receive_ok: false }).multicastReceiveOk,
      false,
    )
    assert.equal(
      parseReplicaStatus({ multicast_receive_ok: true }).multicastReceiveOk,
      true,
    )
    assert.equal(parseReplicaStatus({}).multicastReceiveOk, null)
    assert.equal(
      parseReplicaStatus({ multicast_receive_ok: null }).multicastReceiveOk,
      null,
    )
  })

  it('defaults and parses mine-claim inbox arrays', () => {
    const empty = parseReplicaStatus({})
    assert.deepEqual(empty.incomingMineClaims, [])
    assert.deepEqual(empty.resolvedMineClaims, [])
    const status = parseReplicaStatus({
      incoming_mine_claims: [
        {
          claim_id: 'mc_1',
          from_origin: 'http://192.168.1.2:8765/',
          from_display_name: '书房',
          from_device_id: 'dev-a',
          from_anonymous_id: 'anon-a',
          name_for_target: '客厅电脑',
        },
        { claim_id: '', from_origin: 'http://x', from_device_id: 'y' },
      ],
      resolved_mine_claims: [
        {
          claim_id: 'mc_2',
          accepted: true,
          peer_origin: 'http://b/',
          target_device_id: 'desk',
          target_name: '书房电脑',
          peer_device_id: 'peer-b',
          peer_name: 'B',
          peer_anonymous_id: 'anon-b',
        },
      ],
    })
    assert.equal(status.incomingMineClaims.length, 1)
    assert.equal(status.incomingMineClaims[0]?.claimId, 'mc_1')
    assert.equal(
      status.incomingMineClaims[0]?.fromOrigin,
      'http://192.168.1.2:8765',
    )
    assert.equal(status.resolvedMineClaims.length, 1)
    assert.equal(status.resolvedMineClaims[0]?.accepted, true)
    assert.equal(status.resolvedMineClaims[0]?.peerOrigin, 'http://b')
  })

  it('isReplicaSameNetworkError matches native LAN unreachable copy', () => {
    assert.equal(
      isReplicaSameNetworkError('对端局域网未通：请先进入同一网络后再连接'),
      true,
    )
    assert.equal(isReplicaSameNetworkError('需要同一网络'), true)
    assert.equal(isReplicaSameNetworkError('timeout'), false)
  })

  it('probeReplicaPeer passes fresh only when requested', async () => {
    const reachable = JSON.stringify({
      ok: true,
      status: 200,
      body: { ok: true, reachable: true, origin: 'http://p', resolved: false },
    })
    await withFakeAndroidBridge(
      ({ done }) => {
        setTimeout(() => done(reachable), 0)
      },
      async (seen) => {
        assert.equal(await probeReplicaPeer('http://p/'), true)
        assert.equal(await probeReplicaPeer('http://p/', { fresh: true }), true)
        assert.equal(seen[0]?.method, 'probePeer')
        assert.equal('fresh' in (seen[0]?.body || {}), false)
        assert.equal(seen[1]?.body?.fresh, true)
      },
    )
  })
})
