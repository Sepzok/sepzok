import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, describe, it } from 'node:test'
import './catalog.ts'
import {
  ensureIconPaths,
  formatIconSearchResults,
  getCachedIconPaths,
  resetIconCacheMemoryForTests,
  searchIconifyIcons,
} from './iconCache.ts'
import { hasAppIconId, renderAppIconSvg } from './catalog.ts'
import { isKnownLucideId } from './lucideLocal.ts'

const ICON_CACHE_SRC = readFileSync(
  join(dirname(fileURLToPath(import.meta.url)), 'iconCache.ts'),
  'utf8',
)

afterEach(() => {
  resetIconCacheMemoryForTests()
})

describe('iconCache local Lucide', () => {
  it('does not call Iconify CDN', () => {
    assert.doesNotMatch(ICON_CACHE_SRC, /api\.iconify\.design/)
    assert.doesNotMatch(ICON_CACHE_SRC, /iconify\.design/)
  })

  it('serves seed icons from memory', async () => {
    const paths = await ensureIconPaths('calendar')
    assert.ok(paths.includes('rect') || paths.includes('path'))
    assert.ok(hasAppIconId('calendar'))
  })

  it('loads and caches a non-seed Lucide icon locally', async () => {
    const paths = await ensureIconPaths('alarm-clock')
    assert.match(paths, /circle|path/)
    assert.equal(getCachedIconPaths('alarm-clock'), paths)

    const again = await ensureIconPaths('alarm-clock')
    assert.equal(again, paths)

    const svg = renderAppIconSvg({
      kind: 'catalog',
      id: 'alarm-clock',
      color: '#abcdef',
    })
    assert.match(svg, /#abcdef/)
    assert.doesNotMatch(svg, /currentColor/)
  })

  it('resolves Lucide aliases to the parent body', async () => {
    const aliased = await ensureIconPaths('alert-circle')
    const canonical = await ensureIconPaths('circle-alert')
    assert.equal(aliased, canonical)
    assert.match(aliased, /circle|path/)
  })

  it('rejects missing Lucide id and invalid format', async () => {
    await assert.rejects(
      () => ensureIconPaths('definitely-not-an-icon-zzz'),
      /无此图标/,
    )
    await assert.rejects(() => ensureIconPaths('Bad_Icon'), /非法图标 id/)
    await assert.rejects(() => ensureIconPaths('emoji face'), /非法图标 id/)
  })

  it('search_icons matches id fragments and seed Chinese without network', async () => {
    const alarm = await searchIconifyIcons('alarm')
    assert.ok(alarm.some((h) => h.id === 'alarm-clock'))
    const text = formatIconSearchResults(alarm, 'alarm')
    assert.match(text, /alarm-clock/)
    assert.match(text, /update_create_plan/)

    const wifi = await searchIconifyIcons('wifi')
    assert.ok(wifi.some((h) => h.id === 'wifi' || h.id === 'wifi-off'))

    const zh = await searchIconifyIcons('闹钟')
    assert.ok(zh.some((h) => h.id === 'clock'))

    assert.equal(isKnownLucideId('hammer'), true)
    assert.equal(isKnownLucideId('not-a-real-icon-zzzz'), false)
    assert.equal(hasAppIconId('hammer'), false)
  })

  it('search requires non-empty query', async () => {
    await assert.rejects(() => searchIconifyIcons('  '), /非空/)
  })

  it('search and set still work when navigator says offline', async () => {
    const nav = globalThis.navigator as Navigator | undefined
    const desc = Object.getOwnPropertyDescriptor(globalThis, 'navigator')
    Object.defineProperty(globalThis, 'navigator', {
      configurable: true,
      value: { ...(nav || {}), onLine: false },
    })
    try {
      const hits = await searchIconifyIcons('wifi')
      assert.ok(hits.length > 0)
      const paths = await ensureIconPaths('wifi-off')
      assert.match(paths, /path|circle|line/)
    } finally {
      if (desc) Object.defineProperty(globalThis, 'navigator', desc)
      else delete (globalThis as { navigator?: Navigator }).navigator
    }
  })
})
