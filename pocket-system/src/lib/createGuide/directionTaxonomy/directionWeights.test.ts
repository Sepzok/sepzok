import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  directionL1Weight,
  directionNodeWeight,
  mulberry32,
  weightedPick,
} from './directionWeights.ts'

describe('directionWeights', () => {
  it('exposes fixed L1 and node weights; unknown labels default to 1', () => {
    assert.equal(directionL1Weight('生活'), 4)
    assert.equal(directionL1Weight('工具'), 4)
    assert.equal(directionL1Weight('资讯'), 1)
    assert.equal(directionL1Weight('创意'), 1)
    assert.equal(directionL1Weight('未登记'), 1)

    assert.equal(directionNodeWeight('出门'), 3)
    assert.equal(directionNodeWeight('通勤'), 3)
    assert.equal(directionNodeWeight('用餐'), 3)
    assert.equal(directionNodeWeight('今日'), 3)
    assert.equal(directionNodeWeight('起床'), 1)
  })

  it('weightedPick favors heavier items over many mulberry draws', () => {
    const heavy = { id: 'heavy' }
    const light = { id: 'light' }
    const items = [heavy, light]
    let heavyWins = 0
    const trials = 4000
    for (let salt = 1; salt <= trials; salt++) {
      const rand = mulberry32(salt)
      const picked = weightedPick(
        items,
        (row) => (row.id === 'heavy' ? 4 : 1),
        rand,
      )
      if (picked?.id === 'heavy') heavyWins += 1
    }
    assert.ok(heavyWins / trials > 0.65, `heavy share=${heavyWins / trials}`)
    assert.ok(heavyWins / trials < 0.85, `heavy share=${heavyWins / trials}`)
  })
})