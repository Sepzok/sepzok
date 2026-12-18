import assert from 'node:assert/strict'
import { afterEach, beforeEach, describe, it } from 'node:test'
import {
  clearOfficialFeedbackEnabled,
  isOfficialFeedbackEnabled,
  isOfficialFeedbackReady,
  resolveBuiltInFeedbackUrl,
  setOfficialFeedbackEnabled,
} from './officialFeedback.ts'

const originalLocalStorage = globalThis.localStorage

function mockLocalStorage() {
  const store = new Map<string, string>()
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem(key: string) {
        return store.has(key) ? store.get(key)! : null
      },
      setItem(key: string, value: string) {
        store.set(key, String(value))
      },
      removeItem(key: string) {
        store.delete(key)
      },
      clear() {
        store.clear()
      },
    },
  })
}

beforeEach(() => {
  mockLocalStorage()
})

afterEach(() => {
  clearOfficialFeedbackEnabled()
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: originalLocalStorage,
  })
})

describe('officialFeedback', () => {
  it('defaults to disabled', () => {
    assert.equal(isOfficialFeedbackEnabled(), false)
  })

  it('toggle enable is explicit and persisted', () => {
    setOfficialFeedbackEnabled(true)
    assert.equal(isOfficialFeedbackEnabled(), true)
    setOfficialFeedbackEnabled(false)
    assert.equal(isOfficialFeedbackEnabled(), false)
  })

  it('resolveBuiltInFeedbackUrl derives from apiBase', () => {
    assert.equal(
      resolveBuiltInFeedbackUrl({
        apiBase: 'https://example.tcloudbase.com/pocket-api/',
      }),
      'https://example.tcloudbase.com/pocket-api/v1/diagnostics/intake',
    )
  })

  it('resolveBuiltInFeedbackUrl prefers explicit feedbackUrl', () => {
    assert.equal(
      resolveBuiltInFeedbackUrl({
        apiBase: 'https://example.tcloudbase.com/pocket-api',
        feedbackUrl: 'https://feedback.example.com/hook',
      }),
      'https://feedback.example.com/hook',
    )
  })

  it('ready requires baked URL and enable (runtime getBuiltIn may be null in OSS tests)', () => {
    setOfficialFeedbackEnabled(true)
    // Without vite-injected env, getBuiltInFeedbackUrl() is null → not ready.
    assert.equal(isOfficialFeedbackReady(), false)
    assert.ok(
      resolveBuiltInFeedbackUrl({
        feedbackUrl: 'https://feedback.example.com/hook',
      }),
    )
  })
})
