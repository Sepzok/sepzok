import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import type { ReplicaPeer } from '../../../src/lib/replicaBridge.ts'
import { pickAutoLinkedPeer } from '../web/home/pickAutoLinkedPeer.ts'

function peer(partial: Partial<ReplicaPeer> & { origin: string }): ReplicaPeer {
  return {
    label: partial.label || partial.origin,
    displayName: partial.displayName || '',
    anonymousId: partial.anonymousId || 'anon',
    shortCode: partial.shortCode || 'ABCD',
    paired: partial.paired ?? true,
    autoConnect: partial.autoConnect ?? false,
    affinity: partial.affinity ?? 'none',
    lastAlignAt: partial.lastAlignAt ?? null,
    origin: partial.origin,
  }
}

describe('pickAutoLinkedPeer', () => {
  it('returns null when nothing is paired', () => {
    assert.equal(
      pickAutoLinkedPeer([peer({ origin: 'http://a/', paired: false })]),
      null,
    )
  })

  it('honors deviceFilter over frequent / autoConnect', () => {
    const a = peer({
      origin: 'http://a/',
      affinity: 'frequent',
      autoConnect: true,
    })
    const b = peer({ origin: 'http://b/', autoConnect: false })
    assert.equal(pickAutoLinkedPeer([a, b], 'http://b'), b)
    assert.equal(pickAutoLinkedPeer([a, b], 'http://b/'), b)
  })

  it('prefers frequent, then autoConnect, then first paired', () => {
    const manual = peer({ origin: 'http://m/', autoConnect: false })
    const auto = peer({ origin: 'http://auto/', autoConnect: true })
    const frequent = peer({
      origin: 'http://freq/',
      affinity: 'frequent',
      autoConnect: false,
    })
    assert.equal(pickAutoLinkedPeer([manual, auto, frequent]), frequent)
    assert.equal(pickAutoLinkedPeer([manual, auto]), auto)
    assert.equal(pickAutoLinkedPeer([manual]), manual)
  })

  it('ignores unpaired rows when ranking', () => {
    const unpairedAuto = peer({
      origin: 'http://x/',
      paired: false,
      autoConnect: true,
      affinity: 'frequent',
    })
    const paired = peer({ origin: 'http://y/', autoConnect: false })
    assert.equal(pickAutoLinkedPeer([unpairedAuto, paired]), paired)
  })
})
