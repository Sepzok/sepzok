import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, it } from 'node:test'

// 「清透玻璃」 Discover guard: the Discover page and its embedded sample cards
// read glass tokens, never an opaque white plate, never blur unless the paint
// probe said ok, and stay inside the Chromium 97 feature set. Locks the
// contract, not pixel values.

const here = dirname(fileURLToPath(import.meta.url))
function read(rel: string) {
  return readFileSync(join(here, rel), 'utf8')
}
function strip(css: string) {
  return css.replace(/\/\*[\s\S]*?\*\//g, '')
}
interface Rule {
  selectors: string[]
  body: string
}
function rules(css: string): Rule[] {
  const out: Rule[] = []
  // Flatten @media blocks: every leaf rule is `selectors { body }`.
  for (const chunk of strip(css).split('}')) {
    const idx = chunk.lastIndexOf('{')
    if (idx < 0) continue
    const head = chunk.slice(0, idx).replace(/@media[^{]*\{/g, '')
    out.push({
      selectors: head
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
      body: chunk.slice(idx + 1),
    })
  }
  return out
}
function bodies(css: string, selector: string): string[] {
  return rules(css)
    .filter((r) => r.selectors.includes(selector))
    .map((r) => r.body)
}

const discoverCss = read('../styles/discover.css')
const storeShellCss = read('../styles/library/store-shell.css')
const embedCss = read('../styles/home-remix-embed.css')
const files: Record<string, string> = {
  'discover.css': discoverCss,
  'home-remix-embed.css': embedCss,
}
const PAINT_OK = "html[data-backdrop-paint='ok']"

describe('discover glass chrome', () => {
  it('has no opaque pure white plate', () => {
    for (const [name, css] of Object.entries(files)) {
      const src = strip(css)
      assert.doesNotMatch(src, /#fff(?:fff)?\b(?!\w)/i, `${name} uses #fff`)
      assert.doesNotMatch(src, /:\s*white\b/i, `${name} uses white`)
      assert.doesNotMatch(
        src,
        /rgb\(\s*255\s*,\s*255\s*,\s*255\s*\)/i,
        `${name} uses opaque rgb(255,255,255)`,
      )
    }
  })

  it('blurs only under the paint probe', () => {
    for (const [name, css] of Object.entries(files)) {
      for (const r of rules(css)) {
        const m = /(?:-webkit-)?backdrop-filter\s*:\s*([^;]+)/.exec(r.body)
        if (!m || m[1].trim() === 'none') continue
        for (const sel of r.selectors) {
          assert.ok(
            sel.startsWith(PAINT_OK),
            `${name}: ungated backdrop-filter on "${sel}"`,
          )
        }
      }
    }
  })

  it('stays inside the Chromium 97 feature set and avoids new pill literals', () => {
    for (const [name, css] of Object.entries(files)) {
      const src = strip(css)
      assert.doesNotMatch(src, /:has\(/, `${name} uses :has()`)
      assert.doesNotMatch(src, /@container/, `${name} uses @container`)
      assert.doesNotMatch(src, /@layer/, `${name} uses @layer`)
      assert.doesNotMatch(src, /color-mix\(/, `${name} uses color-mix()`)
      assert.doesNotMatch(src, /999px/, `${name} adds a 999px radius literal`)
    }
  })

  it('keeps motion short and off under reduced motion', () => {
    assert.match(
      discoverCss,
      /@media \(prefers-reduced-motion: reduce\)[\s\S]*?transition:\s*none/,
    )
    assert.match(
      embedCss,
      /@media \(prefers-reduced-motion: reduce\)[\s\S]*?transition:\s*none/,
    )
    for (const css of Object.values(files)) {
      for (const m of strip(css).matchAll(/transition:[^;]*?(\d+(?:\.\d+)?)(ms|s)\b/g)) {
        const ms = m[2] === 's' ? Number(m[1]) * 1000 : Number(m[1])
        assert.ok(ms <= 300, `transition ${m[0]} longer than 300ms`)
      }
    }
  })

  it('embed cards and the sentinel read glass card tokens', () => {
    const card = bodies(embedCss, '.home-remix--embed .home-remix-card').join('\n')
    assert.match(card, /var\(--glass-card-bg\)/)
    assert.match(card, /var\(--glass-card-border\)/)
    assert.match(card, /var\(--glass-card-shadow\)/)
    assert.match(card, /var\(--glass-radius-card\)/)
    const cta = bodies(embedCss, '.home-remix--embed .home-remix-cta').join('\n')
    assert.doesNotMatch(cta, /background(?:-color|-image)?:/)
    assert.match(cta, /var\(--glass-accent-ink\)/)
    assert.doesNotMatch(cta, /--glass-primary-bg/)
  })

  it('embed grid keeps two equal columns, 1:1 previews and a fixed-size sentinel', () => {
    const grid = bodies(embedCss, '.home-remix--embed .home-remix-grid').join('\n')
    assert.match(grid, /grid-template-columns:\s*repeat\(2,\s*minmax\(0,\s*1fr\)\)/)
    assert.match(grid, /align-items:\s*stretch/)
    assert.doesNotMatch(strip(embedCss), /columns:\s*2/)
    assert.match(embedCss, /aspect-ratio:\s*1\s*\/\s*1/)
    // The sentinel keeps one height whether it is idle or loading, so the
    // observer geometry and the cards above it never move.
    const sentinel = bodies(embedCss, '.home-remix--embed .home-remix-sentinel').join('\n')
    assert.match(sentinel, /min-height:\s*var\(--glass-h-tip\)/)
    assert.doesNotMatch(
      bodies(embedCss, '.home-remix--embed .home-remix-sentinel.is-busy').join('\n'),
      /(?:^|[;\s])(?:height|min-height|margin[a-z-]*|padding-(?:block|top|bottom)[a-z-]*):/,
    )
  })

  it('leaves room under the last card for the dock', () => {
    const wrap = bodies(embedCss, '.home-remix--embed').join('\n')
    assert.match(wrap, /padding:[^;]*calc\(var\(--space-5\)\s*\+\s*8px\)/)
  })

  it('pin is a sticky glass band that reads the sheet tokens', () => {
    const pin = bodies(discoverCss, '.discover-pin').join('\n')
    assert.match(pin, /position:\s*sticky/)
    assert.match(pin, /top:\s*0/)
    assert.match(pin, /var\(--glass-sheet-bg\)/)
    assert.match(pin, /var\(--glass-divider\)/)
  })

  it('action and category chip rows keep snap and a trailing fade', () => {
    // The action row is Discover's own; the category row is the store's chip
    // row, reused as is (see the dedupe guard below).
    const rows: Array<[string, string, string]> = [
      ['discover.css', discoverCss, '.discover-pin-actions'],
      ['store-shell.css', storeShellCss, '.library-category-chips'],
    ]
    for (const [file, css, sel] of rows) {
      const body = bodies(css, sel).join('\n')
      assert.match(body, /scroll-snap-type:\s*x proximity/, `${file} ${sel} lost snap`)
      assert.match(body, /mask-image:\s*linear-gradient\(to right/, `${file} ${sel} lost fade`)
    }
    const chips: Array<[string, string, string]> = [
      ['discover.css', discoverCss, '.discover-pin-btn'],
      ['store-shell.css', storeShellCss, '.library-category-chip'],
    ]
    for (const [file, css, sel] of chips) {
      const body = bodies(css, sel).join('\n')
      assert.match(body, /scroll-snap-align:\s*start/, `${file} ${sel} lost snap align`)
      assert.match(body, /flex:\s*0 0 auto/, `${file} ${sel} can shrink mid-label`)
      assert.match(body, /var\(--glass-chip-bg\)/)
      assert.match(body, /var\(--glass-chip-border\)/)
      assert.match(body, /var\(--glass-radius-pill\)/)
    }
    const active = bodies(storeShellCss, '.library-category-chip.active').join('\n')
    assert.match(active, /var\(--glass-accent-soft\)/)
    assert.match(active, /var\(--glass-accent-edge\)/)
  })

  it('built-in shelf reuses the store styles instead of forking them', () => {
    // Only these two rules depend on the shelf being embedded in the page; any
    // other .store-* / category chip / detail / empty-state rule belongs in
    // library/store-*.css so the store page and Discover cannot drift apart.
    const storeLike =
      /\.(?:store-[\w-]+|library-category-chips?|library-app-detail[\w-]*|empty-state|btn)\b/
    const keep = new Set([
      '.discover-page .store-official',
      '.discover-page .library-category-chips',
    ])
    for (const r of rules(discoverCss)) {
      for (const sel of r.selectors) {
        if (!sel.includes('.discover-page') || !storeLike.test(sel)) continue
        assert.ok(keep.has(sel), `discover.css re-styles store DOM: "${sel}"`)
      }
    }
    // The kept chip-row rule bleeds out of the shelf gutter and re-insets the
    // first chip; it must not restate what the store row already owns.
    const row = bodies(discoverCss, '.discover-page .library-category-chips').join('\n')
    assert.match(row, /margin:\s*0 -16px/)
    assert.match(row, /padding:[^;]*16px/)
    assert.doesNotMatch(row, /mask-image|scroll-snap-type|gap:/)
    // Store rules the shelf relies on stay where Discover can see them.
    assert.ok(
      bodies(storeShellCss, '.store-row-action .btn').length > 0,
      'store-shell.css lost the shared row button rule',
    )
  })

  it('search slot is a glass input with an accent focus ring', () => {
    const field = bodies(discoverCss, '.discover-page .library-apps-search-field').join('\n')
    assert.match(field, /var\(--glass-composer-bg\)/)
    assert.match(field, /var\(--glass-composer-border\)/)
    const focus = bodies(
      discoverCss,
      '.discover-page .library-apps-search-field:focus-within',
    ).join('\n')
    assert.match(focus, /var\(--glass-accent-edge\)/)
    assert.match(focus, /0 0 0 3px/)
  })

  it('page wash overrides the host sheet fill without painting the safe strip', () => {
    const page = bodies(
      discoverCss,
      '.host-launcher-app > .page.host-page.discover-page',
    ).join('\n')
    assert.match(page, /background-image:/)
    assert.doesNotMatch(page, /background(?:-color)?:/)
  })
})

describe('discover nearby chip does not shift the chip row', () => {
  const view = read('./DiscoverView.tsx')
  const bridge = read('../lib/transferBridge.ts')

  it('reserves the chip from the build, not from the late-registered bridge', () => {
    // The bridge registers from startHostPluginRuntime() at boot idle, after
    // the first paint. Whether the chip exists must come from the compile-time
    // unit list; only its enabled state may follow the bridge.
    const nav = /<nav className="discover-pin-actions">[\s\S]*?<\/nav>/.exec(view)?.[0] ?? ''
    assert.ok(nav, 'discover pin nav not found')
    assert.doesNotMatch(
      nav,
      /currentTransferBridge\(\)/,
      'chip row reads the bridge synchronously at render',
    )
    assert.match(nav, /nearbyTransferShipped\(\)\s*\?/)
    assert.match(nav, /disabled=\{!nearbyBridge\}/)
    assert.match(view, /const nearbyBridge = useTransferBridge\(\)/)
  })

  it('restores a saved nearby pane from the build, not from the bridge', () => {
    const fn = /function installedDiscoverPane[\s\S]*?\n\}/.exec(view)?.[0] ?? ''
    assert.match(fn, /nearbyTransferShipped\(\)/)
    assert.doesNotMatch(fn, /currentTransferBridge\(\)/)
  })

  it('bridge announces registration so mounted panels re-render', () => {
    assert.match(bridge, /useSyncExternalStore\(subscribeTransferBridge/)
    assert.match(bridge, /installed = bridge\s*\n\s*emitTransferBridge\(\)/)
    assert.match(
      /export function NearbyTransferPanel[\s\S]*?\n\}/.exec(bridge)?.[0] ?? '',
      /useTransferBridge\(\)/,
      'NearbyTransferPanel must subscribe, or it stays empty after a late register',
    )
  })
})
