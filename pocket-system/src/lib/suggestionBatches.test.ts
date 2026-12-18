import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import {
  allSeenSuggestions,
  appendSuggestionBatch,
  canStepNextBatch,
  canStepPrevBatch,
  currentSuggestionBatch,
  initSuggestionBatches,
  stepSuggestionBatch,
} from './suggestionBatches.ts'

describe('suggestionBatches', () => {
  it('initializes with first batch and dedupes empty/duplicate entries', () => {
    const s = initSuggestionBatches([' 换配色 ', '', '换配色', '加统计'])
    assert.deepEqual(currentSuggestionBatch(s), ['换配色', '加统计'])
    assert.equal(s.batches.length, 1)
    assert.equal(s.index, 0)
    assert.equal(canStepPrevBatch(s), false)
    assert.equal(canStepNextBatch(s), false)
  })

  it('appends refreshed batches, jumps to latest, and allows stepping back and forth', () => {
    let s = initSuggestionBatches(['第一批A', '第一批B'])
    s = appendSuggestionBatch(s, ['第二批A', '第二批B'])
    s = appendSuggestionBatch(s, ['第三批A'])

    assert.equal(s.batches.length, 3)
    assert.equal(s.index, 2)
    assert.deepEqual(currentSuggestionBatch(s), ['第三批A'])
    assert.equal(canStepPrevBatch(s), true)
    assert.equal(canStepNextBatch(s), false)

    // Step back to batch 2
    s = stepSuggestionBatch(s, -1)
    assert.equal(s.index, 1)
    assert.deepEqual(currentSuggestionBatch(s), ['第二批A', '第二批B'])
    assert.equal(canStepPrevBatch(s), true)
    assert.equal(canStepNextBatch(s), true)

    // Step back to batch 1
    s = stepSuggestionBatch(s, -1)
    assert.equal(s.index, 0)
    assert.deepEqual(currentSuggestionBatch(s), ['第一批A', '第一批B'])
    assert.equal(canStepPrevBatch(s), false)
    assert.equal(canStepNextBatch(s), true)

    // Clamping at lower bound
    assert.strictEqual(stepSuggestionBatch(s, -1), s)

    // Step forward again
    s = stepSuggestionBatch(s, 1)
    assert.equal(s.index, 1)
    s = stepSuggestionBatch(s, 1)
    assert.equal(s.index, 2)
    assert.strictEqual(stepSuggestionBatch(s, 1), s)
  })

  it('ignores empty refreshed batches without altering history', () => {
    const s = initSuggestionBatches(['第一批'])
    const next = appendSuggestionBatch(s, ['  ', ''])
    assert.strictEqual(next, s)
  })

  it('collects all previously seen suggestions across batches for deduplication', () => {
    let s = initSuggestionBatches(['换配色', '加统计'])
    s = appendSuggestionBatch(s, ['导出数据', '换配色'])
    assert.deepEqual(allSeenSuggestions(s), ['换配色', '加统计', '导出数据'])
  })
})
