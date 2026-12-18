import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  createLimitStores,
  ingestByOrigin,
  PAIR_MAX,
  PAIR_COALESCE_MS,
  PAIR_TTL_MS,
  MINE_TTL_MS,
} from '../lib/rateLimit.mjs'

describe('sepzok-saas rateLimit', () => {
  it('33rd new from_origin returns 429 and keeps first 32', () => {
    const map = new Map()
    const now = 1_000_000
    for (let i = 0; i < PAIR_MAX; i++) {
      const r = ingestByOrigin(map, `https://a${i}.example`, now, {
        max: PAIR_MAX,
        coalesceMs: PAIR_COALESCE_MS,
        ttlMs: PAIR_TTL_MS,
      })
      assert.equal(r.ok, true)
    }
    assert.equal(map.size, 32)
    const r33 = ingestByOrigin(map, 'https://overflow.example', now, {
      max: PAIR_MAX,
      coalesceMs: PAIR_COALESCE_MS,
      ttlMs: PAIR_TTL_MS,
    })
    assert.equal(r33.ok, false)
    assert.equal(r33.status, 429)
    assert.equal(map.size, 32)
    assert.equal(map.has('https://a0.example'), true)
  })

  it('same from_origin within window does not grow size', () => {
    const map = new Map()
    const now = 1_000_000
    assert.equal(
      ingestByOrigin(map, 'https://peer.example', now, {
        max: PAIR_MAX,
        coalesceMs: PAIR_COALESCE_MS,
        ttlMs: PAIR_TTL_MS,
      }).ok,
      true,
    )
    assert.equal(
      ingestByOrigin(map, 'https://peer.example', now + 1000, {
        max: PAIR_MAX,
        coalesceMs: PAIR_COALESCE_MS,
        ttlMs: PAIR_TTL_MS,
      }).ok,
      true,
    )
    assert.equal(map.size, 1)
  })

  it('entries expire and free a slot', () => {
    const map = new Map()
    const now = 1_000_000
    for (let i = 0; i < PAIR_MAX; i++) {
      ingestByOrigin(map, `https://b${i}.example`, now, {
        max: PAIR_MAX,
        coalesceMs: 0,
        ttlMs: PAIR_TTL_MS,
      })
    }
    const later = now + PAIR_TTL_MS + 1
    const r = ingestByOrigin(map, 'https://fresh.example', later, {
      max: PAIR_MAX,
      coalesceMs: 0,
      ttlMs: PAIR_TTL_MS,
    })
    assert.equal(r.ok, true)
    assert.equal(map.has('https://fresh.example'), true)
  })

  it('mine ttl is 15 minutes', () => {
    assert.equal(MINE_TTL_MS, 15 * 60_000)
  })

  it('stores are independent of TCP peer (from_origin only)', () => {
    const stores = createLimitStores()
    // Simulate many requests from 127.0.0.1 with different from_origin
    const now = Date.now()
    for (let i = 0; i < 5; i++) {
      const r = ingestByOrigin(stores.pairs, `https://x${i}.example`, now, {
        max: PAIR_MAX,
        coalesceMs: PAIR_COALESCE_MS,
        ttlMs: PAIR_TTL_MS,
      })
      assert.equal(r.ok, true)
    }
    assert.equal(stores.pairs.size, 5)
  })
})
