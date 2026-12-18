import assert from 'node:assert/strict'
import { describe, it, beforeEach } from 'node:test'
import {
  PEER_OPEN_PREFS_KEY,
  getPeerOpenPref,
  peerOpenPrefKey,
  resolvePeerOpenAction,
  setPeerOpenPref,
} from '../web/home/peerOpenPrefs.ts'

const store = new Map<string, string>()

describe('peerOpenPrefs', () => {
  beforeEach(() => {
    store.clear()
    const g = globalThis as unknown as {
      localStorage: {
        getItem: (k: string) => string | null
        setItem: (k: string, v: string) => void
        removeItem: (k: string) => void
      }
    }
    g.localStorage = {
      getItem: (k) => store.get(k) ?? null,
      setItem: (k, v) => {
        store.set(k, v)
      },
      removeItem: (k) => {
        store.delete(k)
      },
    }
  })

  it('keys peer and cloud scopes', () => {
    assert.equal(
      peerOpenPrefKey('peer', 'http://a/', 'pkg'),
      'peer|http://a|pkg',
    )
    assert.equal(peerOpenPrefKey('cloud', 'id', 'pk'), 'cloud|id|pk')
  })

  it('persists and reads open preference mode', () => {
    setPeerOpenPref('peer', 'http://a', 'demo', {
      mode: 'peer_data',
    })
    assert.equal(getPeerOpenPref('peer', 'http://a/', 'demo')?.mode, 'peer_data')
    assert.match(store.get(PEER_OPEN_PREFS_KEY) || '', /peer_data/)
  })

  it('maps legacy includeLinkedStorage boolean', () => {
    store.set(
      PEER_OPEN_PREFS_KEY,
      JSON.stringify({
        'peer|http://a|demo': { includeLinkedStorage: true },
        'peer|http://b|demo': { includeLinkedStorage: false },
      }),
    )
    assert.equal(getPeerOpenPref('peer', 'http://a', 'demo')?.mode, 'peer_data')
    assert.equal(getPeerOpenPref('peer', 'http://b', 'demo')?.mode, 'own_data')
  })

  it('frequent opens directly with default peer_data', () => {
    assert.deepEqual(resolvePeerOpenAction({ affinity: 'frequent', pref: null }), {
      kind: 'direct',
      mode: 'peer_data',
    })
  })

  it('always opens peer_data (remote_use); prefs no longer pick open tier', () => {
    assert.deepEqual(
      resolvePeerOpenAction({
        affinity: 'frequent',
        pref: { mode: 'own_data' },
      }),
      { kind: 'direct', mode: 'peer_data' },
    )
    assert.deepEqual(resolvePeerOpenAction({ affinity: 'none', pref: null }), {
      kind: 'direct',
      mode: 'peer_data',
    })
  })
})
