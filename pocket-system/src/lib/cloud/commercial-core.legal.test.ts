import assert from 'node:assert/strict'
import { afterEach, describe, it } from 'node:test'
import {
  CloudNotConfiguredError,
  needsLegalReconsent,
  requireCloud,
  requireRoutedCloud,
} from './commercial-core.ts'
import {
  setLegalAccepted,
  setServiceProfile,
} from './serviceProfile.ts'
import { saveCloudUiPrefs } from './prefs.ts'

const memory = new Map<string, string>()

function installLocalStorageMock() {
  memory.clear()
  const store: Storage = {
    get length() {
      return memory.size
    },
    clear() {
      memory.clear()
    },
    getItem(key: string) {
      return memory.has(key) ? memory.get(key)! : null
    },
    key(index: number) {
      return [...memory.keys()][index] ?? null
    },
    removeItem(key: string) {
      memory.delete(key)
    },
    setItem(key: string, value: string) {
      memory.set(key, String(value))
    },
  }
  Object.defineProperty(globalThis, 'localStorage', {
    value: store,
    configurable: true,
    writable: true,
  })
}

afterEach(() => {
  memory.clear()
})

describe('requireCloud legal gate (commercial-core)', () => {
  it('throws when legal not accepted on official even if online enabled', () => {
    installLocalStorageMock()
    setServiceProfile('official')
    saveCloudUiPrefs({
      enabled: true,
      privacyAccepted: false,
      userMode: 'standard',
    })
    assert.throws(
      () => requireRoutedCloud('account'),
      (err: unknown) =>
        err instanceof CloudNotConfiguredError &&
        err.code === 'legal_reconsent_required' &&
        /协议|agree/i.test(String((err as Error).message)),
    )
  })

  it('passes legal gate after setLegalAccepted on official', () => {
    installLocalStorageMock()
    setServiceProfile('official')
    saveCloudUiPrefs({
      enabled: true,
      privacyAccepted: true,
      userMode: 'standard',
    })
    setLegalAccepted(true)
    assert.doesNotThrow(() => requireRoutedCloud('account'))
    assert.equal(needsLegalReconsent(), false)
  })

  it('lets selfhost use account, cloud_fn, and cloud-cap sync without 随造协议; official-only features stay closed', () => {
    installLocalStorageMock()
    setServiceProfile('selfhost', {
      selfhostApiBase: 'https://api.example.com',
    })
    saveCloudUiPrefs({
      enabled: true,
      privacyAccepted: false,
      userMode: 'standard',
    })
    assert.doesNotThrow(() => requireCloud('account'))
    assert.doesNotThrow(() => requireCloud('cloud_fn'))
    assert.doesNotThrow(() => requireCloud('sync'))
    assert.doesNotThrow(() => requireCloud('process_host'))
    assert.equal(needsLegalReconsent(), false)
    assert.throws(() => requireCloud('llm_proxy'), CloudNotConfiguredError)
    assert.throws(() => requireCloud('app_backup'), CloudNotConfiguredError)
    assert.throws(() => requireCloud('diagnostic_intake'), CloudNotConfiguredError)
    assert.throws(() => requireCloud('web_search'), CloudNotConfiguredError)
    assert.throws(() => requireCloud('speech'), CloudNotConfiguredError)
  })

  it('lets a routed mine backend skip official legal and the active-profile enabled flag', () => {
    installLocalStorageMock()
    setServiceProfile('official')
    saveCloudUiPrefs({
      enabled: false,
      privacyAccepted: false,
      userMode: 'standard',
    })
    assert.throws(() => requireCloud('cloud_fn'), CloudNotConfiguredError)
    assert.doesNotThrow(() =>
      requireRoutedCloud('cloud_fn', 'cloud-selfhost:home'),
    )
    assert.doesNotThrow(() =>
      requireRoutedCloud('sync', 'cloud-selfhost:home'),
    )
    assert.throws(
      () => requireRoutedCloud('llm_proxy', 'cloud-selfhost:home'),
      CloudNotConfiguredError,
    )
  })
})
