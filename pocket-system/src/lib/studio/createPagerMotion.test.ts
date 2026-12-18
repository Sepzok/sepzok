import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  createPreviewSlotInPager,
  isCreatePagerMoving,
  resetCreatePagerMovingForTests,
  setCreatePagerMoving,
  shouldFreezeCreatePreview,
} from './createPagerMotion.ts'

const here = dirname(fileURLToPath(import.meta.url))

describe('createPagerMotion', () => {
  it('treats a work-stage slot as on-screen when it overlaps the stage', () => {
    assert.equal(
      createPreviewSlotInPager({ left: 20, width: 300 }, { left: 0, width: 390 }),
      true,
    )
    assert.equal(
      createPreviewSlotInPager({ left: 400, width: 300 }, { left: 0, width: 390 }),
      false,
    )
    assert.equal(
      createPreviewSlotInPager({ left: -320, width: 300 }, { left: 0, width: 844 }),
      false,
    )
  })

  it('still freezes native overlay while a motion flag is on', () => {
    resetCreatePagerMovingForTests()
    const seen: boolean[] = []
    seen.push(isCreatePagerMoving())
    setCreatePagerMoving(true)
    seen.push(isCreatePagerMoving())
    assert.deepEqual(seen, [false, true])
    assert.equal(shouldFreezeCreatePreview(true), true)
    resetCreatePagerMovingForTests()
    assert.equal(isCreatePagerMoving(), false)
  })

  it('does not keep a peer-page pager in the create stage', () => {
    const stage = readFileSync(
      join(here, '../../views/studio/CreateSurfacePager.tsx'),
      'utf8',
    )
    const motion = readFileSync(join(here, 'createPagerMotion.ts'), 'utf8')
    assert.match(stage, /CreateWorkStage/)
    assert.match(stage, /data-testid="create-work-stage"/)
    assert.match(stage, /data-occupancy=\{occupancy\}/)
    assert.match(stage, /data-testid="create-preview-pane"/)
    assert.match(stage, /data-testid="create-stage-making"/)
    assert.match(stage, /data-testid="create-stage-process-log"/)
    assert.doesNotMatch(stage, /data-testid="create-stage-invite"/)
    assert.doesNotMatch(stage, /data-testid="create-stage-plan"/)
    assert.doesNotMatch(stage, /create-surface-pager/)
    assert.doesNotMatch(stage, /createPagerSurfaceAfterRelease/)
    assert.doesNotMatch(motion, /createSurfaceShift/)
    assert.doesNotMatch(motion, /CREATE_SURFACE_IDS/)
  })
})
