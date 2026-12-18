import { describe, it, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import { canUseProjectSurface } from './projectSession.ts'

afterEach(() => {
  delete (globalThis as { window?: unknown }).window
})

describe('canUseProjectSurface', () => {
  it('is false without Android bridge or showDirectoryPicker', () => {
    ;(globalThis as { window: unknown }).window = {}
    assert.equal(canUseProjectSurface(), false)
  })

  it('is true when showDirectoryPicker exists', () => {
    ;(globalThis as { window: unknown }).window = {
      showDirectoryPicker: async () => ({}),
    }
    assert.equal(canUseProjectSurface(), true)
  })
})
