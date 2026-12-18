import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { afterEach, describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import {
  cloudStoreDebugReason,
  hostSecretGet,
  hostSecretRemove,
  hostSecretSet,
  installSecretStoreTestAdapter,
  isAllowedSecureKvKey,
} from './secureKv.ts'

const here = dirname(fileURLToPath(import.meta.url))

const memory = new Map<string, string>()

function installLs() {
  const store: Storage = {
    get length() {
      return memory.size
    },
    clear() {
      memory.clear()
    },
    getItem(key) {
      return memory.has(key) ? memory.get(key)! : null
    },
    key(i) {
      return [...memory.keys()][i] ?? null
    },
    removeItem(key) {
      memory.delete(key)
    },
    setItem(key, value) {
      memory.set(key, value)
    },
  }
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: store,
  })
}

describe('secureKv', () => {
  afterEach(() => {
    installSecretStoreTestAdapter(null)
    memory.clear()
  })

  it('uses localStorage when native store is absent', () => {
    installLs()
    hostSecretSet('sepzok.settings.v1', '{"apiKey":"sk"}')
    assert.equal(hostSecretGet('sepzok.settings.v1'), '{"apiKey":"sk"}')
    hostSecretRemove('sepzok.settings.v1')
    assert.equal(hostSecretGet('sepzok.settings.v1'), null)
  })

  it('prefers the native adapter and drops settings from the WebView copy', () => {
    installLs()
    const native = new Map<string, string>()
    installSecretStoreTestAdapter({
      get: (key) => native.get(key) ?? null,
      set: (key, value) => {
        native.set(key, value)
      },
      remove: (key) => {
        native.delete(key)
      },
    })
    memory.set('sepzok.settings.v1', 'from-ls')
    assert.equal(hostSecretGet('sepzok.settings.v1'), 'from-ls')
    assert.equal(native.get('sepzok.settings.v1'), 'from-ls')
    assert.equal(memory.has('sepzok.settings.v1'), false)
    hostSecretSet('sepzok.settings.v1', 'next')
    assert.equal(native.get('sepzok.settings.v1'), 'next')
    assert.equal(memory.has('sepzok.settings.v1'), false)
  })

  it('restores from the WebView backup when native get is empty', () => {
    installLs()
    const native = new Map<string, string>()
    installSecretStoreTestAdapter({
      get: (key) => native.get(key) ?? null,
      set: (key, value) => {
        native.set(key, value)
      },
      remove: (key) => {
        native.delete(key)
      },
    })
    memory.set('sepzok.cloud.sessionToken', 'ls-backup')
    assert.equal(hostSecretGet('sepzok.cloud.sessionToken'), 'ls-backup')
    assert.equal(native.get('sepzok.cloud.sessionToken'), 'ls-backup')
    native.clear()
    assert.equal(hostSecretGet('sepzok.cloud.sessionToken'), 'ls-backup')
    assert.equal(native.get('sepzok.cloud.sessionToken'), 'ls-backup')
    hostSecretSet('sepzok.cloud.refreshToken', 'refresh-backup')
    assert.equal(memory.get('sepzok.cloud.refreshToken'), 'refresh-backup')
  })

  it('falls back to the WebView copy when native get throws', () => {
    installLs()
    memory.set('sepzok.cloud.sessionToken', 'from-ls')
    installSecretStoreTestAdapter({
      get: () => {
        throw new Error('keystore gone')
      },
      set: () => {},
      remove: () => {},
    })
    assert.equal(hostSecretGet('sepzok.cloud.sessionToken'), 'from-ls')
  })

  it('writes the WebView copy when native set throws', () => {
    installLs()
    installSecretStoreTestAdapter({
      get: () => null,
      set: () => {
        throw new Error('keystore write failed')
      },
      remove: () => {},
    })
    hostSecretSet('sepzok.cloud.sessionToken', 'keep-me')
    assert.equal(memory.get('sepzok.cloud.sessionToken'), 'keep-me')
  })

  it('maps unread store keys to short debug reasons', () => {
    assert.equal(cloudStoreDebugReason('sepzok.cloud.sessionToken'), 'session')
    assert.equal(cloudStoreDebugReason('sepzok.cloud.refreshToken'), 'refresh')
    assert.equal(cloudStoreDebugReason('sepzok.cloud.account.v1'), 'account')
    assert.equal(cloudStoreDebugReason('sepzok.cloud.other'), 'secret')
  })

  it('allows current and sepzap parked keys; rejects older gens', () => {
    assert.equal(isAllowedSecureKvKey('sepzok.settings.v1'), true)
    assert.equal(isAllowedSecureKvKey('sepzok.settings.v1::anonymous'), true)
    assert.equal(isAllowedSecureKvKey('sepzod.settings.v1'), true)
    assert.equal(isAllowedSecureKvKey('sepzod.settings.v1::anonymous'), true)
    assert.equal(isAllowedSecureKvKey('zaoget.settings.v1'), false)
    assert.equal(isAllowedSecureKvKey('pocket.settings.v1'), false)
    assert.equal(isAllowedSecureKvKey('sepzok.cloud.sessionToken::anonymous'), false)
    assert.equal(isAllowedSecureKvKey('sepzod.settings.v1::../x'), false)
  })

  it('migrates leftover sepzod.settings to sepzok.settings and removes leftover', () => {
    installLs()
    const native = new Map<string, string>()
    native.set('sepzod.settings.v1', '{"apiKey":"sk"}')
    installSecretStoreTestAdapter({
      get: (key) => native.get(key) ?? null,
      set: (key, value) => {
        native.set(key, value)
      },
      remove: (key) => {
        native.delete(key)
      },
    })
    assert.equal(hostSecretGet('sepzok.settings.v1'), '{"apiKey":"sk"}')
    assert.equal(native.get('sepzok.settings.v1'), '{"apiKey":"sk"}')
    assert.equal(native.has('sepzod.settings.v1'), false)
  })

  it('caches absent leftover sepzod keys so missing reads do not re-query native twice', () => {
    installLs()
    const gets: string[] = []
    installSecretStoreTestAdapter({
      get: (key) => {
        gets.push(key)
        return null
      },
      set: () => {},
      remove: () => {},
    })
    assert.equal(hostSecretGet('sepzok.settings.v1'), null)
    assert.deepEqual(gets, ['sepzok.settings.v1', 'sepzod.settings.v1'])
    gets.length = 0
    assert.equal(hostSecretGet('sepzok.settings.v1'), null)
    assert.deepEqual(gets, ['sepzok.settings.v1'])
  })

  it('remove does not throw when the native adapter rejects the key', () => {
    installLs()
    installSecretStoreTestAdapter({
      get: () => null,
      set: () => {},
      remove: () => {
        throw new Error('secure kv key not allowed')
      },
    })
    hostSecretRemove('sepzok.settings.v1')
  })

  it('keeps native allowlists aligned with sepzod + sepzap only', () => {
    const kotlin = readFileSync(
      join(
        here,
        '../../../apps/mobile-shell/android/app/src/main/java/app/sepzok/runtime/store/SecureStoreCore.kt',
      ),
      'utf8',
    )
    const swift = readFileSync(
      join(here, '../../../apps/ios-shell/Sepzok/Store/SecureStoreCore.swift'),
      'utf8',
    )
    assert.match(kotlin, /"sepzok\.settings\.v1"/)
    assert.match(kotlin, /"sepzap\.settings\.v1"/)
    assert.doesNotMatch(kotlin, /"pocket\.settings\.v1"/)
    assert.doesNotMatch(kotlin, /"zaoget\.settings\.v1"/)
    assert.doesNotMatch(kotlin, /"suyzoy\.settings\.v1"/)
    assert.match(swift, /"sepzok\.settings\.v1"/)
    assert.match(swift, /"sepzap\.settings\.v1"/)
    assert.doesNotMatch(swift, /"pocket\.settings\.v1"/)
    assert.doesNotMatch(swift, /"zaoget\.settings\.v1"/)
  })
})
