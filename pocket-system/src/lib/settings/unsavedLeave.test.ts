import assert from 'node:assert/strict'
import { afterEach, beforeEach, describe, it } from 'node:test'
import type { HostDialogChoice } from '../hostDialog.ts'
import {
  __resetUnsavedLeaveForTests,
  findUnsavedDraft,
  guardUnsavedLeave,
  registerUnsavedDraft,
} from './unsavedLeave.ts'

type Harness = {
  dirty: { value: boolean }
  saveResult: { value: boolean }
  saves: number
  unregister: () => void
}

function setupDraft(initialDirty: boolean, saveOk = true): Harness {
  const dirty = { value: initialDirty }
  const saveResult = { value: saveOk }
  const harness: Harness = {
    dirty,
    saveResult,
    saves: 0,
    unregister: () => {},
  }
  harness.unregister = registerUnsavedDraft({
    id: 'test.draft',
    isDirty: () => dirty.value,
    save: () => {
      harness.saves += 1
      if (saveResult.value) dirty.value = false
      return saveResult.value
    },
  })
  return harness
}

/** Prompt that resolves with a fixed choice and counts how often it was shown. */
function scriptedAsk(choice: HostDialogChoice) {
  const calls = { count: 0 }
  const ask = () => {
    calls.count += 1
    return Promise.resolve(choice)
  }
  return { ask, calls }
}

const flush = () => new Promise((resolve) => setImmediate(resolve))

describe('unsaved settings leave guard', () => {
  beforeEach(() => __resetUnsavedLeaveForTests())
  afterEach(() => __resetUnsavedLeaveForTests())

  it('lets the leave run at once when nothing is unsaved', async () => {
    setupDraft(false)
    const { ask, calls } = scriptedAsk('cancel')
    let left = 0
    const intercepted = guardUnsavedLeave(() => (left += 1), ask)
    await flush()
    assert.equal(intercepted, false)
    assert.equal(left, 0)
    assert.equal(calls.count, 0)
    assert.equal(findUnsavedDraft(), null)
  })

  it('swallows the leave and asks when a draft is dirty', async () => {
    setupDraft(true)
    const { ask, calls } = scriptedAsk('cancel')
    let left = 0
    const intercepted = guardUnsavedLeave(() => (left += 1), ask)
    await flush()
    assert.equal(intercepted, true)
    assert.equal(calls.count, 1)
    assert.equal(left, 0)
  })

  it('save: persists, then leaves', async () => {
    const h = setupDraft(true, true)
    const { ask } = scriptedAsk('confirm')
    let left = 0
    guardUnsavedLeave(() => (left += 1), ask)
    await flush()
    assert.equal(h.saves, 1)
    assert.equal(left, 1)
  })

  it('save failure: stays on the page and does not leave', async () => {
    const h = setupDraft(true, false)
    const { ask } = scriptedAsk('confirm')
    let left = 0
    const intercepted = guardUnsavedLeave(() => (left += 1), ask)
    await flush()
    assert.equal(intercepted, true)
    assert.equal(h.saves, 1)
    assert.equal(left, 0)
  })

  it("don't save: leaves without saving", async () => {
    const h = setupDraft(true, true)
    const { ask } = scriptedAsk('secondary')
    let left = 0
    guardUnsavedLeave(() => (left += 1), ask)
    await flush()
    assert.equal(h.saves, 0)
    assert.equal(left, 1)
  })

  it('keep editing: stays and does not save', async () => {
    const h = setupDraft(true, true)
    const { ask } = scriptedAsk('cancel')
    let left = 0
    guardUnsavedLeave(() => (left += 1), ask)
    await flush()
    assert.equal(h.saves, 0)
    assert.equal(left, 0)
    assert.equal(findUnsavedDraft() !== null, true)
  })

  it('shows one prompt while another leave is already waiting', async () => {
    setupDraft(true)
    const pending: Array<(c: HostDialogChoice) => void> = []
    const calls = { count: 0 }
    const ask = () => {
      calls.count += 1
      return new Promise<HostDialogChoice>((resolve) => pending.push(resolve))
    }
    let left = 0
    assert.equal(guardUnsavedLeave(() => (left += 1), ask), true)
    assert.equal(guardUnsavedLeave(() => (left += 1), ask), true)
    assert.equal(calls.count, 1)
    pending[0]!('secondary')
    await flush()
    assert.equal(left, 1)
  })

  it('a clean draft after a successful save no longer intercepts', async () => {
    setupDraft(true, true)
    const { ask } = scriptedAsk('confirm')
    guardUnsavedLeave(() => {}, ask)
    await flush()
    assert.equal(guardUnsavedLeave(() => {}, scriptedAsk('cancel').ask), false)
  })

  it('unregistering removes the draft from the guard', () => {
    const h = setupDraft(true)
    h.unregister()
    assert.equal(findUnsavedDraft(), null)
  })
})
