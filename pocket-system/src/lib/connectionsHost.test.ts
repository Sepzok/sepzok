import assert from 'node:assert/strict'
import { afterEach, beforeEach, describe, it } from 'node:test'
import { setLocaleForTests } from './i18n/runtime.ts'
import {
  __setConnectionSecretConfirmForTests,
  CONNECTIONS_STORAGE_KEY,
  getConnection,
  handleConnectionsBridgeRequest,
  isConnectionsBridgeRequest,
  listConnections,
  publishConnection,
  revokeConnection,
} from './connectionsHost.ts'

function memoryStorage() {
  const map = new Map<string, string>()
  return {
    getItem(key: string) {
      return map.has(key) ? map.get(key)! : null
    },
    setItem(key: string, value: string) {
      map.set(key, String(value))
    },
    removeItem(key: string) {
      map.delete(key)
    },
    clear() {
      map.clear()
    },
    key(i: number) {
      return [...map.keys()][i] ?? null
    },
    get length() {
      return map.size
    },
  } as Storage
}

const OWNER = 'app-openclaw'
const OTHER = 'app-kouxin'
const TOKEN = 'user-token-do-not-leak'

describe('pocket.connections host vault', () => {
  const prev = (globalThis as { localStorage?: Storage }).localStorage

  beforeEach(() => {
    setLocaleForTests('zh-CN')
    __setConnectionSecretConfirmForTests(null)
    ;(globalThis as { localStorage: Storage }).localStorage = memoryStorage()
  })

  afterEach(() => {
    __setConnectionSecretConfirmForTests(null)
    if (prev) (globalThis as { localStorage: Storage }).localStorage = prev
    else delete (globalThis as { localStorage?: Storage }).localStorage
  })

  it('isConnectionsBridgeRequest validates shape', () => {
    assert.equal(
      isConnectionsBridgeRequest({
        source: 'sepzap-connections',
        type: 'request',
        id: 1,
        method: 'list',
      }),
      true,
    )
    assert.equal(
      isConnectionsBridgeRequest({
        source: 'sepzap-clipboard',
        type: 'request',
        id: 1,
        method: 'list',
      }),
      false,
    )
  })

  it('publish then list hides payload; the publisher get returns it', async () => {
    const published = await publishConnection(
      {
        kind: 'openclaw',
        label: '电脑助手',
        payload: { qrcode: 'pairKey99', apiBase: 'https://example.com/api', userToken: TOKEN },
      },
      OWNER,
    )
    assert.equal(published.id, 'openclaw')
    const listed = listConnections({ kind: 'openclaw' })
    assert.equal(listed.items.length, 1)
    assert.equal(listed.items[0].id, 'openclaw')
    assert.equal('payload' in listed.items[0], false)
    assert.equal('publisherAppId' in listed.items[0], false)
    assert.doesNotMatch(JSON.stringify(listed), new RegExp(TOKEN))
    const row = await getConnection({ id: 'openclaw' }, OWNER)
    assert.ok(row)
    assert.equal(row.payload.userToken, TOKEN)
    assert.equal(row.payload.qrcode, 'pairKey99')
    assert.equal('publisherAppId' in row, false)
  })

  it('replaces the same id for the same app and can revoke', async () => {
    await publishConnection(
      {
        kind: 'openclaw',
        payload: { qrcode: 'old-key-123' },
      },
      OWNER,
    )
    await publishConnection(
      {
        kind: 'openclaw',
        payload: { qrcode: 'new-key-456', userToken: TOKEN },
      },
      OWNER,
    )
    assert.equal(listConnections({}).items.length, 1)
    assert.equal((await getConnection({ id: 'openclaw' }, OWNER))?.payload.qrcode, 'new-key-456')
    await revokeConnection({ id: 'openclaw' }, OWNER)
    assert.equal(listConnections({}).items.length, 0)
    assert.equal(await getConnection({ id: 'openclaw' }, OWNER), null)
  })

  it('records the host app id and ignores a publisher id from the request', async () => {
    await publishConnection(
      {
        kind: 'openclaw',
        publisherAppId: OTHER,
        payload: { userToken: TOKEN },
      },
      OWNER,
    )
    const raw = (globalThis as { localStorage: Storage }).localStorage.getItem(
      CONNECTIONS_STORAGE_KEY,
    )
    const stored = JSON.parse(String(raw)) as Array<{ publisherAppId?: string }>
    assert.equal(stored[0]?.publisherAppId, OWNER)
    await assert.rejects(
      () => getConnection({ id: 'openclaw' }, OTHER),
      /取消/,
    )
    assert.doesNotMatch(
      String(
        await getConnection({ id: 'openclaw' }, OTHER).catch((err: Error) => err.message),
      ),
      new RegExp(TOKEN),
    )
  })

  it('returns the payload to another app only after the user confirms', async () => {
    await publishConnection(
      { kind: 'openclaw', label: '电脑助手', payload: { userToken: TOKEN } },
      OWNER,
    )
    __setConnectionSecretConfirmForTests(async () => true)
    const row = await getConnection({ id: 'openclaw' }, OTHER)
    assert.equal(row?.payload.userToken, TOKEN)
  })

  it('refuses another app to replace or revoke a saved connection', async () => {
    await publishConnection(
      { kind: 'openclaw', payload: { userToken: TOKEN } },
      OWNER,
    )
    await assert.rejects(
      () =>
        publishConnection(
          { kind: 'openclaw', payload: { userToken: 'replaced-token' } },
          OTHER,
        ),
      /取消/,
    )
    assert.equal((await getConnection({ id: 'openclaw' }, OWNER))?.payload.userToken, TOKEN)
    await assert.rejects(() => revokeConnection({ id: 'openclaw' }, OTHER), /取消/)
    assert.equal(listConnections({}).items.length, 1)
  })

  it('asks before reading a row saved before publisher binding', async () => {
    ;(globalThis as { localStorage: Storage }).localStorage.setItem(
      CONNECTIONS_STORAGE_KEY,
      JSON.stringify([
        {
          id: 'openclaw',
          kind: 'openclaw',
          label: '电脑助手',
          payload: { userToken: TOKEN },
          updatedAt: 1,
        },
      ]),
    )
    await assert.rejects(() => getConnection({ id: 'openclaw' }, OTHER), /取消/)
    __setConnectionSecretConfirmForTests(async () => true)
    assert.equal((await getConnection({ id: 'openclaw' }, OTHER))?.payload.userToken, TOKEN)
  })

  it('handleConnectionsBridgeRequest routes methods for the calling app', async () => {
    const published = await handleConnectionsBridgeRequest(
      {
        source: 'sepzap-connections',
        type: 'request',
        id: 1,
        method: 'publish',
        params: { kind: 'openclaw', payload: { qrcode: 'reuse-key-1', userToken: TOKEN } },
      },
      OWNER,
    )
    assert.deepEqual(published, { id: 'openclaw' })
    const listed = (await handleConnectionsBridgeRequest(
      {
        source: 'sepzap-connections',
        type: 'request',
        id: 2,
        method: 'list',
        params: { kind: 'openclaw' },
      },
      OTHER,
    )) as { items: Array<{ id: string }> }
    assert.equal(listed.items[0].id, 'openclaw')
    assert.doesNotMatch(JSON.stringify(listed), new RegExp(TOKEN))
    const raw = (globalThis as { localStorage: Storage }).localStorage.getItem(
      CONNECTIONS_STORAGE_KEY,
    )
    assert.match(String(raw), /reuse-key-1/)
    await assert.rejects(
      () =>
        handleConnectionsBridgeRequest(
          {
            source: 'sepzap-connections',
            type: 'request',
            id: 3,
            method: 'get',
            params: { id: 'openclaw' },
          },
          OTHER,
        ),
      /取消/,
    )
  })

  it('rejects a bad kind', async () => {
    await assert.rejects(
      () => publishConnection({ kind: 'Open Claw' }, OWNER),
      /种类/,
    )
  })
})
