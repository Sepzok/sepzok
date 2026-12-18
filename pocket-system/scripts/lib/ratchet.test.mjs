import assert from 'node:assert/strict'
import test from 'node:test'
import { compareRatchet } from './ratchet.mjs'
import { DENY } from '../check-zh-calque.mjs'

test('ratchet flags growth, new metrics and stale baselines', () => {
  const r = compareRatchet({ a: 3, b: 1, c: 2, d: 0 }, { a: 2, b: 2, c: 2 })
  assert.deepEqual(r.over, ['a: 3 > baseline 2'])
  assert.deepEqual(r.stale, ['b: 1 < baseline 2'])
  assert.deepEqual(compareRatchet({ n: 1 }, {}).over, ['n: 1 (no baseline)'])
})

test('zh calque deny-list has no single-character entries', () => {
  for (const phrase of DENY) assert.ok([...phrase].length >= 2, phrase)
})
