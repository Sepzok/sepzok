import { readRunnerFrameSource } from '../../../scripts/lib/read-app-source.mjs'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import {
  applyIosStoreWebTierOptions,
  IOS_STORE_WEB_TIER_OFF_KEYS,
} from './iosStoreWebTier.ts'

const here = dirname(fileURLToPath(import.meta.url))

describe('iosStoreWebTier', () => {
  it('zeros host bridges and drops cloudApiBase when enabled', () => {
    const next = applyIosStoreWebTierOptions(
      {
        capabilityBridge: true,
        lanBridge: true,
        mediaBridge: true,
        deviceBridge: true,
        cloudApiBase: 'https://example.test',
        storageSnapshot: { a: '1' },
      },
      true,
    )
    for (const key of IOS_STORE_WEB_TIER_OFF_KEYS) {
      assert.equal(next[key], false, key)
    }
    assert.equal('cloudApiBase' in next, false)
    assert.deepEqual(next.storageSnapshot, { a: '1' })
  })

  it('leaves options untouched when disabled', () => {
    const opts = { capabilityBridge: true, cloudApiBase: 'https://x' }
    assert.deepEqual(applyIosStoreWebTierOptions(opts, false), opts)
  })

  it('is wired into RunnerFrame for store Web tier', () => {
    const body = readRunnerFrameSource()
    assert.match(body, /applyIosStoreWebTierOptions/)
  })
})
