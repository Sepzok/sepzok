import assert from 'node:assert/strict'
import { afterEach, describe, it } from 'node:test'
import { isSepzokOfficialUrl } from '../../../../src/lib/cloud/officialNetwork.ts'
import { prepareOfficialHostedClaim } from './hostedOwnerBind.ts'

const NODE = 'https://node.example.test'
const OTHER = 'https://other.example.test'

function caps(ownerBind: boolean): Response {
  return new Response(
    JSON.stringify({ capabilities: { owner_bind: ownerBind } }),
    { status: 200 },
  )
}

describe('hostedOwnerBind', () => {
  afterEach(() => {
    delete (globalThis as { __POCKET_CLOUD_BUILD__?: boolean }).__POCKET_CLOUD_BUILD__
  })

  it('skips the account API when the paired node does not advertise owner bind', async () => {
    const prep = await prepareOfficialHostedClaim(
      NODE,
      async (url) => {
        assert.equal(String(url), `${NODE}/v1`)
        return caps(false)
      },
      { apiBase: 'https://api.test', networkAllowed: false },
    )
    assert.deepEqual(prep, { ownerBind: false })
  })

  it('skips the permit when the node advertises owner bind and policy is off', async () => {
    ;(globalThis as { __POCKET_CLOUD_BUILD__?: boolean }).__POCKET_CLOUD_BUILD__ = true
    const prep = await prepareOfficialHostedClaim(
      NODE,
      async (url) => {
        const href = String(url)
        if (href === `${NODE}/v1`) return caps(true)
        if (href.endsWith('/v1/mine-host/policy')) {
          return new Response(JSON.stringify({ ownerBind: false }), {
            status: 200,
          })
        }
        throw new Error(`unexpected ${url}`)
      },
      { apiBase: 'https://api.test' },
    )
    assert.deepEqual(prep, { ownerBind: true })
  })

  it('rejects a node that is not the account host when owner bind is on', async () => {
    ;(globalThis as { __POCKET_CLOUD_BUILD__?: boolean }).__POCKET_CLOUD_BUILD__ = true
    await assert.rejects(
      () =>
        prepareOfficialHostedClaim(
          NODE,
          async (url) => {
            const href = String(url)
            if (href === `${NODE}/v1`) return caps(true)
            if (href.endsWith('/v1/mine-host/policy')) {
              return new Response(JSON.stringify({ ownerBind: true }), {
                status: 200,
              })
            }
            if (href.endsWith('/v1/mine-host')) {
              return new Response(JSON.stringify({ apiBase: OTHER }), {
                status: 200,
              })
            }
            throw new Error(`unexpected ${url}`)
          },
          { apiBase: 'https://api.test', token: 'tok' },
        ),
      /mine_claim_not_owner/,
    )
  })

  it('issues a claim permit when the paired node is the account host', async () => {
    ;(globalThis as { __POCKET_CLOUD_BUILD__?: boolean }).__POCKET_CLOUD_BUILD__ = true
    const prep = await prepareOfficialHostedClaim(
      NODE,
      async (url, init) => {
        const href = String(url)
        if (href === `${NODE}/v1`) return caps(true)
        if (href.endsWith('/v1/mine-host/policy')) {
          return new Response(JSON.stringify({ ownerBind: true }), {
            status: 200,
          })
        }
        if (href.endsWith('/v1/mine-host') && !href.includes('claim')) {
          return new Response(JSON.stringify({ apiBase: NODE }), { status: 200 })
        }
        if (href.endsWith('/v1/mine-host/claim-permit')) {
          assert.equal(init?.method, 'POST')
          return new Response(JSON.stringify({ permit: 'p1' }), { status: 200 })
        }
        throw new Error(`unexpected ${url}`)
      },
      { apiBase: 'https://api.test', token: 'tok' },
    )
    assert.deepEqual(prep, { ownerBind: true, claimPermit: 'p1' })
  })

  it('does not refuse a host before fetch when the channel has no official suffixes', async () => {
    assert.equal(isSepzokOfficialUrl('https://nodes.sepzok.com'), false)
    let fetched = false
    await assert.rejects(
      () =>
        prepareOfficialHostedClaim(
          'https://nodes.sepzok.com',
          async () => {
            fetched = true
            throw new Error('must not fetch')
          },
          { networkAllowed: false, apiBase: 'https://api.test', token: 'tok' },
        ),
      /must not fetch/,
    )
    assert.equal(fetched, true)
  })

  it('does not call the account API when the compile flag is missing', async () => {
    delete (globalThis as { __POCKET_CLOUD_BUILD__?: boolean }).__POCKET_CLOUD_BUILD__
    let account = false
    await assert.rejects(
      () =>
        prepareOfficialHostedClaim(
          NODE,
          async (url) => {
            const href = String(url)
            if (href === `${NODE}/v1`) return caps(true)
            account = true
            throw new Error(`unexpected ${url}`)
          },
          { apiBase: 'https://api.test', token: 'tok' },
        ),
      /mine_claim_owner_bind_unavailable/,
    )
    assert.equal(account, false)
  })

  it('does not call the account API when the node requires owner bind and the network is off', async () => {
    let account = false
    await assert.rejects(
      () =>
        prepareOfficialHostedClaim(
          'http://192.168.1.2:8765',
          async (url) => {
            const href = String(url)
            if (href === 'http://192.168.1.2:8765/v1') return caps(true)
            account = true
            throw new Error(`unexpected ${url}`)
          },
          { networkAllowed: false, apiBase: 'https://api.test', token: 'tok' },
        ),
      /mine_claim_owner_bind_unavailable/,
    )
    assert.equal(account, false)
  })
})
