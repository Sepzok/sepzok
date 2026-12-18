import { beforeEach as beforeChannel, afterEach as afterChannel } from 'node:test'
const channel = globalThis as { __POCKET_CLOUD_BUILD__?: boolean }
beforeChannel(() => { channel.__POCKET_CLOUD_BUILD__ = true })
afterChannel(() => { delete channel.__POCKET_CLOUD_BUILD__ })
import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  INTL_CLOUD_SETUP_DISMISS_KEY,
  INTL_CLOUD_SETUP_KEY,
  applyCloudSetup,
  dismissCloudSetup,
  readCloudSetupChoice,
  readCloudSetupDismissed,
  settingsPageForCloudSetup,
  shouldOfferCloudSetupAtCreate,
} from './cloudSetup.ts'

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
    configurable: true,
    value: store,
  })
}

describe('cloud setup offer', () => {
  it('does not offer official setup in open builds', () => {
    channel.__POCKET_CLOUD_BUILD__ = false
    assert.equal(shouldOfferCloudSetupAtCreate({ forceQuery: true }), false)
  })

  it('maps options to settings pages', () => {
    assert.equal(settingsPageForCloudSetup('official'), 'online-account')
  })

  it('offers when no access and not dismissed', () => {
    assert.equal(
      shouldOfferCloudSetupAtCreate({
        dismissed: false,
        hasAccess: false,
        query: null,
      }),
      true,
    )
    assert.equal(
      shouldOfferCloudSetupAtCreate({
        dismissed: true,
        hasAccess: false,
        query: null,
      }),
      false,
    )
    assert.equal(
      shouldOfferCloudSetupAtCreate({
        dismissed: false,
        hasAccess: true,
        query: null,
      }),
      false,
    )
  })

  it('apply clears dismiss and sets preferOfficial for official', () => {
    installLocalStorageMock()
    dismissCloudSetup()
    assert.equal(readCloudSetupDismissed(), true)
    assert.throws(() => applyCloudSetup('mine'), /unknown cloud setup/)

    applyCloudSetup('official')
    assert.equal(readCloudSetupChoice(), 'official')
    assert.equal(readCloudSetupDismissed(), false)
    assert.equal(memory.get(INTL_CLOUD_SETUP_KEY), 'official')
    assert.equal(memory.has(INTL_CLOUD_SETUP_DISMISS_KEY), false)
    assert.equal(memory.get('sepzok.cloud.preferOfficial.v1'), '1')
  })

  it('clears legacy mine choice from storage', () => {
    installLocalStorageMock()
    memory.set(INTL_CLOUD_SETUP_KEY, 'mine')
    assert.equal(readCloudSetupChoice(), null)
    assert.equal(memory.has(INTL_CLOUD_SETUP_KEY), false)
  })
})
