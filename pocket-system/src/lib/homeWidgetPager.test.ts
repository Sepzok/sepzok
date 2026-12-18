import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'
import { defaultAppScreenIndex } from './library/appScreenPager.ts'
import {
  buildHomeWidgetPageItems,
  homeWidgetMountedPageIndexes,
  packHomeWidgetPages,
  shouldForwardWidgetTap,
} from './homeWidgetPager.ts'

describe('homeWidgetPager', () => {
  it('packs s/m/l and puts the newest item on the last page', () => {
    const items = buildHomeWidgetPageItems({
      widgets: [
        { appId: 'old', size: 's', addedAt: 1 },
        { appId: 'mid', size: 'm', addedAt: 2 },
        { appId: 'new', size: 'l', addedAt: 3 },
      ],
      includeAdd: false,
    })
    const pages = packHomeWidgetPages(items)
    assert.equal(pages.length, 2)
    assert.deepEqual(
      pages[0]?.map((row) => row.kind === 'widget' ? row.appId : row.id),
      ['old', 'mid'],
    )
    assert.equal(pages[1]?.[0]?.kind, 'widget')
    assert.equal(pages[1]?.[0]?.kind === 'widget' && pages[1][0].appId, 'new')
    assert.equal(defaultAppScreenIndex(pages.length), pages.length - 1)
  })

  it('opens a new last page for add when the last page is full', () => {
    const items = buildHomeWidgetPageItems({
      widgets: [{ appId: 'full', size: 'l', addedAt: 1 }],
      includeAdd: true,
    })
    const pages = packHomeWidgetPages(items)
    assert.equal(pages.length, 2)
    assert.equal(pages[1]?.[0]?.kind, 'add')
    assert.equal(defaultAppScreenIndex(pages.length), 1)
  })

  it('does not treat a vertical list as pagination', () => {
    const items = buildHomeWidgetPageItems({
      widgets: [
        { appId: 'a', size: 's', addedAt: 1 },
        { appId: 'b', size: 's', addedAt: 2 },
        { appId: 'c', size: 's', addedAt: 3 },
        { appId: 'd', size: 's', addedAt: 4 },
        { appId: 'e', size: 's', addedAt: 5 },
      ],
      includeAdd: false,
    })
    const pages = packHomeWidgetPages(items)
    assert.equal(pages.length, 2)
    assert.equal(pages[0]?.length, 4)
    assert.equal(pages[1]?.length, 1)
    assert.notEqual(pages.length, 1)
  })

  it('mounts only the current page and neighbors', () => {
    assert.deepEqual(homeWidgetMountedPageIndexes(2, 5).sort(), [1, 2, 3])
    assert.deepEqual(homeWidgetMountedPageIndexes(0, 1), [0])
  })

  it('locks swipe away from the iframe; manage tap opens the sheet', () => {
    assert.equal(shouldForwardWidgetTap({ locked: true, manage: false }), 'none')
    assert.equal(shouldForwardWidgetTap({ locked: false, manage: true }), 'sheet')
    assert.equal(shouldForwardWidgetTap({ locked: false, manage: false }), 'iframe')
  })

  it('retired HomeWidgetPager stays deleted', () => {
    assert.throws(
      () =>
        readFileSync(
          new URL('../views/home/HomeWidgetPager.tsx', import.meta.url),
        ),
      /ENOENT/,
    )
  })
})
