import assert from 'node:assert/strict'
import { afterEach, beforeEach, describe, it } from 'node:test'
import { installSecretStoreTestAdapter } from '../durableStore/secureKv.ts'
import {
  bindHostCapabilitySheet,
  closeHostCapabilitySheet,
  maybeOfferHostCapabilitySheetAfterHold,
  requestHostCapabilitySheet,
  resetHostCapabilitySheetDismissedForTests,
} from './capabilitySheet.ts'

const mem = new Map<string, string>()

function installStorage(): void {
  mem.clear()
  ;(globalThis as { localStorage?: Storage }).localStorage = {
    get length() {
      return mem.size
    },
    clear() {
      mem.clear()
    },
    getItem(key: string) {
      return mem.has(key) ? mem.get(key)! : null
    },
    setItem(key: string, value: string) {
      mem.set(key, value)
    },
    removeItem(key: string) {
      mem.delete(key)
    },
    key() {
      return null
    },
  } as Storage
}

describe('capabilitySheet maybeOffer', { concurrency: false }, () => {
  beforeEach(() => {
    installStorage()
    installSecretStoreTestAdapter({
      get: (key) => mem.get(key) ?? null,
      set: (key, value) => {
        mem.set(key, value)
      },
      remove: (key) => {
        mem.delete(key)
      },
    })
    resetHostCapabilitySheetDismissedForTests()
  })

  afterEach(() => {
    installSecretStoreTestAdapter(null)
    bindHostCapabilitySheet(null)
    mem.clear()
  })

  it('offers once while path is none, then stays closed after dismiss', () => {
    const seen: string[] = []
    bindHostCapabilitySheet((open, focus) => {
      if (open) seen.push(focus)
    })
    assert.equal(maybeOfferHostCapabilitySheetAfterHold('asr'), true)
    assert.deepEqual(seen, ['asr'])
    closeHostCapabilitySheet()
    assert.equal(maybeOfferHostCapabilitySheetAfterHold('asr'), false)
    assert.deepEqual(seen, ['asr'])
    requestHostCapabilitySheet('tts')
    assert.deepEqual(seen, ['asr', 'tts'])
  })
})
