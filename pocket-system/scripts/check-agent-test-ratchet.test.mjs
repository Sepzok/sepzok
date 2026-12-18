import assert from 'node:assert/strict'
import test from 'node:test'
import { compareRed, parseRed } from './check-agent-test-ratchet.mjs'

test('red-suite ratchet separates new failures from fixed debt', () => {
  const red = parseRed('ok 1 - a\nnot ok 2 - b\nnot ok 3 - c\n    not ok 1 - nested\n')
  assert.deepEqual([...red].sort(), ['b', 'c'])
  const r = compareRed(red, new Set(['c', 'd']))
  assert.deepEqual(r.fresh, ['b'])
  assert.deepEqual(r.fixed, ['d'])
})
