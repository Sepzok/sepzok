import assert from 'node:assert/strict'
import { test } from 'node:test'
import { parsePayTicket } from './payTicket.ts'

test('parses ticket and expiresAt', () => {
  assert.deepEqual(parsePayTicket({ ticket: 'abc.def', expiresAt: 1_900_000_000_000 }), {
    ticket: 'abc.def',
    expiresAt: 1_900_000_000_000,
  })
})

test('missing or empty ticket throws', () => {
  assert.throws(() => parsePayTicket({ expiresAt: 1 }), /ticket/)
  assert.throws(() => parsePayTicket({ ticket: '', expiresAt: 1 }), /ticket/)
})

test('missing or mistyped expiresAt throws', () => {
  assert.throws(() => parsePayTicket({ ticket: 'x' }), /expiresAt/)
  assert.throws(() => parsePayTicket({ ticket: 'x', expiresAt: '1' }), /expiresAt/)
})

test('non-object body throws', () => {
  assert.throws(() => parsePayTicket(null), /body/)
})
