import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  CREATE_IDEA_HOLD_QUERY,
  createIdeaHoldMs,
  isIdeaFreezeDebug,
  waitAfterPaint,
} from './ideaFreezeDebug.ts'

describe('ideaFreezeDebug', () => {
  it('reads a clamped hold from the create-idea query', () => {
    assert.equal(createIdeaHoldMs(''), 0)
    assert.equal(createIdeaHoldMs(`?${CREATE_IDEA_HOLD_QUERY}=2500`), 2500)
    assert.equal(createIdeaHoldMs(`?${CREATE_IDEA_HOLD_QUERY}=99999`), 30_000)
    assert.equal(isIdeaFreezeDebug('?pocket-debug-idea=1'), true)
    assert.equal(isIdeaFreezeDebug(''), false)
  })

  it('waitAfterPaint resolves after a macrotask', async () => {
    let after = false
    const done = waitAfterPaint().then(() => {
      after = true
    })
    await Promise.resolve()
    assert.equal(after, false)
    await done
    assert.equal(after, true)
  })
})

it('does not stall the send when Android suspends animation frames', async (t) => {
  const raf = globalThis.requestAnimationFrame
  const cancel = globalThis.cancelAnimationFrame
  let cancelled = 0
  t.after(() => {
    globalThis.requestAnimationFrame = raf
    globalThis.cancelAnimationFrame = cancel
  })
  globalThis.requestAnimationFrame = () => 42
  globalThis.cancelAnimationFrame = id => { cancelled = id }
  await waitAfterPaint()
  assert.equal(cancelled, 42)
})
