import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, it } from 'node:test'
import { readInUseHomeCss } from '../../../scripts/lib/read-styles-source.mjs'

// 「清透玻璃」 home guard: floating home chrome reads glass tokens, never an
// opaque white plate, never blurs unless the paint probe said ok, and stays
// inside the Chromium 97 feature set. Locks the contract, not pixel values.

const here = dirname(fileURLToPath(import.meta.url))
function read(rel: string) {
  return readFileSync(join(here, rel), 'utf8')
}
function strip(css: string) {
  return css.replace(/\/\*[\s\S]*?\*\//g, '')
}
function ruleBodies(css: string, selector: string): string[] {
  const out: string[] = []
  for (const rule of strip(css).split('}')) {
    const [head, body] = rule.split('{')
    if (body === undefined) continue
    if (head.split(',').some((s) => s.trim() === selector)) out.push(body)
  }
  return out
}

const dockCss = read('../../styles/in-use-home-dock.css')
const tipCss = read('../../styles/in-use-home-tip.css')
const manageCss = read('../../styles/home-manage.css')
const remixCss = read('../../styles/home-remix.css')
const iconsCss = read('../../styles/library/library-apps-icons.css')
const hostPageCss = read('../../styles/library/library-host-page.css')
const glassFiles: Record<string, string> = {
  'in-use-home-dock.css': dockCss,
  'in-use-home-tip.css': tipCss,
  'home-manage.css': manageCss,
}

describe('home glass chrome', () => {
  it('is loaded by the home entry, between the sheet and the cloud tail', () => {
    const entry = read('../../styles/in-use-home-entry.css')
    const order = [
      './in-use-home.css',
      './in-use-home-dock.css',
      './in-use-home-tip.css',
      './in-use-home-cloud.css',
    ].map((f) => entry.indexOf(`'${f}'`))
    assert.ok(order.every((i) => i >= 0), 'every home sheet is imported')
    assert.deepEqual([...order].sort((a, b) => a - b), order)
    assert.match(readInUseHomeCss(), /\.home-chat-dock-row\s*\{/)
  })

  it('floating plates use glass tokens, not opaque white or the old slab', () => {
    for (const [name, css] of Object.entries(glassFiles)) {
      const bare = strip(css)
      assert.doesNotMatch(bare, /#fff\b|#ffffff\b|(?<![-\w])white(?![-\w])/i, `${name} has a white plate`)
      assert.doesNotMatch(bare, /#f8fafc|--color-bg-panel|--color-bg-elevated/, `${name} uses the old slab`)
      assert.doesNotMatch(bare, /--host-tip-glass/, `${name} reads the pre-glass tip plate`)
    }
    for (const sel of ['.in-use-home .home-manage-batch-bar', '.home-manage-text-btn']) {
      const body = ruleBodies(manageCss, sel).join('\n')
      assert.match(body, /var\(--glass-(control|ghost)-bg\)/, `${sel} plate`)
    }
  })

  it('blur only sits under the paint probe, on the row ::before layer', () => {
    for (const [name, css] of Object.entries(glassFiles)) {
      for (const rule of strip(css).split('}')) {
        const [head, body] = rule.split('{')
        if (body === undefined || !/backdrop-filter\s*:(?!\s*none)/.test(body)) continue
        const sel = head.trim()
        const gated =
          /html\[data-backdrop-paint='ok'\]/.test(sel) ||
          /html:not\(\[data-backdrop-paint='ok'\]\)/.test(sel)
        assert.ok(gated, `${name}: ungated backdrop-filter on ${sel}`)
      }
    }
    assert.match(
      dockCss,
      /html\[data-backdrop-paint='ok'\] \.home-chat-dock-row::before\s*\{[^}]*backdrop-filter/s,
    )
    assert.doesNotMatch(
      ruleBodies(dockCss, '.home-chat-dock-row').join('\n'),
      /backdrop-filter/,
      'the row holds the options menu: its blur lives on ::before (Backdrop Root)',
    )
    assert.doesNotMatch(
      ruleBodies(dockCss, '.home-chat-dock-menu').join('\n'),
      /backdrop-filter/,
    )
  })

  it('dock is one glass composer bar with a soft focus ring, in every tier', () => {
    assert.match(
      ruleBodies(dockCss, '.home-chat-dock-row').join('\n'),
      /border-radius:\s*var\(--glass-radius-pill\)/,
    )
    assert.match(
      strip(dockCss),
      /:root \.home-chat-dock > \.home-chat-dock-row:focus-within\s*\{[^}]*--glass-accent-edge/,
    )
    // Same bar in manage state: the organize action lives inside it as a soft accent pill.
    assert.match(
      ruleBodies(dockCss, '.home-chat-dock-organize').join('\n'),
      /background-color:\s*var\(--glass-accent-soft\)/,
    )
    assert.match(
      ruleBodies(dockCss, '.home-chat-dock').join('\n'),
      /padding:\s*0 16px calc\(8px \+ var\(--safe-bottom,\s*0px\)\)/,
    )
  })

  it('tip is a 13px glass pill in a row whose height never changes', () => {
    const tip = ruleBodies(tipCss, '.host-home-info-tip').join('\n')
    assert.match(tip, /height:\s*var\(--glass-h-tip\)/)
    assert.match(tip, /background-color:\s*var\(--glass-tip-bg\)/)
    for (const sel of ['.host-home-info-tip-mark', '.host-home-info-tip-text']) {
      assert.match(ruleBodies(tipCss, sel).join('\n'), /font-size:\s*var\(--glass-font-tip\)/)
    }
    const home = read('../../styles/in-use-home.css')
    assert.match(
      ruleBodies(home, '.host-home-info-tips')
        .concat(ruleBodies(home, '.host-home-info-parked'))
        .join('\n'),
      /height:\s*3\.25rem[\s\S]*min-height:\s*3\.25rem/,
    )
  })

  it('top bar: weak hint, secondary pill and primary pill share one height', () => {
    const btn = ruleBodies(manageCss, '.home-manage-text-btn').join('\n')
    assert.match(btn, /height:\s*var\(--glass-h-ghost\)/)
    const done = ruleBodies(manageCss, '.home-manage-chrome .library-apps-done-btn').join('\n')
    assert.doesNotMatch(done, /\bheight:/, 'done inherits the same height from the pill rule')
    assert.match(done, /background-image:\s*var\(--glass-primary-bg\)/)
    assert.match(
      ruleBodies(manageCss, '.home-manage-hint').join('\n'),
      /font-size:\s*var\(--glass-font-tip\)[\s\S]*text-overflow:\s*ellipsis/,
    )
  })

  it('category chips scroll whole chips and fade, never crop a label', () => {
    const box = ruleBodies(manageCss, '.in-use-home .home-manage-category-chips').join('\n')
    assert.match(box, /scroll-snap-type:\s*x proximity/)
    assert.match(box, /mask-image:\s*linear-gradient\(to right/)
    assert.match(box, /-webkit-mask-image:/)
    const chip = ruleBodies(
      manageCss,
      '.in-use-home .home-manage-category-chips .library-category-chip',
    ).join('\n')
    assert.match(chip, /scroll-snap-align:\s*start/)
    assert.match(chip, /text-overflow:\s*ellipsis/)
    assert.match(chip, /flex:\s*0 0 auto/)
    assert.match(chip, /height:\s*var\(--glass-h-chip\)/)
  })

  it('sample cards: glass card, one figure shape, two-line text, fixed action', () => {
    const scope = '.home-remix:not(.home-remix--embed)'
    const card = ruleBodies(remixCss, `${scope} .home-remix-card`).join('\n')
    assert.match(card, /background-color:\s*var\(--glass-card-bg\)/)
    assert.match(card, /border-radius:\s*var\(--glass-radius-card\)/)
    assert.match(
      ruleBodies(remixCss, `${scope} .home-remix-figure[data-shape='tall']`).join('\n'),
      /aspect-ratio:\s*1 \/ 1/,
    )
    assert.match(ruleBodies(remixCss, `${scope} .home-remix-prompt`).join('\n'), /-webkit-line-clamp:\s*2/)
    const cta = ruleBodies(remixCss, `${scope} .home-remix-cta`).join('\n')
    assert.match(cta, /height:\s*38px/)
    assert.match(cta, /width:\s*100%/)
    assert.match(cta, /var\(--glass-primary-bg\)/)
    // Discover keeps its own cards: nothing glass leaks into the embed variant.
    assert.doesNotMatch(
      strip(remixCss.split('/* Home sample cards')[0] ?? ''),
      /--glass-/,
    )
  })

  it('new mark is a small pill on the icon corner, off the artwork', () => {
    const body = ruleBodies(iconsCss, '.app-new-badge').join('\n')
    const height = Number(/height:\s*(\d+)px/.exec(body)?.[1])
    assert.ok(height > 0 && height <= 16, `badge height ${height}`)
    assert.match(body, /right:\s*-[5-9]px/)
    assert.match(body, /top:\s*-[4-9]px/)
    assert.doesNotMatch(body, /--color-danger/)
    assert.match(body, /rgba\(var\(--glass-accent-rgb\)/)
  })

  it('keeps the unopened state audible while using a quiet mark on home only', () => {
    const mark = ruleBodies(tipCss, '.in-use-home--launcher .apps-icon-badge-wrap .app-new-badge').join('\n')
    assert.match(mark, /width: 8px/)
    assert.match(mark, /height: 8px/)
    const cell = read('../../components/LibraryAppsIconCell.tsx')
    assert.match(cell, /if \(showNewAppDot\) ariaLabelParts.push\(newAppAria\)/)
    assert.match(cell, /aria-label=\{ariaLabel\}/)
  })

  it('lets a single idle tip expire without rotating or hiding a swiped tip', () => {
    const bar = read('../../components/HostHomeInfoBar.tsx')
    assert.match(bar, /useHomeInfoTip\(\s*showIdleTip,\s*facets.length === 1/)
    assert.match(bar, /tip\.scope' && !hasDeviceMenu/)
    assert.match(bar, /setTimeout\(\(\) => setExpired\(true\), HOME_INFO_TIP_MS\)/)
    assert.doesNotMatch(bar, /setInterval/)
    assert.match(bar, /standalone && expired/)
    assert.match(bar, /else if \(tip\)/)
  })

  it('icon names stay one line at 12px or larger; page dots keep fixed hit boxes', () => {
    const name = ruleBodies(iconsCss, '.apps-icon-name').join('\n')
    assert.match(name, /white-space:\s*nowrap/)
    assert.match(name, /text-overflow:\s*ellipsis/)
    const px = /font-size:\s*([\d.]+)rem/.exec(name)
    assert.ok(px && Number(px[1]) * 16 >= 12, 'icon label is at least 12px')
    const dot = ruleBodies(hostPageCss, '.apps-screen-dot').join('\n')
    assert.match(dot, /width:\s*16px[\s\S]*height:\s*16px/)
    assert.match(
      ruleBodies(hostPageCss, '.apps-screen-dot.is-on::after').join('\n'),
      /background:\s*var\(--glass-accent\)/,
    )
  })

  it('stays inside Chromium 97: no :has, container queries or @layer', () => {
    for (const [name, css] of Object.entries(glassFiles)) {
      const bare = strip(css)
      assert.doesNotMatch(bare, /:has\(/, `${name} uses :has`)
      assert.doesNotMatch(bare, /@container|@layer/, `${name} uses @container / @layer`)
    }
  })

  it('fixed bars read the safe areas through --safe-* variables', () => {
    assert.match(strip(dockCss), /var\(--safe-bottom,\s*0px\)/)
    assert.doesNotMatch(strip(dockCss), /env\(safe-area-inset-bottom/)
  })
})
