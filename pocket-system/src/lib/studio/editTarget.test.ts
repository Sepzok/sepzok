import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { resolveStudioEditApp } from './editTarget.ts'

describe('studio edit target', () => {
  it('edits the running app when one is open', () => {
    assert.deepEqual(
      resolveStudioEditApp({ id: 'run' }, [{ id: 'older' }]),
      { id: 'run' },
    )
  })

  it('falls back to the most recent app', () => {
    assert.deepEqual(
      resolveStudioEditApp(null, [{ id: 'a' }, { id: 'b' }]),
      { id: 'a' },
    )
  })

  it('returns null when nothing can be edited', () => {
    assert.equal(resolveStudioEditApp(null, []), null)
    assert.equal(resolveStudioEditApp(undefined, []), null)
  })
})
