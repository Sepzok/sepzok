import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  STUDIO_PLUS_TAB_IDS,
  buildStudioPlusTabs,
  plusTabNudgeScrollLeft,
  plusTabNudgeScrollRight,
  plusTabOverflowEdges,
  resolveStudioPlusTab,
} from './plusTabs.ts'

describe('studio plus tabs', () => {
  it('keeps the catalog order and drops empty classes', () => {
    assert.deepEqual([...STUDIO_PLUS_TAB_IDS], [
      'media',
      'model',
      'flow',
      'output',
      'more',
    ])
    assert.deepEqual(
      buildStudioPlusTabs({
        model: true,
        flow: true,
        more: true,
      }),
      ['media', 'model', 'flow', 'output', 'more'],
    )
    assert.deepEqual(
      buildStudioPlusTabs({
        model: false,
        flow: false,
        more: false,
      }),
      ['media', 'output'],
    )
    assert.deepEqual(
      buildStudioPlusTabs({
        model: false,
        flow: false,
        output: false,
        more: false,
      }),
      ['media'],
    )
    assert.deepEqual(
      buildStudioPlusTabs({
        media: false,
        model: true,
        flow: true,
        output: false,
        more: false,
      }),
      ['model', 'flow'],
    )
  })

  it('stays on the last tab when it is still available', () => {
    const tabs = buildStudioPlusTabs({
      model: true,
      flow: true,
      more: true,
    })
    assert.equal(resolveStudioPlusTab(tabs, 'model'), 'model')
    assert.equal(resolveStudioPlusTab(tabs, 'flow'), 'flow')
    assert.equal(
      resolveStudioPlusTab(['media', 'output'], 'flow'),
      'media',
    )
    assert.equal(resolveStudioPlusTab([], 'model'), 'media')
  })

  it('marks overflow edges for wide and narrow geometries', () => {
    assert.deepEqual(
      plusTabOverflowEdges({
        scrollLeft: 0,
        clientWidth: 360,
        scrollWidth: 360,
      }),
      { start: false, end: false },
    )
    assert.deepEqual(
      plusTabOverflowEdges({
        scrollLeft: 0,
        clientWidth: 240,
        scrollWidth: 420,
      }),
      { start: false, end: true },
    )
    assert.deepEqual(
      plusTabOverflowEdges({
        scrollLeft: 80,
        clientWidth: 240,
        scrollWidth: 420,
      }),
      { start: true, end: true },
    )
    assert.deepEqual(
      plusTabOverflowEdges({
        scrollLeft: 180,
        clientWidth: 240,
        scrollWidth: 420,
      }),
      { start: true, end: false },
    )
    assert.deepEqual(
      plusTabOverflowEdges({
        scrollLeft: 1,
        clientWidth: 240,
        scrollWidth: 241,
      }),
      { start: false, end: false },
    )
  })

  it('nudges to the next clipped tab, not by a fixed page width', () => {
    const tabs = [
      { offsetLeft: 0, offsetWidth: 80 },
      { offsetLeft: 86, offsetWidth: 80 },
      { offsetLeft: 172, offsetWidth: 80 },
      { offsetLeft: 258, offsetWidth: 80 },
    ]
    assert.equal(plusTabNudgeScrollRight(tabs, 0, 200), 172)
    assert.equal(plusTabNudgeScrollLeft(tabs, 172), 86)
    assert.equal(plusTabNudgeScrollRight(tabs, 258, 200), null)
    assert.equal(plusTabNudgeScrollLeft(tabs, 0), null)
  })
})
