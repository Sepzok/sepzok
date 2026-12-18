import assert from 'node:assert/strict'
import { afterEach, describe, it } from 'node:test'
import { getBackendSessionToken, setBackendSession } from './backendSessions.ts'
import {
  acceptHostedPairOffer,
  attachHostedMineFromOfficial,
  fetchHostedPairInbox,
  rejectHostedPairOffer,
} from './hostedMine.ts'
import {
  getCloudSessionToken,
  setCloudSessionToken,
} from './prefs.ts'
import {
  addSelfhostServer,
  getServiceProfile,
  HOSTED_MINE_SERVER_ID,
  listSelfhostServers,
  resolveBackendApiBase,
  resolveServiceApiBase,
  selfhostBackendId,
  setActiveSelfhostId,
  setServiceProfile,
  upsertHostedMineServer,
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
})

describe('hosted mine client', () => {
  const sgApi = 'https://api.en.sepzok.com'
  const replicaOrigin = (name: string) => sgApi.replace('://api.', `://${name}.peer.`)

  for (const status of ['running', 'sleeping', 'suspended'] as const) {
    it(`keeps the official session without an owner ticket for a ${status} Singapore peer`, async () => {
      installLocalStorageMock()
      setServiceProfile('official')
      setCloudSessionToken('official-token')
      const own = addSelfhostServer({ apiBase: 'https://lan.example' })
      const hosted = selfhostBackendId(HOSTED_MINE_SERVER_ID)
      upsertHostedMineServer({ apiBase: replicaOrigin('previous'), status: 'running' })
      setBackendSession(hosted, { token: 'previous-owner', refreshToken: null })
      const calls: string[] = []
      const result = await attachHostedMineFromOfficial({
        plan: 'pro',
        officialBase: 'https://api.en.sepzok.com',
        officialToken: 'official-token',
        fetchImpl: async (url) => {
          calls.push(String(url))
          return Response.json({ apiBase: replicaOrigin('demo'), status })
        },
      })
      assert.equal(result, 'skipped')
      assert.deepEqual(calls, ['https://api.en.sepzok.com/v1/mine-host'])
      assert.equal(getBackendSessionToken(hosted), null)
      assert.deepEqual(listSelfhostServers().map(row => row.id), [own.id])
      assert.equal(getCloudSessionToken(), 'official-token')
      assert.equal(getServiceProfile(), 'official')
    })
  }

  it('drops a stale Singapore peer after switching accounts without requesting a ticket', async () => {
    installLocalStorageMock()
    setServiceProfile('official')
    for (const plan of ['starter', 'advanced']) {
      upsertHostedMineServer({ apiBase: replicaOrigin('previous'), status: 'running' })
      const result = await attachHostedMineFromOfficial({
        plan, fetchImpl: async () => { throw new Error('unexpected request') },
      })
      assert.equal(result, 'skipped')
      assert.equal(listSelfhostServers().length, 0)
    }
  })

  it('stores one hosted origin and a mine session without leaving 随造服务', async () => {
    installLocalStorageMock()
    setServiceProfile('official')
    setCloudSessionToken('official-token')
    const scanned = addSelfhostServer({
      apiBase: 'https://lan.example',
      label: '家里',
    })
    const calls: { url: string; authorization: string; body: string }[] = []
    const fetchImpl: typeof fetch = async (input, init) => {
      const url = String(input)
      const headers = new Headers(init?.headers)
      const body = typeof init?.body === 'string' ? init.body : ''
      calls.push({
        url,
        authorization: headers.get('authorization') || '',
        body,
      })
      if (url.endsWith('/v1/mine-host')) {
        return new Response(
          JSON.stringify({
            serverId: 'hosted',
            apiBase: 'https://node.example.test',
            status: 'sleeping',
          }),
          { status: 200 },
        )
      }
      if (url.endsWith('/v1/mine-host/ticket')) {
        return new Response(
          JSON.stringify({ ticket: 'ticket-1', apiBase: 'https://node.example.test' }),
          { status: 200 },
        )
      }
      return new Response(
        JSON.stringify({ token: 'mine-token', refreshToken: 'mine-token' }),
        { status: 200 },
      )
    }

    const first = await attachHostedMineFromOfficial({
      plan: 'pro',
      officialBase: 'https://api.sepzok.com',
      officialToken: 'official-token',
      fetchImpl,
    })
    const second = await attachHostedMineFromOfficial({
      plan: 'pro',
      officialBase: 'https://api.sepzok.com',
      officialToken: 'official-token',
      fetchImpl,
    })
    assert.equal(first, 'attached')
    assert.equal(second, 'attached')
    assert.equal(getServiceProfile(), 'official')
    assert.equal(getCloudSessionToken(), 'official-token')
    const hosted = listSelfhostServers().filter((row) => row.id === HOSTED_MINE_SERVER_ID)
    assert.equal(hosted.length, 1)
    assert.equal(hosted[0]?.apiBase, 'https://node.example.test')
    const still = listSelfhostServers().find((row) => row.id === scanned.id)
    assert.equal(still?.apiBase, 'https://lan.example')
    assert.equal(
      getBackendSessionToken(selfhostBackendId(HOSTED_MINE_SERVER_ID)),
      'mine-token',
    )
    assert.equal(getBackendSessionToken(selfhostBackendId(scanned.id)), null)
    const mineCall = calls.find((row) => row.url.includes('/v1/mine/owner-session'))
    assert.ok(mineCall)
    assert.equal(mineCall?.authorization, '')
    assert.match(mineCall?.body || '', /ticket-1/)
    assert.doesNotMatch(mineCall?.body || '', /official-token/)
  })

  it('does not request a ticket for a free account and stops the hosted origin', async () => {
    installLocalStorageMock()
    setServiceProfile('official')
    const calls: string[] = []
    const fetchImpl: typeof fetch = async (input) => {
      const url = String(input)
      calls.push(url)
      return new Response(
        JSON.stringify({
          apiBase: 'https://node.example.test',
          status: 'suspended',
        }),
        { status: 200 },
      )
    }
    const result = await attachHostedMineFromOfficial({
      plan: 'free',
      officialBase: 'https://api.sepzok.com',
      officialToken: 'official-token',
      fetchImpl,
    })
    assert.equal(result, 'suspended')
    assert.equal(calls.some((url) => url.includes('/ticket')), false)
    assert.equal(calls.some((url) => url.includes('/v1/mine/owner-session')), false)
    assert.equal(
      resolveBackendApiBase(selfhostBackendId(HOSTED_MINE_SERVER_ID)),
      null,
    )
    assert.equal(getServiceProfile(), 'official')
  })

  it('skips attach when hosted nodes are switched off on the official side', async () => {
    installLocalStorageMock()
    setServiceProfile('official')
    const calls: string[] = []
    const fetchImpl: typeof fetch = async (input) => {
      calls.push(String(input))
      return new Response(JSON.stringify({ enabled: false }), { status: 200 })
    }
    const result = await attachHostedMineFromOfficial({
      plan: 'pro',
      officialBase: 'https://api.sepzok.com',
      officialToken: 'official-token',
      fetchImpl,
    })
    assert.equal(result, 'skipped')
    assert.equal(calls.length, 1)
    assert.equal(calls.some((url) => url.includes('/ticket')), false)
    assert.equal(
      resolveBackendApiBase(selfhostBackendId(HOSTED_MINE_SERVER_ID)),
      null,
    )
  })

  it('stops requests when the active service is the suspended hosted origin', () => {
    installLocalStorageMock()
    setServiceProfile('official')
    upsertHostedMineServer({
      apiBase: 'https://node.example.test',
      status: 'suspended',
    })
    setActiveSelfhostId(HOSTED_MINE_SERVER_ID)
    setServiceProfile('selfhost')
    assert.equal(resolveServiceApiBase(), null)
    assert.equal(resolveBackendApiBase(selfhostBackendId(HOSTED_MINE_SERVER_ID)), null)
  })

  it('pair inbox / accept / reject use official mine-host routes', async () => {
    installLocalStorageMock()
    setServiceProfile('official')
    setCloudSessionToken('official-token')
    const calls: string[] = []
    const fetchImpl: typeof fetch = async (input, init) => {
      const url = String(input)
      calls.push(`${init?.method || 'GET'} ${url}`)
      if (url.endsWith('/v1/mine-host/pair-inbox')) {
        return new Response(
          JSON.stringify({
            offers: [
              {
                offer_id: 'po1',
                from_origin: 'https://phone.example',
                display_name: 'Phone',
                pair_code: '112233',
              },
            ],
          }),
          { status: 200 },
        )
      }
      if (url.endsWith('/v1/mine-host/accept-pair')) {
        return new Response(JSON.stringify({ ok: true }), { status: 200 })
      }
      if (url.endsWith('/v1/mine-host/reject-pair')) {
        return new Response(JSON.stringify({ ok: true }), { status: 200 })
      }
      return new Response('nope', { status: 404 })
    }
    const offers = await fetchHostedPairInbox({
      officialBase: 'https://api.example',
      officialToken: 'official-token',
      fetchImpl,
    })
    assert.equal(offers.length, 1)
    assert.equal(offers[0]?.offer_id, 'po1')
    await acceptHostedPairOffer('po1', {
      officialBase: 'https://api.example',
      officialToken: 'official-token',
      fetchImpl,
    })
    await rejectHostedPairOffer('po1', {
      officialBase: 'https://api.example',
      officialToken: 'official-token',
      fetchImpl,
    })
    assert.ok(calls.some((c) => c.includes('pair-inbox')))
    assert.ok(calls.some((c) => c.includes('accept-pair')))
    assert.ok(calls.some((c) => c.includes('reject-pair')))
  })

  it('pair inbox returns empty when not signed in', async () => {
    installLocalStorageMock()
    setServiceProfile('official')
    const offers = await fetchHostedPairInbox({
      officialBase: 'https://api.example',
      officialToken: '',
      fetchImpl: async () => {
        throw new Error('should not fetch')
      },
    })
    assert.deepEqual(offers, [])
  })
})
