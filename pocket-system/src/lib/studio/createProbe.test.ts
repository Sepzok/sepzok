import assert from 'node:assert/strict'
import { beforeEach, describe, it } from 'node:test'
import {
  noteCreateBuilt,
  noteCreateConfirm,
  noteCreateRunStart,
  readCreateProbe,
  resetCreateProbe,
} from './createProbe.ts'

describe('createProbe', () => {
  beforeEach(() => resetCreateProbe())

  it('records first-version time, built flag and confirm count once', () => {
    noteCreateRunStart('a', 1000)
    noteCreateRunStart('a', 5000)
    noteCreateConfirm('a')
    noteCreateConfirm('a')
    noteCreateBuilt('a', 4000)
    noteCreateBuilt('a', 9000)
    noteCreateConfirm('a')
    assert.deepEqual(readCreateProbe(), [
      { appId: 'a', startedAt: 1000, firstVersionMs: 3000, built: true, confirms: 2 },
    ])
  })

  it('keeps an unbuilt session pending', () => {
    noteCreateRunStart('b', 10)
    const [row] = readCreateProbe()
    assert.equal(row.built, false)
    assert.equal(row.firstVersionMs, null)
  })

  it('ignores events for apps without a started session', () => {
    noteCreateConfirm('x')
    noteCreateBuilt('x')
    assert.deepEqual(readCreateProbe(), [])
  })
})
