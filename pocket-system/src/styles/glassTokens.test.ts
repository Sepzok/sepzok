// Guard for the clear-glass style (docs/design/GLASS_STYLE.md): tokens exist, blur only
// under the paint probe, no opaque white panels, nothing newer than Chromium 97.
import assert from 'node:assert/strict'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, it } from 'node:test'
import { readStyleBundle } from './styleBundle.ts'

const here = dirname(fileURLToPath(import.meta.url))
const root = join(here, '../..')

function read(rel: string): string {
  return readFileSync(join(root, rel), 'utf8')
}

function stripComments(css: string): string {
  return css.replace(/\/\*[\s\S]*?\*\//g, '')
}

const TOKENS = 'src/styles/glass-tokens.css'
const PRIMITIVES = 'src/styles/glass-primitives.css'
const SHEET = 'src/components/contextSheet/context-sheet.css'
const tokens = stripComments(read(TOKENS))
const primitives = stripComments(read(PRIMITIVES))
const sheet = stripComments(read(SHEET))
const hostChrome = stripComments(readStyleBundle('src/styles/host-chrome.css'))

type Rule = { selector: string; body: string }

/** Flat rule list; at-rule wrappers (@supports / @media) are looked through. */
function rules(css: string): Rule[] {
  const out: Rule[] = []
  const re = /([^{}]+)\{([^{}]*)\}/g
  for (const m of css.matchAll(re)) {
    // Drop preceding statements such as `@import …;` that share the text run.
    const selector = (m[1].split(';').pop() ?? '').replace(/@(supports|media)[^{]*$/, '').trim()
    out.push({ selector, body: m[2] })
  }
  return out
}

function declared(body: string): string[] {
  return [...body.matchAll(/(--glass-[a-z0-9-]+)\s*:/g)].map((m) => m[1])
}

function tokenValue(name: string, selector = ':root'): string {
  const rule = rules(tokens).find((r) => r.selector === selector && r.body.includes(`${name}:`))
  assert.ok(rule, `${name} missing under ${selector}`)
  const m = rule.body.match(new RegExp(`${name}:\\s*([^;]+);`))
  assert.ok(m, `${name} has no value`)
  return m[1].trim()
}

const REQUIRED_TOKENS = [
  // text
  '--glass-ink',
  '--glass-ink-muted',
  '--glass-ink-faint',
  // accent
  '--glass-accent',
  '--glass-accent-gradient',
  '--glass-accent-ink',
  '--glass-accent-soft',
  '--glass-accent-edge',
  // sheet
  '--glass-sheet-bg',
  '--glass-sheet-edge',
  '--glass-sheet-shadow',
  '--glass-sheet-filter',
  // controls
  '--glass-control-bg',
  '--glass-control-border',
  '--glass-select-bg',
  '--glass-select-shadow',
  // card
  '--glass-card-bg',
  '--glass-card-border',
  '--glass-card-shadow',
  '--glass-decision-bg',
  '--glass-decision-edge',
  // primary
  '--glass-primary-shadow',
  '--glass-primary-height',
  '--glass-primary-min-width',
  // radii
  '--glass-radius-sheet',
  '--glass-radius-card',
  '--glass-radius-seg',
  '--glass-radius-pill',
  // type
  '--glass-font-title',
  '--glass-font-body',
  '--glass-font-small',
  '--glass-font-tip',
  // wallpaper
  '--glass-wallpaper',
  '--glass-wallpaper-blue',
  '--glass-wallpaper-lilac',
  '--glass-wallpaper-apricot',
]

const REQUIRED_CLASSES = [
  'glass-sheet',
  'glass-grab',
  'glass-seg',
  'glass-seg--sm',
  'glass-steps',
  'glass-crumb',
  'glass-chip',
  'glass-card',
  'glass-action',
  'glass-primary',
  'glass-ghost',
  'glass-composer',
  'glass-tip',
]

describe('glass tokens: coverage', () => {
  it('defines every contracted variable on :root', () => {
    const rootNames = new Set(
      rules(tokens)
        .filter((r) => r.selector === ':root')
        .flatMap((r) => declared(r.body)),
    )
    for (const name of REQUIRED_TOKENS) {
      assert.ok(rootNames.has(name), `${name} missing on :root`)
    }
  })

  it('matches the design table values on the default look', () => {
    assert.equal(tokenValue('--glass-ink-rgb'), '24, 34, 47')
    assert.equal(tokenValue('--glass-accent-rgb'), '61, 109, 240')
    assert.equal(tokenValue('--glass-accent-hi'), '#3b6ae0')
    assert.equal(tokenValue('--glass-accent-lo'), '#2853c8')
    assert.equal(tokenValue('--glass-accent-ink'), '#2753d6')
    assert.equal(tokenValue('--glass-radius-sheet'), '28px')
    assert.equal(tokenValue('--glass-radius-card'), '26px')
    assert.equal(tokenValue('--glass-radius-seg'), '12px')
    assert.equal(tokenValue('--glass-radius-pill'), '999px')
    assert.equal(tokenValue('--glass-decision-bg'), 'rgb(var(--glass-tint-rgb))')
    assert.doesNotMatch(tokenValue('--glass-decision-bg'), /backdrop|rgba/)
    assert.equal(tokenValue('--glass-primary-height'), '46px')
    assert.equal(tokenValue('--glass-primary-min-width'), '108px')
    assert.equal(tokenValue('--glass-action-width'), '52px')
    assert.equal(tokenValue('--glass-action-icon'), '20px')
    assert.equal(tokenValue('--glass-font-title'), '19px')
    assert.equal(tokenValue('--glass-font-body'), '15px')
    assert.equal(tokenValue('--glass-font-small'), '12px')
    const okSheet = tokenValue('--glass-sheet-bg', "html[data-backdrop-paint='ok']")
    assert.match(okSheet, /,\s*0\.6\)$/)
    assert.equal(tokenValue('--glass-sheet-filter'), 'blur(30px) saturate(1.5)')
  })

  it('keeps tip text at 13px or larger', () => {
    const px = Number(tokenValue('--glass-font-tip').replace('px', ''))
    assert.ok(px >= 13, `--glass-font-tip is ${px}px`)
  })

  it('writes blur() before saturate() in every filter token', () => {
    for (const m of tokens.matchAll(/--glass-[a-z-]*filter:\s*([^;]+);/g)) {
      assert.match(m[1], /^blur\([^)]+\)(\s+saturate\([^)]+\))?$/, m[0])
    }
  })

  it('ships every atomic class', () => {
    for (const cls of REQUIRED_CLASSES) {
      assert.match(primitives, new RegExp(`\\.${cls}(?![\\w-])`), `.${cls} missing`)
    }
  })

  it('keeps motion tokens within 300ms', () => {
    for (const m of tokens.matchAll(/--glass-motion:\s*(\d+)(ms|s)/g)) {
      const ms = m[2] === 's' ? Number(m[1]) * 1000 : Number(m[1])
      assert.ok(ms <= 300, `--glass-motion is ${ms}ms`)
    }
    for (const m of primitives.matchAll(/transition[^;]*?(\d+(?:\.\d+)?)(ms|s)\b/g)) {
      const ms = m[2] === 's' ? Number(m[1]) * 1000 : Number(m[1])
      assert.ok(ms <= 300, `transition over 300ms: ${m[0]}`)
    }
    assert.match(primitives, /prefers-reduced-motion:\s*reduce[\s\S]*transition:\s*none/)
  })
})

describe('glass tokens: skins', () => {
  const skinBlocks = (scheme: 'light' | 'dark') => {
    const out: string[] = []
    for (const r of rules(hostChrome)) {
      const m = r.selector.match(/^\[data-skin='([a-z-]+)'\]$/)
      if (m && r.body.includes(`color-scheme: ${scheme};`)) out.push(m[1])
    }
    return out
  }

  it('keeps primary labels legible at both gradient stops in every built-in skin', () => {
    function luminance(hex: string) {
      assert.match(hex, /^#[0-9a-f]{6}$/i)
      const [r, g, b] = hex.slice(1).match(/../g)!.map((pair) => {
        const v = parseInt(pair, 16) / 255
        return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
      })
      return 0.2126 * r + 0.7152 * g + 0.0722 * b
    }
    const skins = [...skinBlocks('light'), ...skinBlocks('dark')]
    for (const skin of [...skins, 'hum-dark']) {
      const selector = skin === 'hum' ? ':root' : skin === 'hum-dark'
        ? "html[data-skin='hum'][data-appearance='dark']"
        : `html[data-skin='${skin}']`
      const ink = tokenValue('--glass-on-accent', selector)
      const skinRule = rules(hostChrome).find((r) => r.selector === `[data-skin='${skin}']`)
      const fg = ink === 'var(--color-btn-fg)'
        ? skinRule?.body.match(/--color-btn-fg:\s*(#[\da-f]+);/i)?.[1]
        : ink
      assert.ok(fg, skin)
      const text = luminance(fg)
      for (const stop of ['--glass-accent-hi', '--glass-accent-lo']) {
        const fill = luminance(tokenValue(stop, selector))
        const ratio = (Math.max(text, fill) + 0.05) / (Math.min(text, fill) + 0.05)
        assert.ok(ratio >= 4.5, `${skin} ${stop} contrast ${ratio.toFixed(2)}`)
      }
    }
  })

  it('gives every built-in light skin (except the default) an identity block', () => {
    for (const skin of skinBlocks('light').filter((s) => s !== 'hum')) {
      const rule = rules(tokens).find((r) => r.selector === `html[data-skin='${skin}']`)
      assert.ok(rule, `light skin ${skin} has no glass identity block`)
      for (const name of ['--glass-ink-rgb', '--glass-accent-rgb', '--glass-tint-rgb']) {
        assert.ok(rule.body.includes(`${name}:`), `${skin} lacks ${name}`)
      }
    }
  })

  it('puts every built-in dark skin in both dark selector lists and gives it an identity block', () => {
    const darkSkins = skinBlocks('dark')
    assert.ok(darkSkins.length >= 4, 'expected the built-in dark skins')
    for (const skin of darkSkins) {
      const flat = rules(tokens).find(
        (r) =>
          r.selector.includes(`html[data-skin='${skin}']`) && r.body.includes('--glass-sheet-shadow'),
      )
      const ok = rules(tokens).find(
        (r) =>
          r.selector.includes(`html[data-backdrop-paint='ok'][data-skin='${skin}']`) &&
          r.body.includes('--glass-sheet-bg'),
      )
      assert.ok(flat, `dark skin ${skin} missing from the dark flat block`)
      assert.ok(ok, `dark skin ${skin} missing from the dark ok block`)
      const identity = rules(tokens).find(
        (r) => r.selector === `html[data-skin='${skin}']` && r.body.includes('--glass-accent-rgb'),
      )
      assert.ok(identity, `dark skin ${skin} has no identity block`)
    }
    assert.ok(
      rules(tokens).some(
        (r) =>
          r.selector === "html[data-skin='hum'][data-appearance='dark']" &&
          r.body.includes('--glass-accent-rgb'),
      ),
      'default look in dark appearance needs its own identity block',
    )
  })

  it('dark ok block restates every alpha token the light ok block thins', () => {
    const lightOk = rules(tokens).find((r) => r.selector === "html[data-backdrop-paint='ok']")
    const darkOk = rules(tokens).find((r) =>
      r.selector.includes("html[data-backdrop-paint='ok'][data-skin='cobalt-dark']"),
    )
    assert.ok(lightOk && darkOk)
    const darkNames = new Set(declared(darkOk.body))
    for (const name of declared(lightOk.body)) {
      assert.ok(darkNames.has(name), `${name} would leak light alpha into dark ok`)
    }
  })

  it('skin identity accents equal the skin accent in host-chrome.css', () => {
    const hex = (h: string) =>
      [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)).join(', ')
    let checked = 0
    for (const r of rules(tokens)) {
      const skin = r.selector.match(/^html\[data-skin='([a-z-]+)'\]$/)?.[1]
      const rgb = r.body.match(/--glass-accent-rgb:\s*([^;]+);/)?.[1]
      if (!skin || !rgb) continue
      const host = rules(hostChrome).find((h) => h.selector === `[data-skin='${skin}']`)
      const accent = host?.body.match(/--color-accent:\s*(#[0-9a-fA-F]{6});/)?.[1]
      if (!accent) continue // oklch skins have no hex to compare
      assert.equal(rgb.trim(), hex(accent), `${skin} accent drifted from host-chrome.css`)
      checked += 1
    }
    assert.ok(checked >= 5, `only ${checked} skin accents compared`)
  })
})

describe('glass tokens: compatibility and hygiene', () => {
  const files: Array<[string, string]> = [
    [TOKENS, tokens],
    [PRIMITIVES, primitives],
    [SHEET, sheet],
  ]

  it('does not thin decision tokens when blur is available', () => {
    for (const rule of rules(tokens)) {
      if (!rule.selector.includes("data-backdrop-paint='ok'")) continue
      assert.doesNotMatch(rule.body, /--glass-decision-/, rule.selector)
    }
  })

  it('keeps sheets solid until backdrop blur is available', () => {
    for (const { selector, body } of rules(tokens)) {
      if (selector.includes("data-backdrop-paint='ok'") || !body.includes('--glass-sheet-bg:')) continue
      assert.match(body, /--glass-sheet-bg:\s*var\(--glass-decision-bg\)/, selector)
    }
  })

  it('keeps unblurred overlays opaque even when the browser supports blur', () => {
    for (const [file, selector] of [
      ['shell-nav/toasts-gates.css', '.modal'],
      ['components/components-pages-forms.css', '.action-menu-panel'],
      ['components/components-pages-forms.css', '.action-sheet'],
      ['components/components-chrome-topbar.css', '.custom-select-menu'],
      ['in-use-home.css', '.linked-home-sheet-panel'],
      ['studio/studio-plus-panel.css', '.studio-plus-panel'],
      ['studio/studio-side-rail.part2.css', '.studio-side-rail-menu'],
      ['settings-session-inspector.css', '.harness-audience-menu'],
      ['settings/settings-notice-layout.css', '.notice.notice--overlay'],
      ['preview-device.css', '.preview-float-trial-hint'],
      ['shell-nav/dialogs-alerts.css', '.help-docs-panel'],
      ['studio/studio-agent-companion.css', '.sepzok-companion-page-modal-panel'],
    ]) {
      const css = stripComments(read('src/styles/' + file))
      const rule = rules(css).find((r) => r.selector === selector)
      assert.match(rule?.body ?? '', /background(?:-color)?:\s*var\(--glass-decision-bg\)/, selector)
    }
  })

  it('keeps legal decision surfaces solid and on the decision tokens', () => {
    for (const rel of ['src/styles/legal-prompt.css', 'src/styles/settings-auth.css']) {
      const css = read(rel)
      assert.match(css, /var\(--glass-decision-bg\)/, rel)
      assert.match(css, /var\(--glass-decision-edge\)/, rel)
      assert.doesNotMatch(css, /backdrop-filter/, `${rel} must not frost a decision surface`)
    }
  })

  it('keeps blocking gate modals on decision-surface (solid plate)', () => {
    const shell = readStyleBundle('src/styles/shell-nav.css')
    const decisionRule = shell.match(/\.modal\.decision-surface\s*\{([^}]+)\}/)?.[1] ?? ''
    assert.match(decisionRule, /background-color:\s*var\(--glass-decision-bg\)/)
    assert.match(decisionRule, /border:\s*1px solid var\(--glass-decision-edge\)/)
    assert.doesNotMatch(decisionRule, /backdrop-filter/)
    assert.doesNotMatch(decisionRule, /glass-card-bg/)

    const remember = read('src/styles/remember-ask-card.css')
    const hostCard = remember.match(/\.remember-ask-card--host\s*\{([^}]+)\}/)?.[1] ?? ''
    assert.match(hostCard, /background-color:\s*var\(--glass-decision-bg\)/)
    assert.match(hostCard, /border:\s*1px solid var\(--glass-decision-edge\)/)
    assert.doesNotMatch(hostCard, /backdrop-filter/)

    const sensor = read('src/styles/host-overlay-sheets.css')
    const sensorSheet = sensor.match(/\.sensor-capture-sheet\s*\{([^}]+)\}/)?.[1] ?? ''
    assert.match(sensorSheet, /background:\s*var\(--glass-decision-bg\)/)
    assert.match(sensorSheet, /border:\s*1px solid var\(--glass-decision-edge\)/)
    assert.doesNotMatch(sensor, /sensor-capture-sheet[^{]*\{[^}]*backdrop-filter/)
    assert.doesNotMatch(
      sensor,
      /data-backdrop-paint='ok'\]\s*\.sensor-capture-sheet/,
    )

    const pointsNotice = read('src/styles/points-gate-notice.css')
    for (const sel of ['.points-gate-notice', '.voice-chat-route-fallback-notice']) {
      // Anchor at line start so `.points-gate-notice-host .points-gate-notice` is not matched.
      const body =
        pointsNotice.match(
          new RegExp(`(?:^|\\n)${sel.replace('.', '\\.')}\\s*\\{([^}]+)\\}`),
        )?.[1] ?? ''
      assert.match(body, /background-color:\s*var\(--glass-decision-bg\)/, sel)
      assert.match(body, /border:\s*1px solid var\(--glass-decision-edge\)/, sel)
      assert.doesNotMatch(body, /glass-card-bg|backdrop-filter/, sel)
    }

    const callAlert =
      readStyleBundle('src/styles/shell-nav.css').match(/\.call-alert-card\s*\{([^}]+)\}/)?.[1] ?? ''
    assert.match(callAlert, /background-color:\s*var\(--glass-decision-bg\)/)
    assert.match(callAlert, /border:\s*1px solid var\(--glass-decision-edge\)/)
    assert.doesNotMatch(callAlert, /glass-card-bg|backdrop-filter/)

    const createFoot =
      read('src/styles/studio/studio-create-foot.css').match(
        /\.studio-create-foot-confirm-panel\s*\{([^}]+)\}/,
      )?.[1] ?? ''
    assert.match(createFoot, /background-color:\s*var\(--glass-decision-bg\)/)
    assert.match(createFoot, /border:\s*1px solid var\(--glass-decision-edge\)/)
    assert.doesNotMatch(createFoot, /glass-card-bg|backdrop-filter/)

    const gateHosts = [
      'src/components/HostCapabilitySheet.tsx',
      'src/components/ChannelGuideHost.tsx',
      'src/components/HostDialogHost.tsx',
      'src/components/GatewayConfirmHost.tsx',
      'src/components/HostDataRepairGate.tsx',
      'src/components/CapabilityGrantPrompt.tsx',
      'src/components/AppAccessGrantPrompt.tsx',
      'src/components/CapabilityPackEnablePrompt.tsx',
      'src/components/AppUpdatePromptHost.tsx',
      'src/components/TrialConfirmHost.tsx',
      'src/components/HostedPairOfferHostBridge.tsx',
      'src/components/StudioLiveLimitHost.tsx',
      'src/components/LegalDocViewer.tsx',
      'src/components/DeviceRemoveConfirm.tsx',
      'src/components/RemoteProposalInbox.tsx',
      'src/components/StudioHttpGatewayModal.tsx',
      'src/views/library/HostRootVoiceChatPage.tsx',
      'plugins/points-quota/web/components/QuotaTopUpSheet.tsx',
    ]
    for (const rel of gateHosts) {
      const src = read(rel)
      assert.match(src, /decision-surface/, `${rel} must opt into decision-surface`)
      // Opening tags may span lines and contain `=>`; require className before
      // the first attribute that introduces `>` (arrow handlers).
      for (const m of src.matchAll(/<Modal\b([\s\S]*?)>/g)) {
        const attrs = m[1]
        // Stop at first top-level `>` already handled by non-greedy; reject
        // matches that truncated inside an arrow by requiring decision-surface
        // appears before any `=>`.
        const beforeArrow = attrs.split('=>')[0] ?? attrs
        assert.match(
          beforeArrow,
          /decision-surface/,
          `${rel}: every <Modal must include decision-surface before handlers`,
        )
      }
    }
  })

  it('writes backdrop-filter only under data-backdrop-paint=ok', () => {
    for (const [name, css] of files) {
      for (const r of rules(css)) {
        if (!/backdrop-filter/.test(r.body)) continue
        assert.ok(
          r.selector.includes("[data-backdrop-paint='ok']"),
          `${name}: backdrop-filter outside the ok probe in "${r.selector}"`,
        )
      }
    }
  })

  it('has no opaque white panel fills', () => {
    const opaqueWhite = /#fff(?:fff)?\b|\bwhite\b|rgba?\(\s*255\s*,\s*255\s*,\s*255\s*(?:,\s*1(?:\.0+)?\s*)?\)/i
    for (const [name, css] of files) {
      for (const m of css.matchAll(/(background(?:-color)?|--glass-[a-z0-9-]*-bg)\s*:\s*([^;]+);/g)) {
        assert.ok(!opaqueWhite.test(m[2]), `${name}: opaque white in ${m[0].trim()}`)
      }
    }
  })

  it('has nothing newer than Chromium 97', () => {
    for (const [name, css] of [
      [TOKENS, tokens],
      [PRIMITIVES, primitives],
      [SHEET, sheet],
    ] as Array<[string, string]>) {
      assert.doesNotMatch(css, /:has\(/, `${name} uses :has()`)
      assert.doesNotMatch(css, /@container/, `${name} uses container queries`)
      assert.doesNotMatch(css, /@layer/, `${name} uses @layer`)
      assert.doesNotMatch(css, /\boklch\(|\boklab\(|\blab\(|\blch\(|\bcolor\(/, `${name} uses new colour functions`)
    }
    assert.doesNotMatch(primitives, /color-mix\(/, 'primitives must not use color-mix')
    assert.doesNotMatch(sheet.slice(sheet.indexOf('.context-sheet-panel')), /--glass[^;]*color-mix/)
  })

  it('confines color-mix in the token file to the user-skin @supports block', () => {
    const supportsAt = tokens.indexOf('@supports (color: color-mix')
    assert.ok(supportsAt > 0, 'user-skin @supports block missing')
    const first = tokens.indexOf('color-mix(')
    assert.ok(first > supportsAt, 'color-mix used outside @supports')
  })

  it('keeps pill radii on the token so the pill-radius ratchet does not grow', () => {
    assert.doesNotMatch(primitives, /border-radius:\s*999px/)
    assert.doesNotMatch(sheet, /border-radius:\s*999px/)
  })

  it('imports tokens, then primitives, before the domain styles', () => {
    const index = read('src/index.css')
    const t = index.indexOf("./styles/glass-tokens.css'")
    const p = index.indexOf("./styles/glass-primitives.css'")
    const domain = index.indexOf("./styles/components.css'")
    assert.ok(t > 0 && p > t && domain > p, 'glass imports out of order in index.css')
  })

  it('keeps --glass-primary-bg as a gradient fill (never wiped by background-image:none)', () => {
    // --glass-primary-bg is a linear-gradient. Assigning it then clearing
    // background-image leaves a light card bg under --glass-primary-ink (white).
    // background-color: var(--glass-primary-bg) is also invalid for a gradient.
    const files: string[] = []
    const walk = (dir: string) => {
      for (const name of readdirSync(dir)) {
        const full = join(dir, name)
        if (statSync(full).isDirectory()) walk(full)
        else if (name.endsWith('.css')) files.push(full)
      }
    }
    walk(join(root, 'src/styles'))
    walk(join(root, 'src/components'))

    const broken: string[] = []
    for (const file of files) {
      const css = stripComments(readFileSync(file, 'utf8'))
      for (const rule of rules(css)) {
        const decls = [...rule.body.matchAll(/([a-z-]+)\s*:\s*([^;]+);/gi)].map((m) => ({
          prop: m[1].toLowerCase(),
          value: m[2].trim(),
        }))
        let lastPrimaryAt = -1
        for (let i = 0; i < decls.length; i++) {
          const d = decls[i]
          if (
            (d.prop === 'background' || d.prop === 'background-image') &&
            /var\(\s*--glass-primary-bg\s*\)/.test(d.value)
          ) {
            lastPrimaryAt = i
          }
          if (d.prop === 'background-color' && /var\(\s*--glass-primary-bg\s*\)/.test(d.value)) {
            broken.push(
              `${relative(root, file)} :: ${rule.selector.split('\n').pop()?.trim()} (background-color=gradient)`,
            )
          }
          if (
            lastPrimaryAt >= 0 &&
            i > lastPrimaryAt &&
            d.prop === 'background-image' &&
            /^\s*none\s*$/i.test(d.value)
          ) {
            broken.push(
              `${relative(root, file)} :: ${rule.selector.split('\n').pop()?.trim()} (primary then image:none)`,
            )
          }
        }
      }
    }
    assert.deepEqual(broken, [], broken.join('\n'))

    // Positive: language Continue / Done keeps the gradient fill.
    const intl = stripComments(read('src/styles/intl-first-setup.css'))
    const continueRule = rules(intl).find((r) => r.selector === '.intl-first-setup-continue')
    assert.ok(continueRule)
    assert.match(continueRule.body, /background-image:\s*var\(--glass-primary-bg\)/)
    assert.match(continueRule.body, /color:\s*var\(--glass-primary-ink\)/)
    assert.doesNotMatch(continueRule.body, /background-image:\s*none/)
  })
})

describe('ContextSheet wears the glass tokens', () => {
  const panel = rules(sheet).find((r) => r.selector === '.context-sheet-panel')

  it('panel plate, edge, radius and shadow come from glass tokens', () => {
    assert.ok(panel)
    assert.match(panel.body, /background-color:\s*var\(--glass-sheet-bg\)/)
    assert.match(panel.body, /border-top:\s*1px solid var\(--glass-sheet-edge\)/)
    assert.match(panel.body, /var\(--glass-radius-sheet/)
    assert.match(panel.body, /box-shadow:\s*var\(--glass-sheet-shadow\)/)
  })

  it('keeps height, z-index and safe-area geometry intact', () => {
    assert.ok(panel)
    assert.match(panel.body, /height:\s*var\(--context-sheet-height\)/)
    const backdrop = rules(sheet).find((r) => r.selector === '.context-sheet-backdrop')
    assert.ok(backdrop)
    assert.match(backdrop.body, /z-index:\s*var\(--z-context-sheet\)/)
    assert.match(backdrop.body, /--safe-top/)
    assert.match(backdrop.body, /padding-bottom:\s*var\(--ime-bottom/)
    assert.doesNotMatch(backdrop.body, /--safe-bottom/)
    assert.match(panel.body, /padding-bottom:[^;]*--safe-bottom/)
    const keyboard = rules(sheet).find(
      (r) => r.selector === 'html.keyboard-open .context-sheet-panel',
    )
    assert.ok(keyboard)
    assert.match(keyboard.body, /padding-bottom:\s*0/)
  })

  it('blurs the panel only when the probe says ok', () => {
    const blur = rules(sheet).find((r) => /backdrop-filter/.test(r.body))
    assert.ok(blur)
    assert.equal(blur.selector, "html[data-backdrop-paint='ok'] .context-sheet-panel")
    assert.match(blur.body, /var\(--glass-sheet-filter\)/)
  })
})
