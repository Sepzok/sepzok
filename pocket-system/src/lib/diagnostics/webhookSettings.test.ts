import assert from 'node:assert/strict'
import { afterEach, describe, it } from 'node:test'
import {
  clearWebhookUrl,
  isWebhookConfigured,
  loadWebhookUrl,
  saveWebhookUrl,
  validateWebhookUrl,
} from './webhookSettings.ts'

const originalLocalStorage = globalThis.localStorage

function mockLocalStorage(seed: Record<string, string> = {}) {
  const store = new Map(Object.entries(seed))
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

afterEach(() => {
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: originalLocalStorage,
  })
})

describe('validateWebhookUrl', () => {
  it('allows empty as disabled', () => {
    const v = validateWebhookUrl('  ')
    assert.equal(v.ok, true)
    if (v.ok) {
      assert.equal(v.url, '')
      assert.equal(v.insecureHttp, false)
    }
  })

  it('accepts https', () => {
    const v = validateWebhookUrl('https://hooks.example.com/pocket')
    assert.equal(v.ok, true)
    if (v.ok) {
      assert.equal(v.insecureHttp, false)
      assert.match(v.url, /^https:\/\//)
    }
  })

  it('accepts http with insecure flag', () => {
    const v = validateWebhookUrl('http://127.0.0.1:9999/hook')
    assert.equal(v.ok, true)
    if (v.ok) assert.equal(v.insecureHttp, true)
  })

  it('rejects non-http schemes', () => {
    const v = validateWebhookUrl('javascript:alert(1)')
    assert.equal(v.ok, false)
  })

  it('rejects relative paths', () => {
    const v = validateWebhookUrl('/hooks/local')
    assert.equal(v.ok, false)
  })
})

describe('webhook settings storage', () => {
  it('save/load/clear and configured flag', () => {
    mockLocalStorage()
    assert.equal(isWebhookConfigured(), false)
    saveWebhookUrl('https://example.com/h')
    assert.equal(loadWebhookUrl(), 'https://example.com/h')
    assert.equal(isWebhookConfigured(), true)
    clearWebhookUrl()
    assert.equal(loadWebhookUrl(), '')
    assert.equal(isWebhookConfigured(), false)
  })

  it('save empty clears', () => {
    mockLocalStorage({ 'pocket.diagnostics.webhookUrl': 'https://x.test/h' })
    assert.equal(saveWebhookUrl(''), '')
    assert.equal(loadWebhookUrl(), '')
  })

  it('save throws on invalid url', () => {
    mockLocalStorage()
    assert.throws(() => saveWebhookUrl('not-a-url'), /Webhook/)
  })

  it('refuses reserved Sepzok diagnostic hosts in local build', () => {
    mockLocalStorage()
    assert.throws(
      () => saveWebhookUrl('https://ingest.pocket.app/diagnostics'),
      /线上能力未启用|diagnostic_intake/,
    )
  })
})
