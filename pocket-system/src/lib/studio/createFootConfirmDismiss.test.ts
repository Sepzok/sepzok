import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import {
  createFootConfirmPinnedStart,
  dismissCreateFootConfirm,
  resolveCreateFootConfirmSurface,
} from './createFootConfirm.ts'

const here = dirname(fileURLToPath(import.meta.url))

describe('create foot confirm dismiss', () => {
  it('keeps 开始做 after the confirm panel is dismissed', () => {
    const ask = resolveCreateFootConfirmSurface({
      hasSheetAsk: false,
      footChrome: 'ask',
      iterateActionIds: [],
      foldExtraNotes: true,
    })
    assert.equal(dismissCreateFootConfirm({ surface: ask }), 'declined-to-manual')
    const manual = resolveCreateFootConfirmSurface({
      hasSheetAsk: false,
      footChrome: 'manual',
      iterateActionIds: [],
      foldExtraNotes: true,
    })
    assert.equal(createFootConfirmPinnedStart(manual), true)
    assert.equal(dismissCreateFootConfirm({ surface: manual }), 'closed')
    assert.equal(createFootConfirmPinnedStart(manual), true)

    const src = readFileSync(
      join(here, '../../views/studio/CreateFootConfirm.tsx'),
      'utf8',
    )
    const panelAt = src.indexOf('data-testid="create-foot-confirm-panel"')
    const startAt = src.indexOf('data-testid="create-plan-confirm"')
    assert.ok(startAt > 0 && panelAt > startAt)
    assert.match(src, /id !== 'plan_start'/)
    assert.match(src, /id !== 'auto_make_wait'/)
    assert.match(src, /id !== 'auto_make_wait_cancel'/)
    assert.match(src, /id !== 'auto_make_wait_hold'/)
    assert.match(src, /create-plan-auto-make-wait-hold/)
    assert.match(src, /onHoldAutoStartWait/)
  })
})
