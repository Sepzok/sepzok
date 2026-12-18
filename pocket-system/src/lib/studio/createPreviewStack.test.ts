import assert from 'node:assert/strict'
import { afterEach, describe, it } from 'node:test'
import {
  createPreviewMode,
  resetCreatePreviewModeForTests,
  resetCreatePreviewModeOnAppChange,
  setCreatePreviewMode,
} from './createPreviewStack.ts'

describe('create preview stack', () => {
  afterEach(() => {
    resetCreatePreviewModeForTests()
  })

  it('walks IM → framed → fullscreen and back', () => {
    assert.equal(createPreviewMode(), 'off')
    setCreatePreviewMode('im')
    setCreatePreviewMode('framed')
    setCreatePreviewMode('fullscreen')
    assert.equal(createPreviewMode(), 'fullscreen')
    setCreatePreviewMode('framed')
    setCreatePreviewMode('im')
    assert.equal(createPreviewMode(), 'im')
  })

  it('resets overlay to off when switching apps', () => {
    setCreatePreviewMode('framed')
    assert.equal(createPreviewMode(), 'framed')
    resetCreatePreviewModeOnAppChange()
    assert.equal(createPreviewMode(), 'off')
    setCreatePreviewMode('fullscreen')
    resetCreatePreviewModeOnAppChange({ notify: true })
    assert.equal(createPreviewMode(), 'off')
  })
})
