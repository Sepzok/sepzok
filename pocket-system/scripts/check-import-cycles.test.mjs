import assert from 'node:assert/strict'
import { test } from 'node:test'
import { cyclicComponents } from './check-import-cycles.mjs'

test('finds a two-file cycle and ignores a chain', () => {
  const g = new Map([
    ['a', ['b']],
    ['b', ['a', 'c']],
    ['c', []],
  ])
  const comps = cyclicComponents(g)
  assert.equal(comps.length, 1)
  assert.deepEqual([...comps[0]].sort(), ['a', 'b'])
})

test('reports nothing for an acyclic graph', () => {
  const g = new Map([
    ['a', ['b', 'c']],
    ['b', ['c']],
    ['c', []],
  ])
  assert.deepEqual(cyclicComponents(g), [])
})
