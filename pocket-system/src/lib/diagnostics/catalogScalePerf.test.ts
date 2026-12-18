import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  CATALOG_SCALE_CHATS_OPEN_MS,
  CATALOG_SCALE_COLD_SWIPEABLE_MS,
  CATALOG_SCALE_LIST_APPS_WARM_MS,
  CATALOG_SCALE_LISTS_READY_MS,
  CATALOG_SCALE_MAX_MOUNTED_ROWS,
  CATALOG_SCALE_SEED_PREFIX,
  coldSwipeableMs,
  countBootListApps,
  isCatalogScalePerfSeedId,
  CATALOG_SCALE_NAV_CHATS_TO_STUDIO_MS,
  CATALOG_SCALE_NAV_HOME_TO_CHATS_MS,
  CATALOG_SCALE_NAV_MIN_N,
  pickBestCatalogScaleNav,
  judgeCatalogScalePerf,
  listsReadyAfterDockMs,
  pagePerfHopMs,
  pickWarmListAppsSample,
  readVirtualHostListFromDocument,
  summarizeCatalogScaleNav,
  summarizeListAppsTrace,
} from './catalogScalePerf.ts'

function emptySnapshot(
  over: Partial<import('./catalogScalePerf.ts').CatalogScalePerfSnapshot>,
): import('./catalogScalePerf.ts').CatalogScalePerfSnapshot {
  return {
    appCount: 0,
    perfSeedCount: 0,
    listAppsFreshMs: null,
    listAppsTrace: [],
    listsReadyAfterDockMs: null,
    bootListAppsCount: null,
    virtual: null,
    surfaceTitle: null,
    chatsOpenMs: null,
    coldSwipeableMs: null,
    nav: null,
    ...over,
  }
}

describe('catalogScalePerf', () => {
  it('recognizes perf seed ids', () => {
    assert.equal(isCatalogScalePerfSeedId(`${CATALOG_SCALE_SEED_PREFIX}000`), true)
    assert.equal(isCatalogScalePerfSeedId('real-app'), false)
  })

  it('summarizes list_apps steps and picks the last warm sample', () => {
    const samples = summarizeListAppsTrace([
      { name: 'list_apps', dur: 4000, data: { n: 107 } },
      { name: 'hydrate_list_icons', dur: 10 },
      { name: 'list_apps', dur: 160, data: { n: 107 } },
    ])
    assert.equal(samples.length, 2)
    assert.equal(pickWarmListAppsSample(samples)?.durMs, 160)
  })

  it('measures dock→lists_ready and boot list_apps count', () => {
    const steps = [
      { name: 'dock_interactive', t: 100 },
      { name: 'list_apps', t: 120, dur: 80, data: { n: 100 } },
      { name: 'lists_ready', t: 250 },
      { name: 'list_apps', t: 900, dur: 90, data: { n: 100 } },
    ]
    assert.equal(listsReadyAfterDockMs(steps), 150)
    assert.equal(countBootListApps(steps), 1)
    assert.equal(coldSwipeableMs(steps), 100)
  })

  it('reads virtual host list attributes from a document stub', () => {
    const root = {
      getAttribute(name: string) {
        if (name === 'data-virtual-count') return '107'
        if (name === 'data-virtual-start') return '0'
        if (name === 'data-virtual-end') return '24'
        return null
      },
    }
    const doc = {
      querySelector: (sel: string) =>
        sel === '[data-virtual-host-list]' ? root : null,
      querySelectorAll: (sel: string) => {
        if (sel.includes('virtual-host-list-row')) {
          return { length: 24 } as unknown as NodeListOf<Element>
        }
        return { length: 0 } as unknown as NodeListOf<Element>
      },
    }
    assert.deepEqual(readVirtualHostListFromDocument(doc), {
      count: 107,
      start: 0,
      end: 24,
      mounted: 24,
    })
  })

  it('fails hard budgets including cold swipeable and chats open', () => {
    const hot = judgeCatalogScalePerf({
      requireVirtual: true,
      snapshot: emptySnapshot({
        appCount: 100,
        perfSeedCount: 100,
        listAppsFreshMs: CATALOG_SCALE_LIST_APPS_WARM_MS + 50,
        listsReadyAfterDockMs: CATALOG_SCALE_LISTS_READY_MS + 20,
        bootListAppsCount: 3,
        virtual: { count: 100, start: 0, end: 100, mounted: 100 },
        chatsOpenMs: CATALOG_SCALE_CHATS_OPEN_MS + 50,
        coldSwipeableMs: CATALOG_SCALE_COLD_SWIPEABLE_MS + 50,
        listAppsTrace: [{ durMs: 2000, n: 100 }],
      }),
    })
    assert.equal(hot.ok, false)
    assert.ok(hot.failures.some((f) => f.includes('list_apps warm')))
    assert.ok(hot.failures.some((f) => f.includes('lists_ready')))
    assert.ok(hot.failures.some((f) => f.includes('boot list_apps')))
    assert.ok(hot.failures.some((f) => f.includes('mounted')))
    assert.ok(hot.failures.some((f) => f.includes('chats open')))
    assert.ok(hot.failures.some((f) => f.includes('cold swipeable')))
    assert.ok(hot.softFailures.some((f) => f.includes('list_apps cold')))

    const missingCold = judgeCatalogScalePerf({
      snapshot: emptySnapshot({
        appCount: 100,
        listAppsFreshMs: 100,
        coldSwipeableMs: null,
      }),
    })
    assert.equal(missingCold.ok, false)
    assert.ok(missingCold.failures.some((f) => f.includes('cold swipeable missing')))

    const postReadyCold = judgeCatalogScalePerf({
      snapshot: emptySnapshot({
        appCount: 100,
        listAppsFreshMs: 120,
        bootListAppsCount: 0,
        listsReadyAfterDockMs: 200,
        coldSwipeableMs: 400,
        listAppsTrace: [{ durMs: 9000, n: 100 }],
      }),
    })
    assert.equal(postReadyCold.ok, true)
    assert.equal(postReadyCold.softFailures.some((f) => f.includes('cold')), false)

    const ok = judgeCatalogScalePerf({
      requireVirtual: true,
      snapshot: emptySnapshot({
        appCount: 100,
        perfSeedCount: 100,
        listAppsFreshMs: 200,
        listsReadyAfterDockMs: 200,
        coldSwipeableMs: 400,
        bootListAppsCount: 1,
        virtual: {
          count: 100,
          start: 0,
          end: 24,
          mounted: CATALOG_SCALE_MAX_MOUNTED_ROWS - 1,
        },
      }),
    })
    assert.equal(ok.ok, true)
    assert.equal(ok.softFailures.length, 0)
  })

  it('picks the faster hop from two nav drives', () => {
    assert.deepEqual(
      pickBestCatalogScaleNav(
        {
          homeToChatsMs: 400,
          chatsToStudioMs: 180,
          studioToChatsMs: 190,
          chatsToHomeMs: null,
        },
        {
          homeToChatsMs: 500,
          chatsToStudioMs: 90,
          studioToChatsMs: 120,
          chatsToHomeMs: 700,
        },
      ),
      {
        homeToChatsMs: 400,
        chatsToStudioMs: 90,
        studioToChatsMs: 120,
        chatsToHomeMs: 700,
      },
    )
  })

  it('reads pagePerf hops and fails nav budgets at n≥280', () => {
    const ring = [
      { from: 'scene', to: 'library', totalMs: 390, marks: { frame2: 388 } },
      { from: 'library', to: 'studio', totalMs: 120, marks: { frame2: 95 } },
      { from: 'studio', to: 'library', totalMs: 140, marks: { frame2: 110 } },
      { from: 'library', to: 'scene', totalMs: 450, marks: { frame2: 440 } },
    ]
    assert.equal(pagePerfHopMs(ring, ['home', 'scene'], 'library'), 388)
    const nav = summarizeCatalogScaleNav(ring)
    assert.deepEqual(nav, {
      homeToChatsMs: 388,
      chatsToStudioMs: 95,
      studioToChatsMs: 110,
      chatsToHomeMs: 440,
    })

    const slow = judgeCatalogScalePerf({
      snapshot: emptySnapshot({
        appCount: CATALOG_SCALE_NAV_MIN_N,
        listAppsFreshMs: 100,
        bootListAppsCount: 0,
        listsReadyAfterDockMs: 200,
        coldSwipeableMs: 400,
        nav: {
          homeToChatsMs: CATALOG_SCALE_NAV_HOME_TO_CHATS_MS + 50,
          chatsToStudioMs: 90,
          studioToChatsMs: 90,
          chatsToHomeMs: 200,
        },
      }),
    })
    assert.equal(slow.ok, false)
    assert.ok(slow.failures.some((f) => f.includes('home→chats')))

    const slowStudio = judgeCatalogScalePerf({
      snapshot: emptySnapshot({
        appCount: CATALOG_SCALE_NAV_MIN_N,
        listAppsFreshMs: 100,
        bootListAppsCount: 0,
        listsReadyAfterDockMs: 200,
        coldSwipeableMs: 400,
        nav: {
          homeToChatsMs: 200,
          chatsToStudioMs: CATALOG_SCALE_NAV_CHATS_TO_STUDIO_MS + 50,
          studioToChatsMs: 90,
          chatsToHomeMs: 200,
        },
      }),
    })
    assert.equal(slowStudio.ok, false)
    assert.ok(slowStudio.failures.some((f) => f.includes('chats→studio')))

    const fast = judgeCatalogScalePerf({
      snapshot: emptySnapshot({
        appCount: CATALOG_SCALE_NAV_MIN_N,
        listAppsFreshMs: 100,
        bootListAppsCount: 0,
        listsReadyAfterDockMs: 200,
        coldSwipeableMs: 400,
        nav,
      }),
    })
    assert.equal(fast.ok, true)
  })
})
