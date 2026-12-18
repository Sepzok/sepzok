import assert from 'node:assert/strict'
import { before, describe, it } from 'node:test'
import { setLocaleForTests } from '../i18n/runtime.ts'
import { snapshotHostWork, beginHostWorkWindow } from '../diagnostics/hostWork.ts'
import {
  APP_ICON_IDS,
  DEFAULT_APP_ICON_ID,
  appIconDataUrl,
  formatAppIconList,
  getAppIconDef,
  hasAppIconId,
  iconCatalogTitle,
  listAppIcons,
  normalizeAppIcon,
  renderAppIconSvg,
  sanitizeIconColor,
} from './catalog.ts'

before(() => {
  setLocaleForTests('zh-CN')
})

describe('appIcons catalog', () => {
  it('has unique ids and expected size', () => {
    const ids = listAppIcons().map((d) => d.id)
    assert.equal(ids.length, new Set(ids).size)
    assert.equal(ids.length, APP_ICON_IDS.length)
    assert.ok(ids.length >= 24)
    assert.ok(hasAppIconId('calendar'))
    assert.ok(hasAppIconId('checklist'))
    assert.ok(hasAppIconId('popal'))
    assert.ok(hasAppIconId('folder'))
    assert.equal(hasAppIconId('not-a-real-icon'), false)
    assert.equal(DEFAULT_APP_ICON_ID, 'popal')
    assert.ok(APP_ICON_IDS.includes(DEFAULT_APP_ICON_ID))
  })

  it('renders svg without emoji / surrogates', () => {
    beginHostWorkWindow()
    const svg = renderAppIconSvg({
      kind: 'catalog',
      id: 'calendar',
      color: '#f0f5f2',
      background: '#1d3a2d',
    })
    assert.match(svg, /<svg[\s\S]*<\/svg>/)
    assert.match(svg, /viewBox="0 0 32 32"/)
    assert.doesNotMatch(svg, /[\uD800-\uDFFF]/)
    assert.equal(snapshotHostWork().icon_svg?.n, 1)
    assert.doesNotMatch(svg, /emoji/i)
    assert.ok(getAppIconDef('calendar'))
  })

  it('rejects unknown id on render', () => {
    assert.throws(
      () => renderAppIconSvg({ kind: 'catalog', id: 'nope' }),
      /未知图标/,
    )
  })

  it('sanitizes colors', () => {
    assert.equal(sanitizeIconColor(undefined, 'currentColor'), 'currentColor')
    assert.equal(sanitizeIconColor('#abc', '#000'), '#abc')
    assert.throws(() => sanitizeIconColor('red', '#000'), /非法颜色/)
    assert.throws(() => sanitizeIconColor('<script>', '#000'), /非法颜色/)
  })

  it('normalizes package icon fields (import path)', () => {
    assert.deepEqual(
      normalizeAppIcon({
        kind: 'catalog',
        id: 'note',
        color: '#fff',
        background: '#123456',
      }),
      {
        kind: 'catalog',
        id: 'note',
        color: '#fff',
        background: '#123456',
      },
    )
    // Valid Lucide-style id kept for later CDN hydrate on other devices.
    assert.deepEqual(normalizeAppIcon({ kind: 'catalog', id: 'alarm-clock' }), {
      kind: 'catalog',
      id: 'alarm-clock',
    })
    assert.equal(
      normalizeAppIcon({ kind: 'catalog', id: 'Bad_Icon' }),
      undefined,
    )
    assert.equal(normalizeAppIcon(null), undefined)
    assert.deepEqual(
      normalizeAppIcon({ kind: 'catalog', id: 'home', color: 'red' }),
      { kind: 'catalog', id: 'home' },
    )
  })

  it('builds data url and list text', () => {
    const url = appIconDataUrl({ kind: 'catalog', id: 'home' })
    assert.match(url, /^data:image\/svg\+xml/)
    const list = formatAppIconList()
    assert.match(list, /calendar/)
    assert.match(list, /popal/)
    assert.match(list, /禁止 emoji/)
    assert.match(list, /search_icons/)
  })

  it('draws the default host-logo glyph, not a folder', () => {
    const def = getAppIconDef('popal')
    assert.ok(def)
    assert.match(def.paths, /C21\.2 7\.5 20\.6 8\.6 20 9\.1/)
    assert.match(def.paths, /C2\.2 16\.8 1\.8 14\.5 3\.3 11\.6/)
    assert.match(def.paths, /19\.2 5/)
    assert.match(def.paths, /<line /)
    assert.match(def.paths, /y1="10\.2" y2="12\.1"/)
    assert.match(def.paths, /Q12 15\.4/)
    assert.doesNotMatch(def.paths, /C21\.6 11\.8 22\.2 15\.4/)
    assert.doesNotMatch(def.paths, /C1\.4 16\.4 1\.2 13\.8 4\.4 12/)
    assert.doesNotMatch(def.paths, /C4\.2 8\.6 7\.4 6\.5/)
    assert.doesNotMatch(def.paths, /Q12 14\.3/)
    assert.doesNotMatch(def.paths, /Q12 16\.2/)
    assert.doesNotMatch(def.paths, /C13\.2 3\.1 16\.1 3\.1/)
    assert.doesNotMatch(def.paths, /M20 20a2 2 0 0 0 2-2V8/)
    const svg = renderAppIconSvg({ kind: 'catalog', id: DEFAULT_APP_ICON_ID })
    assert.match(svg, /C21\.2 7\.5 20\.6 8\.6 20 9\.1/)
    assert.doesNotMatch(svg, /M20 20a2 2 0 0 0 2-2V8/)
    assert.equal(iconCatalogTitle('popal'), '随造 / 默认')
  })
})

