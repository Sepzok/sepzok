import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  INTL_LINKED_SETUP_DISMISS_KEY,
  dismissLinkedSetup,
  readLinkedSetupDismissed,
  settingsPageForLinkedSetup,
  shouldOfferLinkedSetupAtCreate,
} from '../web/intlSetup/linkedSetup.ts'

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

describe('linked setup offer', () => {
  it('maps computer to gateway-pair and nearby to null', () => {
    assert.equal(settingsPageForLinkedSetup('computer'), 'gateway-pair')
    assert.equal(settingsPageForLinkedSetup('nearby'), null)
  })

  it('offers when unpaired and not dismissed; skips when paired or dismissed', async () => {
    assert.equal(
      await shouldOfferLinkedSetupAtCreate({
        dismissed: false,
        paired: false,
        query: null,
      }),
      true,
    )
    assert.equal(
      await shouldOfferLinkedSetupAtCreate({
        dismissed: true,
        paired: false,
        query: null,
      }),
      false,
    )
    assert.equal(
      await shouldOfferLinkedSetupAtCreate({
        dismissed: false,
        paired: true,
        query: null,
      }),
      false,
    )
  })

  it('force query opens even when paired', async () => {
    assert.equal(
      await shouldOfferLinkedSetupAtCreate({
        dismissed: true,
        paired: true,
        forceQuery: true,
      }),
      true,
    )
  })

  it('dismiss persists', () => {
    installLocalStorageMock()
    assert.equal(readLinkedSetupDismissed(), false)
    dismissLinkedSetup()
    assert.equal(readLinkedSetupDismissed(), true)
    assert.equal(memory.get(INTL_LINKED_SETUP_DISMISS_KEY), '1')
  })
})
