import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, describe, it } from 'node:test'
import {
  createService,
  injectServicePairOffer,
  rejectServicePair,
  servicePairInbox,
  startService,
  stopService,
} from '../lib/supervisor.mjs'

describe('sepzok-saas pair inbox (scanned node confirm)', () => {
  /** @type {string} */
  let home = ''

  after(async () => {
    if (home) {
      try {
        await stopService({ name: 'pair-e2e', home })
      } catch {
        /* */
      }
      await rm(home, { recursive: true, force: true })
    }
  })

  it('inject → inbox → reject clears offer without owner_token leak', async () => {
    home = await mkdtemp(join(tmpdir(), 'saas-pair-'))
    createService({
      name: 'pair-e2e',
      httpsOrigin: 'https://pair-e2e.example',
      home,
    })
    await startService({ name: 'pair-e2e', home })
    const injected = await injectServicePairOffer({
      name: 'pair-e2e',
      home,
      fromOrigin: 'https://phone.example',
      pairCode: '424242',
      displayName: 'Phone',
      offerId: 'po_unit_1',
    })
    assert.equal(injected.offer_id, 'po_unit_1')
    const inbox = await servicePairInbox({ name: 'pair-e2e', home })
    assert.equal(inbox.offers.length, 1)
    assert.equal(inbox.offers[0].pair_code, '424242')
    const blob = JSON.stringify(inbox)
    assert.doesNotMatch(blob, /owner_token/)
    await rejectServicePair({
      name: 'pair-e2e',
      home,
      offerId: 'po_unit_1',
    })
    const empty = await servicePairInbox({ name: 'pair-e2e', home })
    assert.equal(empty.offers.length, 0)
  })
})
