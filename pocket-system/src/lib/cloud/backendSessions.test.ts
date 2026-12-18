import assert from 'node:assert/strict'
import { afterEach, describe, it } from 'node:test'
import {
  getBackendSessionToken,
  loadBackendSessionToActive,
  persistAndLoadBackendSession,
  setBackendSession,
} from './backendSessions.ts'
import {
  getCloudRefreshToken,
  getCloudSessionToken,
  setCloudRefreshToken,
  setCloudSessionToken,
} from './prefs.ts'
import { installChannelSlot } from '../capability/query.ts'
import { addSelfhostServer, setServiceProfile } from './serviceProfile.ts'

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

afterEach(() => {
  memory.clear()
  installChannelSlot(null)
})

describe('backendSessions', () => {
  it('does not copy one backend token onto another when switching profiles', () => {
    installLocalStorageMock()
    addSelfhostServer({ apiBase: 'https://home.example/api', label: 'home' })
    setServiceProfile('official')
    setCloudSessionToken('official-token')
    assert.equal(getBackendSessionToken('cloud-official'), 'official-token')

    setServiceProfile('selfhost')
    assert.equal(getCloudSessionToken(), null)
    assert.equal(getBackendSessionToken('cloud-official'), 'official-token')
    assert.equal(getBackendSessionToken('cloud-selfhost:home'), null)

    setBackendSession('cloud-selfhost:home', { token: 'home-token' })
    persistAndLoadBackendSession('cloud-official', 'cloud-selfhost:home')
    assert.equal(getCloudSessionToken(), 'home-token')
    assert.equal(getCloudRefreshToken(), null)
    assert.equal(getBackendSessionToken('cloud-official'), 'official-token')
    assert.equal(getBackendSessionToken('cloud-selfhost:home'), 'home-token')
  })

  it('drops refresh when switching to another backend without one', () => {
    installLocalStorageMock()
    addSelfhostServer({ apiBase: 'https://home.example/api', label: 'home' })
    setServiceProfile('official')
    setCloudSessionToken('official-token')
    setCloudRefreshToken('R'.repeat(64))
    setBackendSession('cloud-selfhost:home', { token: 'home-token' })
    loadBackendSessionToActive('cloud-selfhost:home', { replaceRefresh: true })
    assert.equal(getCloudSessionToken(), 'home-token')
    assert.equal(getCloudRefreshToken(), null)
  })

  it('keeps an existing refresh when the loaded row has none', () => {
    installLocalStorageMock()
    setServiceProfile('official')
    const refresh = 'R'.repeat(64)
    setCloudSessionToken('official-token')
    setCloudRefreshToken(refresh)
    setBackendSession('cloud-official', { token: 'official-token' })
    loadBackendSessionToActive('cloud-official')
    assert.equal(getCloudSessionToken(), 'official-token')
    assert.equal(getCloudRefreshToken(), refresh)
  })

  it('keeps the session map when going offline', () => {
    installLocalStorageMock()
    installChannelSlot({ capabilities: { 'ai.byok': 'on' } })
    setServiceProfile('official')
    setCloudSessionToken('official-token')
    setServiceProfile('offline')
    assert.equal(getCloudSessionToken(), null)
    assert.equal(getBackendSessionToken('cloud-official'), 'official-token')
    installChannelSlot(null)
    setServiceProfile('official')
    setCloudSessionToken('official-token')
    setServiceProfile('offline')
    assert.equal(getCloudSessionToken(), 'official-token')
  })
})
