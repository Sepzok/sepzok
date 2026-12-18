import assert from 'node:assert/strict'
import { afterEach, beforeEach, describe, it } from 'node:test'
import { installChannelSlot } from '../capability/query.ts'
import {
  isByokUiEnabled,
  isByokUiUnlocked,
  setByokUiEnabled,
} from './byokUi.ts'

const memory = new Map<string, string>()

function installLocalStorageMock() {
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

beforeEach(() => {
  installChannelSlot({ capabilities: { 'ai.byok': 'on' } })
})

afterEach(() => {
  memory.clear()
  installChannelSlot(null)
})

describe('isByokUiUnlocked', () => {
  it('stays locked only when opt-in is explicitly off', () => {
    assert.equal(
      isByokUiUnlocked({
        byokUiEnabled: false,
        officialAiAvailable: true,
      }),
      false,
    )
  })

  it('unlocks BYOK when the AI-settings opt-in is on', () => {
    assert.equal(
      isByokUiUnlocked({
        byokUiEnabled: true,
        officialAiAvailable: true,
      }),
      true,
    )
  })

  it('does not hide BYOK when official AI is available', () => {
    assert.equal(
      isByokUiUnlocked({
        byokUiEnabled: true,
        officialAiAvailable: true,
      }),
      true,
    )
  })

  it('stays locked when ai.byok is off', () => {
    installChannelSlot(null)
    assert.equal(
      isByokUiUnlocked({
        byokUiEnabled: true,
        officialAiAvailable: true,
      }),
      false,
    )
    installLocalStorageMock()
    setByokUiEnabled(true)
    assert.equal(isByokUiEnabled(), false)
    assert.equal(localStorage.getItem('sepzok.ai.byokUi'), '0')
  })
})

describe('isByokUiEnabled', () => {
  it('defaults visible when nothing is stored, and stays off when closed', () => {
    installLocalStorageMock()
    assert.equal(isByokUiEnabled(), true)
    setByokUiEnabled(false)
    assert.equal(isByokUiEnabled(), false)
  })

  it('persists the AI-settings toggle', () => {
    installLocalStorageMock()
    setByokUiEnabled(true)
    assert.equal(isByokUiEnabled(), true)
    setByokUiEnabled(false)
    assert.equal(isByokUiEnabled(), false)
  })

  it('migrates legacy geek mode once', () => {
    installLocalStorageMock()
    memory.set(
      'sepzok.cloud.prefs.v1',
      JSON.stringify({ enabled: false, userMode: 'geek' }),
    )
    assert.equal(isByokUiEnabled(), true)
    assert.equal(localStorage.getItem('sepzok.ai.byokUi'), '1')
  })
})
