import { test } from 'node:test'
import assert from 'node:assert/strict'
import { evaluateBudget, median, percentile, summarize } from './startup-budget.mjs'

const BUDGET = {
  relativeRatio: 1.3,
  relativeSlackMs: 200,
  absoluteCapMs: 2000,
  channels: ['android-oss-sideload', 'android-oss-x-sideload'],
}

const sum = (kernel, oss, ossX) => ({
  kernel: { median: kernel },
  'android-oss-sideload': { median: oss },
  'android-oss-x-sideload': { median: ossX },
})

test('median of odd count is the middle value', () => {
  assert.equal(median([9, 1, 5]), 5)
})

test('median of even count averages the two middle values', () => {
  assert.equal(median([4, 1, 3, 2]), 2.5)
})

test('median of a single value is that value', () => {
  assert.equal(median([42]), 42)
})

test('median and percentile throw on empty input', () => {
  assert.throws(() => median([]))
  assert.throws(() => percentile([], 90))
  assert.throws(() => summarize([]))
})

test('nearest-rank p90 picks the expected element', () => {
  const ten = [10, 20, 30, 40, 50, 60, 70, 80, 90, 100]
  // ceil(0.9 * 10) = 9 -> 9th smallest
  assert.equal(percentile(ten, 90), 90)
  // ceil(0.9 * 7) = 7 -> max for seven samples
  assert.equal(percentile([1, 2, 3, 4, 5, 6, 7], 90), 7)
  assert.equal(percentile([5], 90), 5)
})

test('evaluateBudget passes the measured reference numbers', () => {
  // kernel 750 -> limit 1175; 640 and 763 are both under it and under 2000.
  assert.deepEqual(evaluateBudget(sum(750, 640, 763), BUDGET), { ok: true, failures: [] })
})

test('evaluateBudget passes at exactly the relative limit', () => {
  // kernel 1000 -> limit 1500
  assert.equal(evaluateBudget(sum(1000, 1500, 1500), BUDGET).ok, true)
})

test('evaluateBudget fails a channel just over the relative limit', () => {
  const r = evaluateBudget(sum(1000, 1501, 1200), BUDGET)
  assert.equal(r.ok, false)
  assert.equal(r.failures.length, 1)
  assert.match(r.failures[0], /^android-oss-sideload: /)
})

test('evaluateBudget fails a channel over the absolute cap even if relatively fine', () => {
  // kernel 1900 -> limit 2670, so only the 2000 cap applies to 2001
  const r = evaluateBudget(sum(1900, 2001, 1000), BUDGET)
  assert.equal(r.ok, false)
  assert.deepEqual(r.failures.length, 1)
  assert.match(r.failures[0], /absolute cap 2000ms/)
})

test('evaluateBudget reports every failing channel', () => {
  const r = evaluateBudget(sum(100, 900, 900), BUDGET)
  assert.equal(r.ok, false)
  assert.equal(r.failures.length, 2)
})

test('evaluateBudget throws when kernel summary is missing', () => {
  const s = { 'android-oss-sideload': { median: 500 }, 'android-oss-x-sideload': { median: 500 } }
  assert.throws(() => evaluateBudget(s, BUDGET), /missing summary for "kernel"/)
})

test('evaluateBudget throws when a channel summary is missing', () => {
  const s = { kernel: { median: 700 }, 'android-oss-sideload': { median: 500 } }
  assert.throws(() => evaluateBudget(s, BUDGET), /missing summary for "android-oss-x-sideload"/)
})

test('evaluateBudget throws on a malformed budget instead of defaulting', () => {
  const s = sum(750, 640, 763)
  assert.throws(() => evaluateBudget(s, { ...BUDGET, relativeRatio: undefined }), /relativeRatio/)
  assert.throws(() => evaluateBudget(s, { ...BUDGET, absoluteCapMs: '2000' }), /absoluteCapMs/)
  assert.throws(() => evaluateBudget(s, { ...BUDGET, relativeSlackMs: -1 }), /relativeSlackMs/)
  assert.throws(() => evaluateBudget(s, { ...BUDGET, channels: [] }), /channels/)
  assert.throws(() => evaluateBudget(s, { ...BUDGET, channels: ['kernel'] }), /invalid channel/)
  assert.throws(() => evaluateBudget(s, null), /budget must be an object/)
})

test('percentile edges: 0 gives min, 100 gives max', () => {
  const xs = [3, 1, 2]
  assert.equal(percentile(xs, 0), 1)
  assert.equal(percentile(xs, 100), 3)
})

test('percentile rejects p outside [0, 100]', () => {
  assert.throws(() => percentile([1, 2], -1))
  assert.throws(() => percentile([1, 2], 101))
})

test('summarize returns rounded n, min, median, p90, max', () => {
  assert.deepEqual(summarize([100.4, 200.6, 300.2]), {
    n: 3,
    min: 100,
    median: 201,
    p90: 300,
    max: 300,
  })
})
