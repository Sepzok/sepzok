import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  createFootConfirmAskKey,
  createFootConfirmPinnedAutoStartWait,
  createFootConfirmShowsOpener,
  createFootConfirmSuppressesIterateCommands,
  placeCreateFootConfirmPanel,
  resolveCreateFootConfirmSurface,
} from './createFootConfirm.ts'

describe('resolveCreateFootConfirmSurface', () => {
  it('prefers LLM ask over plan and iterate actions', () => {
    const surface = resolveCreateFootConfirmSurface({
      hasSheetAsk: true,
      footChrome: 'ask',
      iterateActionIds: ['open_input'],
      foldExtraNotes: true,
    })
    assert.deepEqual(surface, { kind: 'llm-ask' })
    assert.equal(createFootConfirmShowsOpener(surface), true)
  })

  it('merges plan ask with iterate open_input', () => {
    const surface = resolveCreateFootConfirmSurface({
      hasSheetAsk: false,
      footChrome: 'ask',
      iterateActionIds: ['open_input'],
      foldExtraNotes: false,
    })
    assert.deepEqual(surface, {
      kind: 'plan-actions',
      actions: ['auto_make_decline', 'auto_make_accept', 'open_input'],
    })
  })

  it('surfaces auto-start wait countdown actions on the foot row', () => {
    const surface = resolveCreateFootConfirmSurface({
      hasSheetAsk: false,
      footChrome: 'wait',
      iterateActionIds: [],
      foldExtraNotes: false,
    })
    assert.deepEqual(surface, {
      kind: 'plan-actions',
      actions: [
        'auto_make_wait',
        'auto_make_wait_hold',
        'auto_make_wait_cancel',
      ],
    })
    assert.equal(createFootConfirmPinnedAutoStartWait(surface), true)
    assert.equal(createFootConfirmShowsOpener(surface), true)
  })

  it('merges manual start with folded extra notes', () => {
    const surface = resolveCreateFootConfirmSurface({
      hasSheetAsk: false,
      footChrome: 'manual',
      iterateActionIds: [],
      foldExtraNotes: true,
    })
    assert.deepEqual(surface, {
      kind: 'plan-actions',
      actions: ['plan_start', 'extra_notes'],
    })
  })

  it('does not fold extra notes without plan chrome', () => {
    const surface = resolveCreateFootConfirmSurface({
      hasSheetAsk: false,
      footChrome: 'none',
      iterateActionIds: [],
      foldExtraNotes: true,
    })
    assert.deepEqual(surface, { kind: 'none' })
  })

  it('carries iterate-only commands when plan chrome is none', () => {
    const surface = resolveCreateFootConfirmSurface({
      hasSheetAsk: false,
      footChrome: 'none',
      iterateActionIds: ['cancel_input', 'idea_scope'],
      foldExtraNotes: false,
    })
    assert.deepEqual(surface, {
      kind: 'plan-actions',
      actions: ['cancel_input', 'idea_scope'],
    })
  })

  it('skips duplicate open_input when folding extra notes', () => {
    const surface = resolveCreateFootConfirmSurface({
      hasSheetAsk: false,
      footChrome: 'manual',
      iterateActionIds: ['open_input'],
      foldExtraNotes: true,
    })
    assert.deepEqual(surface, {
      kind: 'plan-actions',
      actions: ['plan_start', 'open_input'],
    })
  })
})

describe('createFootConfirmSuppressesIterateCommands', () => {
  it('suppresses iterate foot chips while confirm owns them', () => {
    assert.equal(
      createFootConfirmSuppressesIterateCommands(
        { kind: 'plan-actions', actions: ['open_input'] },
        true,
      ),
      true,
    )
    assert.equal(
      createFootConfirmSuppressesIterateCommands({ kind: 'llm-ask' }, true),
      true,
    )
    assert.equal(
      createFootConfirmSuppressesIterateCommands({ kind: 'none' }, true),
      false,
    )
    assert.equal(
      createFootConfirmSuppressesIterateCommands(
        { kind: 'plan-actions', actions: ['plan_start'] },
        false,
      ),
      false,
    )
  })
})

describe('createFootConfirmAskKey', () => {
  it('returns a stable non-null key only for active llm-ask with question', () => {
    const key = createFootConfirmAskKey(
      { kind: 'llm-ask' },
      { question: '选哪个布局？', purpose: 'choice', options: ['列表', '卡片'] },
    )
    assert.ok(key)
    assert.equal(
      createFootConfirmAskKey(
        { kind: 'llm-ask' },
        { question: '选哪个布局？', purpose: 'choice', options: ['列表', '卡片'] },
      ),
      key,
    )
    assert.notEqual(
      createFootConfirmAskKey(
        { kind: 'llm-ask' },
        { question: '换一个问题？', purpose: 'choice', options: ['列表', '卡片'] },
      ),
      key,
    )
    assert.equal(
      createFootConfirmAskKey(
        { kind: 'plan-actions', actions: ['plan_start'] },
        { question: '选哪个布局？' },
      ),
      null,
    )
    assert.equal(
      createFootConfirmAskKey({ kind: 'llm-ask' }, { question: '   ' }),
      null,
    )
  })
})

describe('placeCreateFootConfirmPanel', () => {
  it('centers horizontally over the foot bar above the trigger instead of leaning bottom-right', () => {
    const pos = placeCreateFootConfirmPanel({
      trigger: { left: 620, top: 700, right: 708, bottom: 736 },
      anchor: { left: 320, top: 700, right: 960, bottom: 736 },
      panel: { width: 320, height: 180 },
      viewport: { left: 0, top: 0, width: 1280, height: 800 },
    })
    assert.equal(pos.left, 480)
    assert.equal(pos.top, 512)
  })

  it('clamps to viewport padding on narrow screens', () => {
    const pos = placeCreateFootConfirmPanel({
      trigger: { left: 260, top: 680, right: 348, bottom: 716 },
      anchor: { left: 0, top: 680, right: 375, bottom: 716 },
      panel: { width: 359, height: 180 },
      viewport: { left: 0, top: 0, width: 375, height: 760 },
    })
    assert.equal(pos.left, 8)
    assert.equal(pos.top, 492)
  })
})
