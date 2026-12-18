import assert from 'node:assert/strict'
import { afterEach, describe, it } from 'node:test'
import { installChannelSlot } from '../capability/query.ts'
import {
  addSelfhostServer,
  canAutoUploadDiagnostics,
  getActiveCloudBackendId,
  getServiceProfile,
  loadServiceState,
  resolveBackendApiBase,
  resolveServiceApiBase,
  selfhostBackendId,
  setActiveSelfhostId,
  setAutoUploadEnabled,
  setExperienceImproveEnabled,
  saveServiceState,
  setLegalAccepted,
  setServiceProfile,
  isSessionDetailsEnabled,
  setSessionDetailsEnabled,
  subscribeServiceProfile,
  LEGAL_DOCS_VERSION,
  hasLegalAccepted,
} from './serviceProfile.ts'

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

describe('serviceProfile', () => {
  it('defaults to offline without baked API base when BYOK is allowed', () => {
    installLocalStorageMock()
    installChannelSlot({ capabilities: { 'ai.byok': 'on' } })
    assert.equal(getServiceProfile(), 'offline')
    assert.equal(resolveServiceApiBase(), null)
  })

  it('refuses offline when the shipping edition has no BYOK', () => {
    installLocalStorageMock()
    const bus = new EventTarget() as EventTarget & {
      __sepzokShipping?: { capabilities: Record<string, string> }
    }
    bus.__sepzokShipping = { capabilities: { 'ai.byok': 'off' } }
    ;(globalThis as { window: EventTarget }).window = bus
    setServiceProfile('offline')
    assert.equal(getServiceProfile(), 'official')
    localStorage.setItem(
      'sepzok.cloud.service.v1',
      JSON.stringify({
        profile: 'offline',
        selfhostApiBase: '',
        legalAcceptedVersion: null,
        experienceImprove: false,
        autoUpload: false,
      }),
    )
    assert.equal(getServiceProfile(), 'official')
    const stored = JSON.parse(
      localStorage.getItem('sepzok.cloud.service.v1') || '{}',
    ) as { profile?: string }
    assert.equal(stored.profile, 'official')
  })

  it('selfhost uses only user URL', () => {
    installLocalStorageMock()
    setServiceProfile('selfhost', {
      selfhostApiBase: 'https://my.example.com/api/',
    })
    assert.equal(getServiceProfile(), 'selfhost')
    assert.equal(resolveServiceApiBase(), 'https://my.example.com/api')
  })

  it('legal accept tracks version', () => {
    installLocalStorageMock()
    assert.equal(hasLegalAccepted(), false)
    setLegalAccepted(true)
    assert.equal(hasLegalAccepted(), true)
    assert.equal(loadServiceState().legalAcceptedVersion, LEGAL_DOCS_VERSION)
  })

  it('stale legalAcceptedVersion is not accepted', () => {
    installLocalStorageMock()
    localStorage.setItem(
      'sepzok.cloud.service.v1',
      JSON.stringify({
        profile: 'official',
        selfhostApiBase: '',
        legalAcceptedVersion: '1970-01-01',
        experienceImprove: false,
        autoUpload: false,
      }),
    )
    assert.notEqual('1970-01-01', LEGAL_DOCS_VERSION)
    assert.equal(hasLegalAccepted(), false)
    setLegalAccepted(true)
    assert.equal(hasLegalAccepted(), true)
  })

  it('first service-state migration leaves legalAcceptedVersion null', () => {
    installLocalStorageMock()
    localStorage.setItem(
      'sepzok.cloud.prefs.v1',
      JSON.stringify({
        enabled: true,
        privacyAccepted: true,
        userMode: 'standard',
      }),
    )
    // No sepzok.cloud.service.v1 → migrateFromLegacyPrefs
    assert.equal(hasLegalAccepted(), false)
    assert.equal(loadServiceState().legalAcceptedVersion, null)
  })

  it('notifies when profile or selfhost URL changes', () => {
    installLocalStorageMock()
    localStorage.setItem(
      'sepzok.cloud.service.v1',
      JSON.stringify({
        profile: 'offline',
        selfhostApiBase: '',
        legalAcceptedVersion: null,
        experienceImprove: false,
        autoUpload: false,
      }),
    )
    const bus = new EventTarget() as EventTarget & {
      __sepzokShipping?: { capabilities: Record<string, string> }
    }
    bus.__sepzokShipping = { capabilities: { 'ai.byok': 'on' } }
    ;(globalThis as { window: EventTarget }).window = bus
    let n = 0
    const stop = subscribeServiceProfile(() => {
      n += 1
    })
    setServiceProfile('selfhost', {
      selfhostApiBase: 'https://my.example.com/api',
    })
    assert.equal(n, 1)
    setServiceProfile('selfhost', {
      selfhostApiBase: 'https://my.example.com/api',
    })
    assert.equal(n, 1)
    setServiceProfile('selfhost', {
      selfhostApiBase: 'https://other.example.com',
    })
    assert.equal(n, 2)
    stop()
    delete (globalThis as { window?: unknown }).window
  })

  it('migrates a single selfhost URL into a server list', () => {
    installLocalStorageMock()
    setServiceProfile('selfhost', {
      selfhostApiBase: 'https://my.example.com/api/',
    })
    const state = loadServiceState()
    assert.equal(state.activeSelfhostId, 'default')
    assert.equal(state.selfhostServers.length, 1)
    assert.equal(state.selfhostServers[0]?.apiBase, 'https://my.example.com/api')
    assert.equal(resolveServiceApiBase(), 'https://my.example.com/api')
  })

  it('keeps multiple selfhost servers and resolves only the selected id', () => {
    installLocalStorageMock()
    const home = addSelfhostServer({
      apiBase: 'https://home.example/api',
      label: 'home',
    })
    const office = addSelfhostServer({
      apiBase: 'https://office.example/api',
      label: 'office',
    })
    setServiceProfile('selfhost')
    assert.equal(resolveBackendApiBase(selfhostBackendId(home.id)), 'https://home.example/api')
    assert.equal(resolveBackendApiBase(selfhostBackendId(office.id)), 'https://office.example/api')
    assert.equal(resolveBackendApiBase('cloud-selfhost:missing'), null)
    assert.equal(resolveBackendApiBase('cloud-official'), null)
    setActiveSelfhostId(office.id)
    assert.equal(resolveServiceApiBase(), 'https://office.example/api')
    assert.equal(getActiveCloudBackendId(), selfhostBackendId(office.id))
  })

  it('defaults session details off for a new service state', () => {
    installLocalStorageMock()
    assert.equal(isSessionDetailsEnabled(), false)
  })

  it('session details stays off when accepting legal or enabling experience improve', () => {
    installLocalStorageMock()
    setServiceProfile('selfhost', {
      selfhostApiBase: 'https://my.example.com',
    })
    setSessionDetailsEnabled(false)
    assert.equal(isSessionDetailsEnabled(), false)
    setLegalAccepted(true)
    assert.equal(isSessionDetailsEnabled(), false)
    setExperienceImproveEnabled(true)
    assert.equal(isSessionDetailsEnabled(), false)
    setSessionDetailsEnabled(true)
    assert.equal(isSessionDetailsEnabled(), true)
    setExperienceImproveEnabled(false)
    assert.equal(isSessionDetailsEnabled(), false)
    setExperienceImproveEnabled(true)
    assert.equal(isSessionDetailsEnabled(), false)
  })

  it('treats a pre-full-upload session-details flag as off', () => {
    installLocalStorageMock()
    saveServiceState({
      profile: 'selfhost',
      selfhostApiBase: 'https://my.example.com',
      selfhostServers: [],
      activeSelfhostId: null,
      legalAcceptedVersion: null,
      experienceImprove: true,
      autoUpload: false,
      sessionDetails: true,
    })
    assert.equal(isSessionDetailsEnabled(), false)
    setSessionDetailsEnabled(true)
    assert.equal(isSessionDetailsEnabled(), true)
  })

  it('does not keep session content when share diagnostics is off', () => {
    installLocalStorageMock()
    saveServiceState({
      profile: 'selfhost',
      selfhostApiBase: 'https://my.example.com',
      selfhostServers: [],
      activeSelfhostId: null,
      legalAcceptedVersion: null,
      experienceImprove: false,
      autoUpload: false,
      sessionDetails: true,
      sessionDetailsScope: 'full-v1',
    })
    assert.equal(isSessionDetailsEnabled(), false)
    setExperienceImproveEnabled(true)
    assert.equal(isSessionDetailsEnabled(), false)
  })

  it('auto upload requires experience improve', () => {
    installLocalStorageMock()
    setServiceProfile('selfhost', {
      selfhostApiBase: 'https://my.example.com',
    })
    setExperienceImproveEnabled(true)
    setAutoUploadEnabled(true)
    assert.equal(canAutoUploadDiagnostics(), true)
    setExperienceImproveEnabled(false)
    assert.equal(canAutoUploadDiagnostics(), false)
  })
})
