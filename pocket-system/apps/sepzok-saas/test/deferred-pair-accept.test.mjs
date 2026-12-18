import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, describe, it } from 'node:test'
import {
  acceptServicePair,
  createService,
  injectServicePairOffer,
  servicePairInbox,
  startService,
  stopService,
} from '../lib/supervisor.mjs'

describe('sepzok-saas deferred pair accept (phone inbound blocked)', () => {
  /** @type {string} */
  let home = ''

  after(async () => {
    if (home) {
      try {
        await stopService({ name: 'defer-pair', home })
      } catch {
        /* */
      }
      await rm(home, { recursive: true, force: true })
    }
  })

  it('Allow stashes decision when initiator is unreachable; claim completes bond', async () => {
    home = await mkdtemp(join(tmpdir(), 'saas-defer-pair-'))
    createService({
      name: 'defer-pair',
      httpsOrigin: 'https://defer-pair.example',
      home,
    })
    const started = await startService({ name: 'defer-pair', home })
    assert.ok(started.replicaPort)
    const offerId = 'po_defer_1'
    // Unreachable LAN origin — Accept dial must fail with fetch failed / ECONNREFUSED.
    await injectServicePairOffer({
      name: 'defer-pair',
      home,
      fromOrigin: 'http://127.0.0.1:1',
      pairCode: '656523',
      displayName: 'Redmi Note 8',
      offerId,
    })
    const accepted = await acceptServicePair({
      name: 'defer-pair',
      home,
      offerId,
    })
    assert.equal(accepted.ok, true)
    assert.equal(accepted.deferred, true)
    const empty = await servicePairInbox({ name: 'defer-pair', home })
    assert.equal(empty.offers.length, 0)

    const decision = await fetch(
      `http://127.0.0.1:${started.replicaPort}/v1/replica/pair-offers/${offerId}/owner-decision`,
    ).then((r) => r.json())
    assert.equal(decision.status, 'accepted')
    assert.ok(String(decision.owner_token || '').length > 8)

    const claim = await fetch(
      `http://127.0.0.1:${started.replicaPort}/v1/replica/pair-offers/${offerId}/claim`,
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          from_origin: 'http://127.0.0.1:1',
          owner_token: 'phone_owner_token_test',
          anonymous_id: 'anon_phone',
          short_code: 'PHNE',
        }),
      },
    ).then((r) => r.json())
    assert.equal(claim.ok, true)
    assert.equal(claim.owner_token, decision.owner_token)

    const again = await fetch(
      `http://127.0.0.1:${started.replicaPort}/v1/replica/pair-offers/${offerId}/owner-decision`,
    )
    assert.equal(again.status, 404)
  })
})
