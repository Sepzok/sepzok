import assert from 'node:assert/strict'
import { beforeEach, describe, it } from 'node:test'
import { setLocaleForTests } from '../../i18n/runtime.ts'
import { createWorkspace } from '../tools.ts'
import { resolveStopOutcome } from './stopOutcome.ts'

import { errorRepeatMessage } from './errorRepeat.ts'

const STOP_TEXT = errorRepeatMessage('zh-CN')

function ws(opts: {
  mutated: boolean
  previewOk: boolean
  requireTests?: 'never' | 'always'
  testsOk?: boolean
}) {
  const w = createWorkspace(
    {
      'index.html': '<!doctype html><title>t</title>',
      'tests/unit.js': "export const ok = true\n",
    },
    { name: 't', description: '', entry: 'index.html' },
    {
      harnessPackId: 'official.app',
      requireTests: opts.requireTests ?? 'never',
    },
  )
  w.mutatedThisRun = opts.mutated
  w.lastPreviewCheckOk = opts.previewOk
  // A present unit test file is part of the preview gate, so default to a passing run.
  w.lastRunTestsOk = opts.testsOk ?? true
  w.lastRunTestsSuite = 'all'
  return w
}

describe('resolveStopOutcome', () => {
  beforeEach(() => {
    setLocaleForTests('zh-CN')
  })

  it('no file edits this run → incomplete with the original stop text', () => {
    const out = resolveStopOutcome(ws({ mutated: false, previewOk: true }), STOP_TEXT)
    assert.equal(out.endReason, 'incomplete')
    assert.equal(out.summary, STOP_TEXT)
  })

  it('edited but finish gates block (preview not passed) → incomplete', () => {
    const out = resolveStopOutcome(ws({ mutated: true, previewOk: false }), STOP_TEXT)
    assert.equal(out.endReason, 'incomplete')
    assert.equal(out.summary, STOP_TEXT)
  })

  it('edited, tests required but not passed → incomplete (gate blocks)', () => {
    const out = resolveStopOutcome(
      ws({ mutated: true, previewOk: true, requireTests: 'always', testsOk: false }),
      STOP_TEXT,
    )
    assert.equal(out.endReason, 'incomplete')
    assert.equal(out.summary, STOP_TEXT)
  })

  it('edited and gates pass → finished with the fixed usable-app notice, even if the model spoke', () => {
    const out = resolveStopOutcome(ws({ mutated: true, previewOk: true }), STOP_TEXT)
    assert.equal(out.endReason, 'finished')
    assert.equal(out.summary, '应用已通过检查，后续步骤重复失败，已停止继续修改。')
    assert.doesNotMatch(out.summary, /先停下|同一处连续失败|我先去/)
  })

  it('edited and gates pass → usable-app notice (no model text involved)', () => {
    const out = resolveStopOutcome(ws({ mutated: true, previewOk: true }), STOP_TEXT)
    assert.equal(out.endReason, 'finished')
    assert.equal(out.summary, '应用已通过检查，后续步骤重复失败，已停止继续修改。')
    assert.doesNotMatch(out.summary, /先停下|同一处连续失败/)
  })

  it('tests required and passed → finished', () => {
    const out = resolveStopOutcome(
      ws({ mutated: true, previewOk: true, requireTests: 'always', testsOk: true }),
      STOP_TEXT,
    )
    assert.equal(out.endReason, 'finished')
  })
})
