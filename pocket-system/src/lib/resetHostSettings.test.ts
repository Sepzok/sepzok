import assert from 'node:assert/strict'
import { afterEach, beforeEach, describe, it } from 'node:test'
import {
  KEEP_HOST_SETTING_KEYS,
  listPocketLocalStorageKeys,
  resetHostSettings,
} from './resetHostSettings.ts'

const originalLocalStorage = globalThis.localStorage

function mockLocalStorage(seed: Record<string, string> = {}) {
  const store = new Map(Object.entries(seed))
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      get length() {
        return store.size
      },
      key(index: number) {
        return [...store.keys()][index] ?? null
      },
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
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: originalLocalStorage,
  })
})

describe('resetHostSettings', () => {
  it('defaults keep-list is the account / pairing / journal set', () => {
    assert.deepEqual(
      [...KEEP_HOST_SETTING_KEYS].sort(),
      [
        'sepzok.cloud.accessIssuedAt',
        'sepzok.cloud.account.v1',
        'sepzok.cloud.backendSessions.v1',
        'sepzok.cloud.diagnosticConsentToken',
        'sepzok.cloud.refreshToken',
        'sepzok.cloud.service.v1',
        'sepzok.cloud.sessionToken',
        'sepzok.diagnostics.journal.v1',
        'sepzok.gateway.v1',
        'sepzok.inviteGate.v1',
        'sepzok.userFeedback.sent.v1',
        'zaoget.cloud.accessIssuedAt',
        'zaoget.cloud.account.v1',
        'zaoget.cloud.backendSessions.v1',
        'zaoget.cloud.diagnosticConsentToken',
        'zaoget.cloud.refreshToken',
        'zaoget.cloud.service.v1',
        'zaoget.cloud.sessionToken',
        'zaoget.diagnostics.journal.v1',
        'zaoget.gateway.v1',
        'zaoget.inviteGate.v1',
        'zaoget.userFeedback.sent.v1',
        'pocket.cloud.accessIssuedAt',
        'pocket.cloud.account.v1',
        'pocket.cloud.backendSessions.v1',
        'pocket.cloud.diagnosticConsentToken',
        'pocket.cloud.refreshToken',
        'pocket.cloud.service.v1',
        'pocket.cloud.sessionToken',
        'pocket.diagnostics.journal.v1',
        'pocket.gateway.v1',
        'pocket.inviteGate.v1',
        'pocket.userFeedback.sent.v1',
      ].sort(),
    )
  })

  it('removes preference keys including unknown future flags', () => {
    mockLocalStorage({
      'pocket.dev.technicalChat': '1',
      'pocket.studio.waitPet': '1',
      'pocket.debug.shell': '1',
      'pocket.settings.v1': '{"apiKey":"sk-x"}',
      'pocket.layout.v1': 'home-v2',
      'pocket.dev.futureFlag': '1',
      'unrelated': 'keep-me',
    })
    const reloads: number[] = []
    const removed = resetHostSettings({ reload: () => reloads.push(1) })
    assert.ok(removed.includes('pocket.dev.technicalChat'))
    assert.ok(removed.includes('pocket.dev.futureFlag'))
    assert.ok(removed.includes('pocket.settings.v1'))
    assert.equal(localStorage.getItem('pocket.dev.technicalChat'), null)
    assert.equal(localStorage.getItem('pocket.dev.futureFlag'), null)
    assert.equal(localStorage.getItem('unrelated'), 'keep-me')
    assert.equal(reloads.length, 1)
  })

  it('keeps login, pairing, invite, journal, and sent feedback', () => {
    mockLocalStorage({
      'sepzok.cloud.sessionToken': 'sess',
      'sepzok.cloud.accessIssuedAt': '1700000000000',
      'sepzok.cloud.refreshToken': 'refresh',
      'sepzok.cloud.account.v1': '{"id":"u1","email":"a@b.c"}',
      'sepzok.cloud.diagnosticConsentToken': 'consent',
      'sepzok.cloud.service.v1': '{"legalAcceptedVersion":"x"}',
      'sepzok.cloud.backendSessions.v1': '{"cloud-official":{"token":"t"}}',
      'pocket.inviteGate.v1': 'ok',
      'pocket.gateway.v1': '{"paired":true}',
      'pocket.cloud.sessionToken': 'legacy-sess',
      'pocket.diagnostics.journal.v1': '[]',
      'pocket.userFeedback.sent.v1': '[]',
      'sepzok.cloud.prefs.v1': JSON.stringify({
        enabled: true,
        privacyAccepted: true,
        userMode: 'geek',
      }),
      'pocket.studio.allowHeavyProjects': '1',
    })
    resetHostSettings({ reload: () => {} })
    assert.equal(localStorage.getItem('sepzok.cloud.sessionToken'), 'sess')
    assert.equal(localStorage.getItem('sepzok.cloud.accessIssuedAt'), '1700000000000')
    assert.equal(
      localStorage.getItem('sepzok.cloud.backendSessions.v1'),
      '{"cloud-official":{"token":"t"}}',
    )
    assert.equal(localStorage.getItem('sepzok.cloud.refreshToken'), 'refresh')
    assert.equal(
      localStorage.getItem('sepzok.cloud.account.v1'),
      '{"id":"u1","email":"a@b.c"}',
    )
    assert.equal(localStorage.getItem('pocket.gateway.v1'), '{"paired":true}')
    assert.equal(localStorage.getItem('pocket.inviteGate.v1'), 'ok')
    assert.equal(localStorage.getItem('pocket.cloud.sessionToken'), 'legacy-sess')
    assert.equal(localStorage.getItem('pocket.diagnostics.journal.v1'), '[]')
    assert.equal(localStorage.getItem('pocket.userFeedback.sent.v1'), '[]')
    assert.equal(localStorage.getItem('pocket.studio.allowHeavyProjects'), null)
    const prefs = JSON.parse(localStorage.getItem('sepzok.cloud.prefs.v1') || '{}')
    assert.equal(prefs.userMode, 'standard')
    assert.equal(prefs.enabled, true)
  })

  it('does not rewrite cloud prefs when signed out', () => {
    mockLocalStorage({
      'sepzok.cloud.prefs.v1': JSON.stringify({
        enabled: false,
        privacyAccepted: false,
        userMode: 'geek',
      }),
    })
    resetHostSettings({ reload: () => {} })
    assert.equal(localStorage.getItem('sepzok.cloud.prefs.v1'), null)
    assert.deepEqual(listPocketLocalStorageKeys(), [])
  })
})
