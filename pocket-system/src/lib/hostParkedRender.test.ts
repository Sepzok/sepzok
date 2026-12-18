import assert from 'node:assert/strict'
import { describe, it, beforeEach } from 'node:test'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  noteParkedHostRender,
  parkedHostRenderDelta,
  readParkedHostRenderCounts,
  resetParkedHostRenderCounts,
} from './hostParkedRender.ts'

describe('hostParkedRender', () => {
  beforeEach(() => {
    resetParkedHostRenderCounts()
  })

  it('counts and diffs', () => {
    noteParkedHostRender('scene')
    noteParkedHostRender('scene')
    noteParkedHostRender('library')
    const after = readParkedHostRenderCounts()
    assert.equal(after.scene, 2)
    assert.equal(after.library, 1)
    const delta = parkedHostRenderDelta({ scene: 1 }, after)
    assert.equal(delta.scene, 1)
    assert.equal(delta.library, 1)
  })

  it('HostSwipePage memo skips parked churn', () => {
    const here = dirname(fileURLToPath(import.meta.url))
    const swipe = readFileSync(join(here, '../app/HostSwipePage.tsx'), 'utf8')
    assert.match(swipe, /hostSwipePagePropsEqual/)
    assert.match(swipe, /memo\(function HostSwipePage/)
    assert.match(swipe, /noteParkedHostRender/)
  })

  it('StudioSessionHost memo ignores parked children identity', () => {
    const here = dirname(fileURLToPath(import.meta.url))
    const host = readFileSync(
      join(here, '../views/studio/pieces/StudioSessionHost.tsx'),
      'utf8',
    )
    assert.match(host, /studioSessionHostEqual/)
    assert.match(host, /studioSurfaceVisualForeground/)
    assert.match(
      host,
      /if\s*\(\s*\n\s*!\s*studioSurfaceVisualForeground/,
    )
  })
})
