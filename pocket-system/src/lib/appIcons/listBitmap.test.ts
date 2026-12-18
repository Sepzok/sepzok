import assert from 'node:assert/strict'
import { afterEach, beforeEach, describe, it } from 'node:test'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  bindIconImageSrc,
  ensureIconBitmap,
  getCachedIconBitmap,
  getIconPngDataUrl,
  GLASS_PLATE_ALPHA_DARK,
  GLASS_PLATE_ALPHA_FLAT_LIGHT,
  GLASS_PLATE_ALPHA_LIGHT,
  GLASS_PLATE_ALPHA_OK_LIGHT,
  glassPlateFill,
  iconBitmapCacheKey,
  iconPngCacheKey,
  iconBitmapPx,
  resetIconBitmapForTests,
  resolveGlassGlyphColor,
  resolveIconPaintColor,
  seedIconPngDataUrl,
} from './listBitmap.ts'

const here = dirname(fileURLToPath(import.meta.url))
const calendar = {
  kind: 'catalog' as const,
  id: 'calendar',
  color: '#1d3a2d',
}
const tiled = {
  kind: 'catalog' as const,
  id: 'calendar',
  color: '#1d3a2d',
  background: '#ffffff',
}

beforeEach(() => {
  resetIconBitmapForTests()
})

afterEach(() => {
  resetIconBitmapForTests()
})

describe('icon bitmaps', () => {
  it('keys bitmaps by id, colors, and device pixels', () => {
    assert.equal(iconBitmapPx(56), 56)
    assert.match(iconPngCacheKey(calendar), /\|168\|g0\.82s2$/)
    assert.equal(
      iconBitmapCacheKey(calendar, 56),
      iconBitmapCacheKey({ ...calendar }, 56),
    )
    assert.notEqual(
      iconBitmapCacheKey(calendar, 56),
      iconBitmapCacheKey({ ...calendar, background: '#fff' }, 56),
    )
    assert.equal(resolveIconPaintColor({ kind: 'catalog', id: 'home' }), '#1d3a2d')
    assert.equal(
      resolveIconPaintColor({
        kind: 'catalog',
        id: 'home',
        background: '#1d3a2d',
      }),
      '#f0f5f2',
    )
    assert.equal(
      resolveGlassGlyphColor({
        kind: 'catalog',
        id: 'home',
        color: '#f0f5f2',
        background: '#1d3a2d',
      }),
      '#1d3a2d',
    )
    assert.equal(
      resolveGlassGlyphColor({
        kind: 'catalog',
        id: 'plus',
        color: '#0f172a',
        background: '#2563eb',
      }),
      '#0f172a',
    )
    assert.equal(
      resolveGlassGlyphColor(
        {
          kind: 'catalog',
          id: 'plus',
          color: '#0f172a',
          background: '#2563eb',
        },
        'dark',
      ),
      '#f8fafc',
    )
    assert.equal(
      glassPlateFill('#2563eb', 'light', 'flat'),
      `rgba(37, 99, 235, ${GLASS_PLATE_ALPHA_LIGHT})`,
    )
    assert.equal(
      glassPlateFill('#2563eb', 'dark', 'flat'),
      `rgba(37, 99, 235, ${GLASS_PLATE_ALPHA_DARK})`,
    )
    assert.equal(
      glassPlateFill(undefined, 'light', 'flat'),
      `rgba(255, 255, 255, ${GLASS_PLATE_ALPHA_LIGHT})`,
    )
    assert.equal(
      glassPlateFill('#2563eb', 'light', 'ok'),
      `rgba(37, 99, 235, ${GLASS_PLATE_ALPHA_OK_LIGHT})`,
    )
    assert.ok(GLASS_PLATE_ALPHA_LIGHT >= 0.5)
    assert.ok(GLASS_PLATE_ALPHA_DARK >= GLASS_PLATE_ALPHA_LIGHT)
    assert.ok(GLASS_PLATE_ALPHA_OK_LIGHT < GLASS_PLATE_ALPHA_FLAT_LIGHT)
  })

  it('does not bind img src for maskable seed icons', async () => {
    assert.equal(bindIconImageSrc(calendar, 56), null)
    assert.equal(getCachedIconBitmap(calendar, 56), undefined)
    assert.equal(await ensureIconBitmap(calendar, 56), null)
  })

  it('binds tiled and CDN icons to blob urls, not data urls', async () => {
    const url = await ensureIconBitmap(tiled, 56)
    assert.ok(url)
    assert.match(url!, /^blob:/)
    assert.doesNotMatch(url!, /^data:/)
    assert.equal(getCachedIconBitmap(tiled, 56), url)
    const again = await ensureIconBitmap(tiled, 56)
    assert.equal(again, url)
    const src = readFileSync(join(here, './listBitmap.ts'), 'utf8')
    assert.doesNotMatch(src, /loadImage/)
    assert.doesNotMatch(src, /createElement\('canvas'\)/)
  })

  it('prefers a seeded PNG over a size-specific svg bind', () => {
    const png = 'data:image/png;base64,aGVsbG8='
    seedIconPngDataUrl(tiled, png)
    assert.equal(getIconPngDataUrl(tiled), png)
    assert.equal(getCachedIconBitmap(tiled, 48), png)
    assert.equal(getCachedIconBitmap(tiled, 56), png)
  })

  it('every badge binds an img or mask; seed catalog uses static SVG', () => {
    const badge = readFileSync(join(here, '../../components/AppIconBadge.tsx'), 'utf8')
    assert.match(badge, /getIconPngDataUrl/)
    assert.match(badge, /scheduleIconPngBake\(icon\)/)
    assert.match(badge, /seedCatalog/)
    assert.match(badge, /appIconMaskSrc/)
    assert.match(badge, /is-masked/)
    assert.match(badge, /isSeedIconMask/)
    assert.doesNotMatch(badge, /ensureIconBitmap/)
    assert.doesNotMatch(badge, /bindIconImageSrc/)
    assert.doesNotMatch(badge, /dangerouslySetInnerHTML/)
    assert.doesNotMatch(badge, /renderAppIconSvg/)
    const home = readFileSync(join(here, '../../styles/in-use-home.css'), 'utf8')
    assert.match(home, /\.in-use-home \.host-row\s*\{[^}]*content-visibility:\s*auto/s)
  })
})
