import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  PAGE_TICKET_TTL_MS,
  createPageTicketStore,
  pageBaseForTicket,
  parseTicketPath,
} from '../lib/pageTicket.mjs'

describe('pageTicket', () => {
  it('parses only 32-hex ticket paths', () => {
    const t = 'ab'.repeat(16)
    assert.deepEqual(parseTicketPath(`/v1/p/${t}/space-ui/x`), {
      ticket: t,
      rest: '/space-ui/x',
    })
    assert.deepEqual(parseTicketPath(`/v1/p/${t}`), { ticket: t, rest: '/' })
    assert.equal(parseTicketPath('/v1/p/short/space-ui/x'), null)
    assert.equal(parseTicketPath('/v1/space-ui/x'), null)
    assert.equal(pageBaseForTicket(t), `/v1/p/${t}`)
  })

  it('issues one live ticket per pair and expires it after 12 hours', () => {
    let now = 1_000
    const store = createPageTicketStore({ isPairLive: () => true, now: () => now })
    const a = store.issue('pair1')
    assert.match(a, /^[0-9a-f]{32}$/)
    assert.equal(store.issue('pair1'), a)
    assert.equal(store.size, 1)
    assert.ok(store.resolve(a))
    now += PAGE_TICKET_TTL_MS - 1
    assert.ok(store.resolve(a))
    now += 2
    assert.equal(store.resolve(a), null)
    const b = store.issue('pair1')
    assert.notEqual(b, a)
  })

  it('stops working once the pair is removed', () => {
    const live = new Set(['pair1'])
    const store = createPageTicketStore({ isPairLive: (id) => live.has(id) })
    const t = store.issue('pair1')
    assert.ok(store.resolve(t))
    live.delete('pair1')
    assert.equal(store.resolve(t), null)
  })

  it('keeps loopback ports per ticket', () => {
    const store = createPageTicketStore({ isPairLive: () => true })
    const t1 = store.issue('p1')
    const t2 = store.issue('p2')
    store.allowLoopbackPort(t1, 39188)
    assert.ok(store.resolve(t1).loopbackPorts.has(39188))
    assert.equal(store.resolve(t2).loopbackPorts.has(39188), false)
  })
})
