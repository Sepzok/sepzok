import { readStudioViewSource } from '../../../scripts/lib/read-studio-source.mjs'
import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { seedCreatePlan } from './createPlan.ts'
import {
  createLook,
  resetCreateLookForTests,
  resetCreateLookOnAppChange,
  resolveCreateLookButton,
  setCreateLook,
} from './createLook.ts'

describe('resolveCreateLookButton', () => {
  it('hides when there is no preview', () => {
    const plan = seedCreatePlan({ text: '记花销' })
    const empty = resolveCreateLookButton({
      plan: null,
      hasPreview: false,
      overlayOpen: false,
      look: 'preview',
    })
    assert.equal(empty.visible, false)
    assert.equal(empty.showChevron, false)
    assert.equal(empty.unread, false)

    const withPlan = resolveCreateLookButton({
      plan,
      hasPreview: false,
      overlayOpen: false,
      look: 'preview',
    })
    assert.equal(withPlan.visible, false)
    assert.equal(withPlan.primary, 'preview')
    assert.equal(withPlan.showChevron, false)
  })

  it('shows preview only after files exist', () => {
    const plan = seedCreatePlan({ text: '记花销' })
    const closed = resolveCreateLookButton({
      plan,
      hasPreview: true,
      overlayOpen: false,
      look: 'preview',
    })
    assert.equal(closed.visible, true)
    assert.equal(closed.primary, 'preview')
    assert.equal(closed.showChevron, false)
    assert.equal(closed.pressed, false)
    assert.equal(closed.unread, false)

    const overlay = resolveCreateLookButton({
      plan,
      hasPreview: true,
      overlayOpen: true,
      look: 'plan',
    })
    assert.equal(overlay.primary, 'preview')
    assert.equal(overlay.pressed, true)
    assert.equal(overlay.showChevron, false)
    assert.equal(overlay.unread, false)
  })

  it('does not surface a plan chrome control', () => {
    const src = [new URL('./createLook.ts', import.meta.url)].map((url) =>
      readFileSync(url, 'utf8'),
    )
    for (const text of src) {
      assert.doesNotMatch(text, /create-look-chevron/)
      assert.doesNotMatch(text, /studio\.createIm\.plan/)
      assert.doesNotMatch(text, /createPlanUnread/)
    }
  })

  it('resets look to preview when switching apps', () => {
    resetCreateLookForTests()
    setCreateLook('plan')
    assert.equal(createLook(), 'plan')
    resetCreateLookOnAppChange()
    assert.equal(createLook(), 'preview')
    setCreateLook('plan')
    resetCreateLookOnAppChange({ notify: true })
    assert.equal(createLook(), 'preview')
    resetCreateLookForTests()
  })
})
