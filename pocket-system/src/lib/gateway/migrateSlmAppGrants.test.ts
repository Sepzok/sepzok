import assert from 'node:assert/strict'
import { afterEach, beforeEach, describe, it } from 'node:test'
import {
  SLM_APP_GRANT_MIGRATION_KEY,
  appRequestsSlmChat,
  appsWantingSlm,
  markSlmAppGrantMigrationDone,
  shouldUpsertSlmGrant,
  slmAppGrantMigrationDone,
  slmAppGrantMigrationKey,
  withPersistedSlmRequest,
} from './migrateSlmAppGrants.ts'
import type { GatewayConnectionInfo, GatewayGrant } from './types.ts'
import type { PocketApp } from '../../types.ts'

const memory = new Map<string, string>()
const originalLocalStorage = globalThis.localStorage

function installLocalStorageMock() {
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem(key: string) {
        return memory.has(key) ? memory.get(key)! : null
      },
      setItem(key: string, value: string) {
        memory.set(key, String(value))
      },
      removeItem(key: string) {
        memory.delete(key)
      },
      clear() {
        memory.clear()
      },
    },
  })
}

const slm: GatewayConnectionInfo = {
  id: 'sepzok-reply',
  type: 'http',
  provider: 'ondevice_llm',
  enabled: true,
  label: '本机短答',
  routes: [],
}

beforeEach(() => {
  memory.clear()
  installLocalStorageMock()
})

afterEach(() => {
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: originalLocalStorage,
  })
})

describe('appRequestsSlmChat', () => {
  it('is false when the app never asked for sepzok-reply', () => {
    assert.equal(appRequestsSlmChat(undefined), false)
    assert.equal(
      appRequestsSlmChat([
        { connectionId: 'sepzok-llm', capabilities: ['chat_completions'] },
      ]),
      false,
    )
  })

  it('is true when chat_completions is requested on sepzok-reply', () => {
    assert.equal(
      appRequestsSlmChat([
        { connectionId: 'sepzok-reply', capabilities: ['chat_completions'] },
      ]),
      true,
    )
  })
})

describe('appsWantingSlm', () => {
  it('includes apps that only call sepzok.reply in files', () => {
    const apps = [
      {
        id: 'old',
        name: 'old',
        files: { 'main.js': 'sepzok.reply.chat({ messages: [] })' },
      },
      {
        id: 'other',
        name: 'other',
        files: { 'main.js': 'console.log(1)' },
      },
    ] as unknown as PocketApp[]
    assert.deepEqual(
      appsWantingSlm(apps).map((a) => a.id),
      ['old'],
    )
  })
})

describe('withPersistedSlmRequest', () => {
  it('adds sepzok-reply only when source called it and metadata did not', () => {
    const fromSource = withPersistedSlmRequest({
      id: 'old',
      name: 'old',
      files: { 'main.js': 'sepzok.reply.chat({ messages: [] })' },
    } as unknown as PocketApp)
    assert.deepEqual(fromSource.requestedCapabilities, [
      { connectionId: 'sepzok-reply', capabilities: ['chat_completions'] },
    ])

    const already = {
      id: 'has',
      name: 'has',
      files: { 'main.js': 'sepzok.reply.chat({ messages: [] })' },
      requestedCapabilities: [
        { connectionId: 'sepzok-reply', capabilities: ['chat_completions'] },
        { connectionId: 'sepzok-llm', capabilities: ['chat_completions'] },
      ],
    } as unknown as PocketApp
    assert.equal(withPersistedSlmRequest(already), already)
  })
})

describe('shouldUpsertSlmGrant', () => {
  it('is false when the connection is missing or already granted', () => {
    assert.equal(
      shouldUpsertSlmGrant(
        'old-app',
        [{ connectionId: 'sepzok-reply', capabilities: ['chat_completions'] }],
        { connections: [], grants: [] },
      ),
      false,
    )
    const grants: GatewayGrant[] = [
      {
        principal: 'app:old-app',
        connectionId: 'sepzok-reply',
        capabilities: ['chat_completions'],
        enabled: true,
      },
    ]
    assert.equal(
      shouldUpsertSlmGrant(
        'old-app',
        [{ connectionId: 'sepzok-reply', capabilities: ['chat_completions'] }],
        { connections: [slm], grants },
      ),
      false,
    )
  })

  it('is true for an existing app that requested slm but never got a grant', () => {
    assert.equal(
      shouldUpsertSlmGrant(
        'old-app',
        [{ connectionId: 'sepzok-reply', capabilities: ['chat_completions'] }],
        { connections: [slm], grants: [] },
      ),
      true,
    )
  })
})

describe('slmAppGrantMigrationDone', () => {
  it('flips once via the migration key', () => {
    assert.equal(slmAppGrantMigrationDone(), false)
    markSlmAppGrantMigrationDone()
    assert.equal(slmAppGrantMigrationDone(), true)
    assert.equal(localStorage.getItem(slmAppGrantMigrationKey()), '1')
  })

  it('is per workspace: finishing one does not finish another', () => {
    markSlmAppGrantMigrationDone('anonymous')
    assert.equal(slmAppGrantMigrationDone('anonymous'), true)
    assert.equal(slmAppGrantMigrationDone('cloud_u2'), false)
    assert.equal(localStorage.getItem(SLM_APP_GRANT_MIGRATION_KEY), null)
  })
})
