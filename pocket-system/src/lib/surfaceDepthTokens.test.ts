import assert from 'node:assert/strict'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, it } from 'node:test'
import { readStyleBundle } from '../styles/styleBundle.ts'

const here = dirname(fileURLToPath(import.meta.url))
const ROOT_LIGHT_TOKENS = [
  '--edge-line',
  '--edge-line-strong',
  '--edge-line-soft',
  '--edge-lip',
  '--depth-sheen',
  '--depth-sheen-accent',
  '--depth-control',
  '--depth-control-hover',
  '--depth-control-pressed',
  '--depth-primary',
  '--depth-primary-pressed',
  '--depth-card',
  '--depth-card-hover',
  '--depth-float',
  '--depth-inset',
  '--depth-well-fill',
  '--depth-well-field',
] as const

const DARK_OVERRIDE_TOKENS = [
  '--edge-line',
  '--edge-line-strong',
  '--edge-line-soft',
  '--edge-lip',
  '--edge-lip-soft',
  '--edge-shade-1',
  '--edge-shade-2',
  '--edge-shade-3',
] as const

describe('surface depth tokens', () => {
  const depthCss = readFileSync(join(here, '../styles/surface-depth.css'), 'utf8')
  const indexCss = readFileSync(join(here, '../index.css'), 'utf8')
  const topbarCss = readFileSync(
    join(here, '../styles/components/components-chrome-topbar.css'),
    'utf8',
  )

  it('defines role tokens on :root (light)', () => {
    const rootMatch = depthCss.match(/:root\s*\{([\s\S]*?)\n\}/)
    assert.ok(rootMatch, ':root block must exist')
    const rootBlock = rootMatch[1]
    for (const token of ROOT_LIGHT_TOKENS) {
      assert.match(
        rootBlock,
        new RegExp(`${token.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}:`),
        `${token} must be defined on :root`,
      )
    }
  })

  it('overrides edge, lip, and shade tokens for dark skins', () => {
    assert.match(depthCss, /\[data-appearance='dark'\]/)
    const darkStart = depthCss.indexOf("[data-appearance='dark']")
    const darkEnd = depthCss.indexOf('/* Reduced chrome', darkStart)
    assert.ok(darkStart >= 0 && darkEnd > darkStart, 'dark token block must exist')
    const darkBlock = depthCss.slice(darkStart, darkEnd)
    assert.match(darkBlock, /\[data-skin='bloom'\]/)
    for (const token of DARK_OVERRIDE_TOKENS) {
      assert.match(
        darkBlock,
        new RegExp(`${token.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}:`),
        `${token} must be overridden in the dark selector group`,
      )
    }
  })

  it('loads surface-depth before components and avoids color-mix / :has', () => {
    const depthAt = indexCss.indexOf("@import './styles/surface-depth.css'")
    const componentsAt = indexCss.indexOf("@import './styles/components.css'")
    assert.ok(depthAt >= 0, 'index.css must import surface-depth.css')
    assert.ok(componentsAt >= 0, 'index.css must import components.css')
    assert.ok(depthAt < componentsAt, 'surface-depth must import before components.css')
    assert.doesNotMatch(depthCss, /color-mix\(/)
    assert.doesNotMatch(depthCss, /:has\(/)
  })

  it('wires global .btn family to glass control and primary tokens', () => {
    const btnRule = topbarCss.match(/\.btn\s*\{[^}]+\}/)?.[0] ?? ''
    const primaryRule = topbarCss.match(/\.btn-primary\s*\{[^}]+\}/)?.[0] ?? ''
    assert.match(btnRule, /var\(--glass-control-bg\)/)
    assert.match(btnRule, /var\(--glass-control-border\)/)
    assert.match(primaryRule, /var\(--glass-primary-bg\)/)
    assert.match(primaryRule, /var\(--glass-primary-shadow\)/)
  })

  it('keeps filled accent controls flat: no dark rim', () => {
    const rootMatch = depthCss.match(/:root\s*\{([\s\S]*?)\n\}/)
    assert.ok(rootMatch)
    assert.match(rootMatch[1], /--depth-primary:\s*none\s*;/)
    assert.match(rootMatch[1], /--depth-primary-pressed:\s*none\s*;/)
    const darkStart = depthCss.indexOf("[data-appearance='dark']")
    const darkEnd = depthCss.indexOf('/* Reduced chrome', darkStart)
    assert.doesNotMatch(depthCss.slice(darkStart, darkEnd), /--depth-primary:\s*inset/)

    const primaryRule = topbarCss.match(/\.btn-primary\s*\{[^}]+\}/)?.[0] ?? ''
    assert.match(primaryRule, /border-color:\s*transparent/)
    assert.match(primaryRule, /var\(--glass-primary-ink\)/)
    assert.doesNotMatch(primaryRule, /accent-dim/)
    const active =
      topbarCss.match(/\.btn-primary:active:not\(:disabled\)\s*\{[^}]+\}/)?.[0] ?? ''
    assert.match(active, /border-color:\s*transparent/)
    assert.match(active, /var\(--glass-primary-bg\)/)

    const styleRoot = join(here, '../styles')
    const files: string[] = []
    const walk = (dir: string) => {
      for (const name of readdirSync(dir)) {
        const full = join(dir, name)
        if (statSync(full).isDirectory()) walk(full)
        else if (name.endsWith('.css')) files.push(full)
      }
    }
    walk(styleRoot)
    const rimmed: string[] = []
    for (const file of files) {
      const css = readFileSync(file, 'utf8')
      for (const rule of css.matchAll(/([^{}]+)\{([^}]*)\}/g)) {
        const body = rule[2]
        if (
          /background(?:-color)?:\s*var\(--color-accent\)/.test(body) &&
          /border-color:\s*var\(--color-accent-dim\)/.test(body)
        ) {
          rimmed.push(`${file.slice(styleRoot.length + 1)}: ${rule[1].trim().split('\n').pop()}`)
        }
      }
    }
    assert.deepEqual(rimmed, [])
  })

  it('floats host toasts and system dialogs on glass card tokens', () => {
    const shellNavCss = readStyleBundle(join(here, '../styles/shell-nav.css'))
    const toastRule = shellNavCss.match(/\.host-toast\s*\{[^}]+\}/)?.[0] ?? ''
    const hostDialogRule =
      shellNavCss.match(/\.modal\.host-dialog-modal\s*\{[^}]+\}/)?.[0] ?? ''
    assert.match(toastRule, /var\(--glass-card-shadow\)/)
    assert.match(toastRule, /var\(--glass-card-border\)/)
    assert.match(hostDialogRule, /var\(--glass-card-shadow\)/)
    assert.match(hostDialogRule, /var\(--glass-card-border\)/)
  })

  it('keeps boxless text fields from inheriting the global inset shadow', () => {
    // .field-input / .field-textarea carry --depth-inset. A rule that strips the border to sit inside a
    // container (composer pill, inline title edit) must also say box-shadow, or a square well shows through.
    const styleRoot = join(here, '..')
    const files: string[] = []
    const walk = (dir: string) => {
      for (const name of readdirSync(dir)) {
        const full = join(dir, name)
        if (statSync(full).isDirectory()) walk(full)
        else if (name.endsWith('.css')) files.push(full)
      }
    }
    walk(styleRoot)
    const offenders: string[] = []
    for (const file of files) {
      const css = readFileSync(file, 'utf8')
      for (const m of css.matchAll(/([^{}]*\.field-(?:input|textarea)[^{}]*)\{([^}]*)\}/g)) {
        const body = m[2]
        if (/border(?:-width)?:\s*(?:0|none)\b/.test(body) && !/box-shadow/.test(body)) {
          offenders.push(`${file.slice(styleRoot.length + 1)}: ${m[1].trim().split('\n').pop()}`)
        }
      }
    }
    assert.deepEqual(offenders, [])
  })

  it('draws the composer as one well with no boxed text field inside', () => {
    const composer = readFileSync(
      join(here, '../components/composer/voice-first-composer.css'),
      'utf8',
    )
    const studio = readFileSync(join(here, '../styles/studio/studio-composer.css'), 'utf8')
    // 清透玻璃：输入条是半透明胶囊（玻璃输入底 + 细边），不再是凹陷井。
    assert.match(composer, /\.voice-first-composer-box \{[^}]*--glass-composer-bg/s)
    assert.match(composer, /\.voice-first-composer-box \{[^}]*border-radius:\s*var\(--glass-radius-pill\)/s)
    assert.match(
      composer,
      /\.voice-first-composer-box \.voice-first-composer-input\.field-textarea,[^{]*\{[^}]*box-shadow:\s*none/s,
    )
    assert.match(
      studio,
      /\.studio-composer-input\.field-textarea \{[^}]*box-shadow:\s*none/s,
    )
    assert.doesNotMatch(
      studio,
      /\.studio-composer-input\.field-textarea \{[^}]*background-color:\s*var\(--color-bg-panel\)/s,
    )
  })

  it('co-locates border-radius with outer card/float shadows on notice and float lanes', () => {
    const noticeCss = readFileSync(
      join(here, '../styles/settings/settings-notice-layout.css'),
      'utf8',
    )
    const noticeRule = noticeCss.match(/\.notice,\s*\n\.banner\s*\{[^}]+\}/)?.[0] ?? ''
    assert.match(noticeRule, /border-radius:\s*var\(--glass-radius-card\)/)
    assert.match(noticeRule, /var\(--glass-card-shadow\)/)
    const barRule = noticeCss.match(/\.notice\.notice--bar\s*\{[^}]+\}/)?.[0] ?? ''
    assert.match(barRule, /border-radius:\s*0/)

    const footCss = readFileSync(
      join(here, '../styles/studio/studio-create-sheet-body.part2.css'),
      'utf8',
    )
    const footLane = footCss.match(/\.studio-create-foot-float\s*\{[^}]+\}/)?.[0] ?? ''
    assert.match(footLane, /padding:/)
    assert.match(footLane, /overflow-y:\s*auto/)
    const footCard =
      footCss.match(
        /\.studio-create-foot-float > \*:not\(\.studio-create-foot-stop\)\s*\{[^}]+\}/,
      )?.[0] ?? ''
    assert.match(footCard, /border-radius:/)
    assert.match(footCard, /var\(--glass-card-shadow\)/)

    const shellCss = readFileSync(join(here, '../styles/studio/studio-shell.css'), 'utf8')
    const transientLane = shellCss.match(/\.studio-transient-layer\s*\{[^}]+\}/)?.[0] ?? ''
    assert.match(transientLane, /padding:/)
    const transientChild = shellCss.match(/\.studio-transient-layer > \*\s*\{[^}]+\}/)?.[0] ?? ''
    assert.match(transientChild, /border-radius:\s*var\(--glass-radius-card\)/)
    assert.match(transientChild, /var\(--glass-card-shadow\)/)

    const cardsCss = readFileSync(
      join(here, '../styles/components/components-pages-forms.css'),
      'utf8',
    )
    for (const sel of ['.hero-panel', '.setup-stack-item', '.share-panel', '.share-card', '.app-card']) {
      const esc = sel.replace('.', '\\.')
      // Prefer the card rule that already owns the glass card shadow (skip short overrides).
      const rule =
        [...cardsCss.matchAll(new RegExp(`${esc}\\s*\\{[^}]+\\}`, 'g'))]
          .map((m) => m[0])
          .find((block) => /var\(--glass-card-shadow\)/.test(block)) ?? ''
      assert.match(rule, /var\(--glass-card-shadow\)/, `${sel} must keep glass card shadow`)
      assert.match(rule, /border-radius:\s*var\(--glass-radius-card\)/, `${sel} must round with its card shadow`)
    }

    const rememberCss = readFileSync(join(here, '../styles/remember-ask-card.css'), 'utf8')
    const hostRule = rememberCss.match(/\.remember-ask-card--host\s*\{[^}]+\}/)?.[0] ?? ''
    assert.match(hostRule, /overflow:\s*visible/)
    assert.match(hostRule, /var\(--glass-card-shadow\)/)
    assert.match(
      rememberCss,
      /\.remember-ask-card--host \.remember-ask-card-body\s*\{[^}]*overflow:\s*auto/s,
    )
  })
})
