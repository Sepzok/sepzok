import assert from 'node:assert/strict'
import { afterEach, describe, it } from 'node:test'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { adoptIconPngDataUrl, createIconPngPruner, hydrateAppIconPngs } from './iconPngCache.ts'
import {
  getIconPngDataUrl,
  iconPngCacheKey,
  ICON_PNG_PX,
  isStaleLookPngKey,
  resetIconBitmapForTests,
  seedIconPngDataUrl,
} from './listBitmap.ts'
import { isSeedIconMask } from './iconFile.ts'

const here = dirname(fileURLToPath(import.meta.url))
const tiled = {
  kind: 'catalog' as const,
  id: 'calendar',
  color: '#1d3a2d',
  background: '#ffffff',
}

afterEach(() => {
  resetIconBitmapForTests()
})

describe('icon PNG display cache', () => {
  it('adopts PNG data urls and rejects other markup', () => {
    assert.equal(adoptIconPngDataUrl(tiled, 'data:image/svg+xml,x'), false)
    assert.equal(getIconPngDataUrl(tiled), undefined)
    assert.equal(adoptIconPngDataUrl(tiled, 'data:image/png;base64,aGVsbG8='), true)
    assert.equal(getIconPngDataUrl(tiled), 'data:image/png;base64,aGVsbG8=')
  })

  it('keys the PNG cache by id, paint, and pixel size', () => {
    assert.equal(ICON_PNG_PX, 168)
    assert.match(iconPngCacheKey(tiled), /\|168\|g0\.82s2$/)
    assert.notEqual(
      iconPngCacheKey(tiled),
      iconPngCacheKey({ kind: 'catalog', id: 'calendar', color: '#1d3a2d' }),
    )
  })

  it('stores a bake under the key of the look it started with', () => {
    const a = { glyphScale: 0.82, strokeWidth: 2, shadow: 1 }
    const b = { glyphScale: 0.82, strokeWidth: 3, shadow: 1 }
    assert.notEqual(iconPngCacheKey(tiled, a), iconPngCacheKey(tiled, b))
    seedIconPngDataUrl(tiled, 'data:image/png;base64,YQ==', b)
    assert.equal(
      getIconPngDataUrl(tiled),
      undefined,
      'a PNG seeded for look b must not answer for the current look',
    )
  })

  it('prunes rows baked for other looks and keeps the current look', () => {
    const look = { glyphScale: 0.82, strokeWidth: 2, shadow: 1 }
    const other = { glyphScale: 0.7, strokeWidth: 2, shadow: 1 }
    assert.equal(isStaleLookPngKey(iconPngCacheKey(tiled, look), look), false)
    assert.equal(isStaleLookPngKey(iconPngCacheKey(tiled, other), look), true)
    assert.equal(isStaleLookPngKey('calendar|#1d3a2d||168', look), true)
  })

  it('never prunes the latest PNG when a previous bake finishes last', async () => {
    const a = { glyphScale: 0.82, strokeWidth: 2, shadow: 1 }
    const b = { ...a, strokeWidth: 3 }
    const keyA = iconPngCacheKey(tiled, a)
    const keyB = iconPngCacheKey(tiled, b)
    const rows = new Set([keyA, keyB])
    let current = b
    const prune = createIconPngPruner(async (remove) => {
      for (const key of rows) if (remove(key)) rows.delete(key)
      return 1
    }, () => current)
    await prune(b)
    await prune(a)
    assert.deepEqual([...rows], [keyB])
    current = a
    rows.add(keyA)
    await prune(a)
    assert.deepEqual([...rows], [keyA])
  })

  it('rechecks the look if a transaction was queued before the slider moved', async () => {
    const a = { glyphScale: 0.82, strokeWidth: 2, shadow: 1 }
    const b = { ...a, glyphScale: 0.7 }
    let current = a
    let removed = false
    const prune = createIconPngPruner(async (remove) => {
      await Promise.resolve()
      removed = remove(iconPngCacheKey(tiled, b))
      return Number(removed)
    }, () => current)
    const pending = prune(a)
    current = b
    await pending
    assert.equal(removed, false)
  })

  it('debounces look-driven bakes in the badge and prunes after a bake', () => {
    const read = (rel: string) => readFileSync(join(here, rel), 'utf8')
    assert.match(read('../../components/AppIconBadge.tsx'), /LOOK_BAKE_SETTLE_MS/)
    assert.match(read('./iconPngCache.ts'), /pruneStaleLookRows\(look\)/)
  })

  it('hydrate is a no-op when memory already has the PNG', async () => {
    adoptIconPngDataUrl(tiled, 'data:image/png;base64,aGVsbG8=')
    await hydrateAppIconPngs([{ icon: tiled }])
    assert.equal(getIconPngDataUrl(tiled), 'data:image/png;base64,aGVsbG8=')
  })

  it('keeps optional IDB bake off the cold-start badge path', () => {
    const read = (rel: string) => readFileSync(join(here, rel), 'utf8')
    assert.match(read('../db.ts'), /iconPngCache/)
    assert.match(read('../db.ts'), /getCachedIconPngRows/)
    assert.match(read('../db.ts'), /transaction\('iconPngCache', 'readonly'\)/)
    assert.doesNotMatch(read('../homeSnapshot.ts'), /homeSnapshotPngAppIds/)
    assert.match(read('../homeSnapshot.ts'), /never embed PNG data URLs/)
    assert.doesNotMatch(read('../homeSnapshot.ts'), /seedIconPngDataUrl|getIconPngDataUrl/)
    const badgeSrc = read('../../components/AppIconBadge.tsx')
    assert.match(badgeSrc, /seedCatalog/)
    assert.match(
      badgeSrc,
      /if \(seedCatalog \|\| !icon \|\| icon\.kind !== 'catalog'\) return/,
    )
    assert.match(badgeSrc, /scheduleIconPngBake\(icon\)/)
    assert.match(badgeSrc, /whenIconPngReady/)
    assert.doesNotMatch(badgeSrc, /loadIconPngFromIdb/)
    assert.doesNotMatch(badgeSrc, /ensureIconBitmap/)
    assert.doesNotMatch(badgeSrc, /scheduleAppIconReveal/)
    assert.match(badgeSrc, /appIconMaskSrc/)
    assert.match(badgeSrc, /seedCatalog/)
    assert.match(read('./iconPngCache.ts'), /scheduleIconPngBake/)
    assert.match(read('./iconPngCache.ts'), /onlyIds/)
    assert.doesNotMatch(read('./iconPngCache.ts'), /runWhenHostIdle/)
    assert.doesNotMatch(read('../hostDockFirst.ts'), /icon_png_bake/)
    assert.doesNotMatch(read('../hostDockFirst.ts'), /hydrate_icon_pngs_rest/)
    assert.doesNotMatch(read('../hostUiLane.ts'), /icon_png_bake/)
    assert.match(badgeSrc, /appIconMaskSrc\(DEFAULT_APP_PLACEHOLDER_ICON\.id/)
    assert.doesNotMatch(badgeSrc, /appIconMaskSrc\('folder'\)/)
    assert.doesNotMatch(badgeSrc, /LetterTile/)
    assert.doesNotMatch(badgeSrc, /is-letter/)
    assert.doesNotMatch(badgeSrc, /letterFromName/)
    assert.equal(isSeedIconMask(tiled), false)
  })
})
