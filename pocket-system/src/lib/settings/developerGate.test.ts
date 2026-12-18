import assert from 'node:assert/strict'
import { afterEach, beforeEach, describe, it } from 'node:test'
import { installChannelSlot } from '../capability/query.ts'
import { setDeveloperMode } from './developerMode.ts'
import { updateSourceUserEditable } from './developerGate.ts'

const store = new Map<string, string>()

beforeEach(() => {
  store.clear()
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: (k: string) => (store.has(k) ? store.get(k)! : null),
      setItem: (k: string, v: string) => {
        store.set(k, String(v))
      },
      removeItem: (k: string) => {
        store.delete(k)
      },
    },
  })
})

afterEach(() => {
  store.clear()
  installChannelSlot(null)
})

function official() {
  installChannelSlot({
    config: { updateHosts: ['packs.example'], updateChannel: 'tip' },
  })
}

function selfHosted() {
  installChannelSlot({
    config: { updateHosts: [], updateChannel: '' },
  })
}

describe('updateSourceUserEditable', () => {
  it('official channel: not editable while developer mode is off', () => {
    official()
    assert.equal(updateSourceUserEditable(), false)
  })

  it('official channel: editable once developer mode is on', () => {
    official()
    setDeveloperMode(true)
    assert.equal(updateSourceUserEditable(), true)
  })

  it('official channel: turning developer mode back off locks it again', () => {
    official()
    setDeveloperMode(true)
    setDeveloperMode(false)
    assert.equal(updateSourceUserEditable(), false)
  })

  it('self-hosted channel: editable without developer mode', () => {
    selfHosted()
    assert.equal(updateSourceUserEditable(), true)
  })
})
