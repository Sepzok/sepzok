import assert from 'node:assert/strict'
import { afterEach, beforeEach, describe, it } from 'node:test'
import {
  addHostWork,
  beginHostWorkWindow,
  bindHostWorkPageSink,
  formatHostWork,
  measureHostWork,
  noteHostWork,
  peekHostWork,
  resetHostWorkForTests,
  snapshotHostWork,
} from './hostWork.ts'

beforeEach(() => {
  resetHostWorkForTests()
})

afterEach(() => {
  resetHostWorkForTests()
})

describe('hostWork', () => {
  it('aggregates many cheap slices instead of one row each', () => {
    for (let i = 0; i < 8; i += 1) addHostWork('icon_svg', 5)
    addHostWork('library_view', 40)
    const snap = snapshotHostWork()
    assert.equal(snap.icon_svg?.n, 8)
    assert.equal(snap.icon_svg?.total, 40)
    assert.equal(snap.library_view?.max, 40)
    assert.equal(peekHostWork().last, 'library_view')
    assert.match(formatHostWork(snap), /icon_svg:8\/40/)
    assert.match(formatHostWork(snap), /library_view:1\/40/)
  })

  it('clears the window at the next page session', () => {
    addHostWork('icon_svg', 12)
    beginHostWorkWindow()
    assert.deepEqual(snapshotHostWork(), {})
    assert.equal(peekHostWork().last, '')
  })

  it('measureHostWork records the callback duration', () => {
    const marks: string[] = []
    bindHostWorkPageSink((mark) => {
      marks.push(mark)
    })
    const value = measureHostWork('library_shelf', () => 3)
    assert.equal(value, 3)
    assert.ok(snapshotHostWork().library_shelf)
    noteHostWork('library_shelf', 20)
    assert.ok(marks.includes('library_shelf'))
  })

  it('noteHostWork skips sinks for tiny slices', () => {
    const marks: string[] = []
    bindHostWorkPageSink((mark) => {
      marks.push(mark)
    })
    noteHostWork('icon_svg', 4)
    assert.deepEqual(marks, [])
    assert.equal(snapshotHostWork().icon_svg?.n, 1)
  })
})
