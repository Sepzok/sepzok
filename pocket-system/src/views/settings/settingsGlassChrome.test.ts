import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, it } from 'node:test'
import { readSettingsCss } from '../../../scripts/lib/read-settings-css.mjs'

// 「清透玻璃」 settings guard: settings surfaces read glass tokens, never an
// opaque white plate, never blur outside the paint probe, stay inside the
// Chromium 97 feature set, keep touch-sized rows. Locks the contract, not pixels.

const here = dirname(fileURLToPath(import.meta.url))
const stylesDir = join(here, '../../styles')

function strip(css: string) {
  return css.replace(/\/\*[\s\S]*?\*\//g, '')
}

/** Settings stylesheet family: settings.css (with its imports) plus the sibling settings-*.css sheets. */
function settingsFamily(): Record<string, string> {
  const files: Record<string, string> = { 'settings.css (expanded)': readSettingsCss() }
  for (const name of readdirSync(stylesDir)) {
    if (/^settings-.*\.css$/.test(name)) files[name] = readFileSync(join(stylesDir, name), 'utf8')
  }
  return files
}

interface Rule {
  selector: string
  body: string
}

/** Flat rule list. Nested at-rule wrappers (@media / @supports) keep only the innermost selector. */
function rules(css: string): Rule[] {
  const out: Rule[] = []
  for (const chunk of strip(css).split('}')) {
    const parts = chunk.split('{')
    if (parts.length < 2) continue
    out.push({ selector: parts[parts.length - 2].trim(), body: parts[parts.length - 1] })
  }
  return out
}

function declValues(body: string, prop: RegExp): string[] {
  return body
    .split(';')
    .map((d) => d.trim())
    .filter((d) => prop.test(d.split(':')[0].trim()))
    .map((d) => d.slice(d.indexOf(':') + 1).trim())
}

const family = settingsFamily()
const all = Object.entries(family)

describe('settings glass chrome', () => {
  it('loads the glass layer from settings.css', () => {
    assert.match(readFileSync(join(stylesDir, 'settings.css'), 'utf8'), /settings\/settings-glass\.css/)
  })

  it('has no opaque pure-white panel (the pairing QR plate is the only white surface)', () => {
    const white = /^(#fff(fff)?|white|var\(--[\w-]+,\s*#fff(fff)?\))$/i
    for (const [name, css] of all) {
      for (const rule of rules(css)) {
        for (const value of declValues(rule.body, /^background(-color)?$/)) {
          if (!white.test(value)) continue
          assert.equal(rule.selector, '.mine-devices-pair-qr', `${name}: opaque white background on ${rule.selector}`)
        }
      }
    }
  })

  it('blurs only under the paint probe', () => {
    for (const [name, css] of all) {
      for (const rule of rules(css)) {
        if (declValues(rule.body, /^(-webkit-)?backdrop-filter$/).length === 0) continue
        assert.match(
          rule.selector,
          /html\[data-backdrop-paint='ok'\]/,
          `${name}: ungated backdrop-filter on ${rule.selector}`,
        )
      }
    }
  })

  it('stays inside the Chromium 97 feature set', () => {
    for (const [name, css] of all) {
      const bare = strip(css)
      assert.doesNotMatch(bare, /:has\(/, `${name} uses :has()`)
      assert.doesNotMatch(bare, /@container|@layer/, `${name} uses container queries or @layer`)
    }
    const glass = strip(readFileSync(join(stylesDir, 'settings/settings-glass.css'), 'utf8'))
    assert.doesNotMatch(glass, /color-mix\(/, 'the new glass layer must not use color-mix')
  })

  it('has no 999px pill literals; pills read the glass radius token', () => {
    for (const [name, css] of all) {
      assert.doesNotMatch(strip(css), /\b999px\b/, `${name} has a 999px literal`)
    }
  })

  it('keeps every row type at touch height (44px or more)', () => {
    const rowSelectors = [
      '.settings-nav-row',
      '.settings-choice-row',
      '.settings-action-row',
      '.settings-toggle-row',
      '.settings-profile-card',
    ]
    const css = family['settings.css (expanded)']
    for (const sel of rowSelectors) {
      const heights = rules(css)
        .filter((r) => r.selector.split(',').some((s) => s.trim() === sel))
        .flatMap((r) => declValues(r.body, /^min-height$/))
      assert.ok(heights.length > 0, `${sel} declares a min-height`)
      for (const h of heights) {
        const px = h === 'var(--touch)' ? 44 : Number.parseFloat(h)
        assert.ok(px >= 44, `${sel} min-height ${h} is under 44px`)
      }
    }
  })

  it('group cards read glass card tokens, not the old slab', () => {
    const css = family['settings.css (expanded)']
    const card = rules(css).filter((r) => r.selector === '.settings-group-card')
    assert.ok(card.length > 0)
    const body = card.map((r) => r.body).join(';')
    assert.match(body, /background-color:\s*var\(--glass-card-bg\)/)
    assert.match(body, /border:\s*1px solid var\(--glass-card-border\)/)
    assert.match(body, /box-shadow:\s*var\(--glass-card-shadow\)/)
    assert.match(body, /border-radius:\s*var\(--glass-radius-card\)/)
    assert.doesNotMatch(body, /--color-bg-elevated|--depth-|--edge-line/)
    const dividers = rules(css)
      .filter((r) => /\.settings-group-card > :is\(/.test(r.selector))
      .flatMap((r) => declValues(r.body, /^border-block-start$/))
    assert.ok(dividers.length > 0 && dividers.every((d) => /var\(--glass-divider\)/.test(d)))
  })

  it('group footer and title stay quiet: no warning color, no paper, no pill', () => {
    const css = family['settings.css (expanded)']
    for (const sel of ['.settings-group-footer', '.settings-group-title']) {
      const body = rules(css)
        .filter((r) => r.selector === sel)
        .map((r) => r.body)
        .join(';')
      assert.ok(body.length > 0, `${sel} is styled`)
      assert.doesNotMatch(body, /--color-warn|--color-danger|background|border-radius/, `${sel} is loud`)
      assert.match(body, /padding:\s*0 var\(--space-4\)/, `${sel} keeps the in-card text inset`)
    }
  })

  it('hint button is one small round glass icon button', () => {
    const css = family['settings.css (expanded)']
    const body = rules(css)
      .filter((r) => r.selector === '.settings-hint-button-icon')
      .map((r) => r.body)
      .join(';')
    assert.match(body, /border-radius:\s*var\(--glass-radius-pill\)/)
    assert.match(body, /--glass-control-bg/)
  })

  it('switches use the accent gradient when on and a weak track when off', () => {
    const css = family['settings.css (expanded)']
    const on = rules(css).filter(
      (r) => r.selector === '.settings-switch-input:checked + .settings-switch-track',
    )
    assert.ok(on.some((r) => /var\(--glass-accent-gradient\)/.test(r.body)))
    const track = rules(css).filter((r) => r.selector === '.settings-switch-track')
    assert.ok(track.some((r) => /border-radius:\s*var\(--glass-radius-pill\)/.test(r.body)))
  })

  it('fixed settings bars read the safe-area tokens', () => {
    for (const [name, css] of all) {
      for (const rule of rules(css)) {
        if (!/position:\s*(fixed|sticky)/.test(rule.body)) continue
        if (!/(^|;)\s*(top|bottom)\s*:/.test(rule.body)) continue
        const tops = declValues(rule.body, /^(top)$/)
        for (const v of tops) {
          if (/^0(px)?$/.test(v)) continue
          assert.match(v, /--safe-top|--safe-t\b|safe-area-inset-top/, `${name}: ${rule.selector} top ignores the safe area`)
        }
      }
    }
  })
})
