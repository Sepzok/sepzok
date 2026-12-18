import { readComponentsCss } from '../../scripts/lib/read-styles-source.mjs'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { describe, it } from 'node:test'
import { DEFAULT_HOST_TOKENS } from './hostTokens.ts'
import { readStyleBundle } from '../styles/styleBundle.ts'

const MIXED_MUTED =
  'color-mix(in srgb, var(--color-text) 68%, var(--color-bg-elevated))'
const MIX_RE =
  /^color-mix\(\s*in\s+srgb,\s*var\(--color-text\)\s+(\d+(?:\.\d+)?)%,\s*var\(--color-bg-elevated\)\s*\)$/i
const MIN_CONTRAST = 4.5

type Rgb = [number, number, number]

function srgbToLin(c: number): number {
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
}

function relativeLuminance([r, g, b]: Rgb): number {
  return (
    0.2126 * srgbToLin(r) + 0.7152 * srgbToLin(g) + 0.0722 * srgbToLin(b)
  )
}

function contrastRatio(a: Rgb, b: Rgb): number {
  const l1 = relativeLuminance(a)
  const l2 = relativeLuminance(b)
  const [hi, lo] = l1 > l2 ? [l1, l2] : [l2, l1]
  return (hi + 0.05) / (lo + 0.05)
}

function parseHex(value: string): Rgb {
  const hex = value.slice(1)
  const full =
    hex.length === 3
      ? hex
          .split('')
          .map((ch) => ch + ch)
          .join('')
      : hex
  if (!/^[0-9a-f]{6}$/i.test(full)) {
    throw new Error(`unsupported hex: ${value}`)
  }
  return [
    Number.parseInt(full.slice(0, 2), 16) / 255,
    Number.parseInt(full.slice(2, 4), 16) / 255,
    Number.parseInt(full.slice(4, 6), 16) / 255,
  ]
}

function linToSrgb(c: number): number {
  const clamped = Math.min(1, Math.max(0, c))
  return clamped <= 0.0031308
    ? 12.92 * clamped
    : 1.055 * clamped ** (1 / 2.4) - 0.055
}

/** CSS Color 4 OKLab → sRGB (display-referred 0–1). */
function oklchToSrgb(L: number, C: number, Hdeg: number): Rgb {
  const hr = (Hdeg * Math.PI) / 180
  const a = C * Math.cos(hr)
  const b = C * Math.sin(hr)
  const l_ = L + 0.3963377774 * a + 0.2158037573 * b
  const m_ = L - 0.1055613458 * a - 0.0638541728 * b
  const s_ = L - 0.0894841775 * a - 1.291485548 * b
  const l = l_ ** 3
  const m = m_ ** 3
  const s = s_ ** 3
  const r = 4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s
  const g = -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s
  const bLin = -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s
  return [linToSrgb(r), linToSrgb(g), linToSrgb(bLin)]
}

function parseSolidColor(value: string): Rgb {
  const v = value.trim()
  if (v.startsWith('#')) return parseHex(v)
  const oklch = v.match(
    /^oklch\(\s*([\d.]+)%\s+([\d.]+)\s+([\d.]+)(?:\s*\/\s*[\d.]+%?)?\s*\)$/i,
  )
  if (oklch) {
    return oklchToSrgb(
      Number(oklch[1]) / 100,
      Number(oklch[2]),
      Number(oklch[3]),
    )
  }
  throw new Error(`unsupported color: ${value}`)
}

function mixSrgb(a: Rgb, b: Rgb, aPercent: number): Rgb {
  const t = aPercent / 100
  return [
    a[0] * t + b[0] * (1 - t),
    a[1] * t + b[1] * (1 - t),
    a[2] * t + b[2] * (1 - t),
  ]
}

function cssBlock(css: string, selector: string): string {
  const match = css.match(
    new RegExp(`${selector}\\s*\\{([\\s\\S]*?)\\n\\}`),
  )
  assert.ok(match, `missing ${selector}`)
  return match[1]
}

function token(block: string, name: string): string {
  const match = block.match(new RegExp(`${name}:\\s*([^;]+);`))
  assert.ok(match, `missing ${name}`)
  return match[1].trim()
}

function rgbToken(block: string, name: string): Rgb {
  const channels = token(block, name).split(',').map(Number)
  assert.equal(channels.length, 3, name)
  assert.ok(channels.every((n) => Number.isInteger(n) && n >= 0 && n <= 255), name)
  return [channels[0] / 255, channels[1] / 255, channels[2] / 255]
}

function resolveMuted(tokens: {
  text: string
  elevated: string
  muted: string
}): Rgb {
  const mix = tokens.muted.match(MIX_RE)
  if (mix) {
    return mixSrgb(
      parseSolidColor(tokens.text),
      parseSolidColor(tokens.elevated),
      Number(mix[1]),
    )
  }
  return parseSolidColor(tokens.muted)
}

function assertMutedReadable(
  label: string,
  tokens: { bg: string; elevated: string; panel: string; text: string; muted: string },
): void {
  const muted = resolveMuted(tokens)
  const surfaces: Array<[string, string]> = [
    ['--color-bg', tokens.bg],
    ['--color-bg-elevated', tokens.elevated],
    ['--color-bg-panel', tokens.panel],
  ]
  for (const [name, value] of surfaces) {
    const ratio = contrastRatio(muted, parseSolidColor(value))
    assert.ok(
      ratio + 1e-6 >= MIN_CONTRAST,
      `${label}: muted vs ${name} is ${ratio.toFixed(2)} (need ≥ ${MIN_CONTRAST})`,
    )
  }
}

const SELECTORS = [
  ':root',
  "[data-appearance='dark']",
  "[data-skin='hum']",
  "[data-skin='cobalt']",
  "[data-skin='cobalt-dark']",
  "[data-skin='editorial']",
  "[data-skin='bloom']",
  "[data-skin='terminal']",
  "[data-skin='plain']",
  "[data-skin='plain-dark']",
  "[data-skin='terminal-dark']",
] as const

const MUST_USE_MIX = new Set([
  ':root',
  "[data-appearance='dark']",
  "[data-skin='hum']",
  "[data-skin='plain']",
  "[data-skin='plain-dark']",
])

describe('host chrome muted text contrast', () => {
  it('known WCAG pairs stay honest', () => {
    assert.equal(
      contrastRatio(parseHex('#000000'), parseHex('#ffffff')).toFixed(2),
      '21.00',
    )
    const grayOnWhite = contrastRatio(parseHex('#888888'), parseHex('#ffffff'))
    assert.ok(grayOnWhite < 4, `legacy #888 on white should fail AA (${grayOnWhite})`)
  })

  it('keeps muted adaptive on default / appearance / WeChat-like skins', async () => {
    const css = readStyleBundle(new URL('../styles/host-chrome.css', import.meta.url))
    assert.doesNotMatch(css, /#888888/)
    assert.doesNotMatch(css, /#8e8e93/)

    for (const selector of SELECTORS) {
      const block = cssBlock(css, selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
      const tokens = {
        bg: token(block, '--color-bg'),
        elevated: token(block, '--color-bg-elevated'),
        panel: token(block, '--color-bg-panel'),
        text: token(block, '--color-text'),
        muted: token(block, '--color-text-muted'),
      }
      if (MUST_USE_MIX.has(selector)) {
        assert.equal(tokens.muted, MIXED_MUTED, `${selector} must use 68% color-mix`)
      }
      assertMutedReadable(selector, tokens)
    }
  })

  it('keeps glass field hints readable on the sheet tint and each host surface', () => {
    const glass = readStyleBundle(new URL('../styles/glass-tokens.css', import.meta.url))
    const host = readStyleBundle(new URL('../styles/host-chrome.css', import.meta.url))
    assert.equal(token(cssBlock(glass, ':root'), '--glass-ink-muted'), 'rgb(var(--glass-ink-muted-rgb))')
    // The final bloom block defines its own palette after the shared dark styles.
    const palettes = new Map(
      [...glass.matchAll(/^(:root|html\[.+\]) \{([^}]*)\}/gm)].map((m) => [m[1], m[2]]),
    )
    for (const selector of SELECTORS) {
      const palette = selector === ':root' || selector === "[data-skin='hum']"
        ? ':root'
        : selector === "[data-appearance='dark']"
          ? "html[data-skin='hum'][data-appearance='dark']"
          : 'html' + selector
      const block = palettes.get(palette)
      assert.ok(block, palette)
      const muted = rgbToken(block, '--glass-ink-muted-rgb')
      const hostBlock = cssBlock(host, selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
      const surfaces: Array<[string, Rgb]> = [['--glass-tint-rgb', rgbToken(block, '--glass-tint-rgb')]]
      for (const name of ['--color-bg', '--color-bg-elevated', '--color-bg-panel']) {
        surfaces.push([name, parseSolidColor(token(hostBlock, name))])
      }
      for (const [name, bg] of surfaces) {
        const ratio = contrastRatio(muted, bg)
        assert.ok(ratio >= MIN_CONTRAST, `${selector}: glass hint vs ${name} is ${ratio.toFixed(2)}`)
      }
    }
  })

  it('keeps default user-skin tokens readable on their own surfaces', () => {
    assertMutedReadable('DEFAULT_HOST_TOKENS', {
      bg: DEFAULT_HOST_TOKENS['--color-bg'],
      elevated: DEFAULT_HOST_TOKENS['--color-bg-elevated'],
      panel: DEFAULT_HOST_TOKENS['--color-bg-panel'],
      text: DEFAULT_HOST_TOKENS['--color-text'],
      muted: DEFAULT_HOST_TOKENS['--color-text-muted'],
    })
  })

  it('does not fake contrast by painting hints as primary text', async () => {
    const components = readComponentsCss()
    const hint = cssBlock(components, '\\.field-hint')
    assert.match(hint, /color:\s*var\(--glass-ink-muted\)/)
    assert.doesNotMatch(hint, /color:\s*var\(--(?:color-text|glass-ink)\)\s*;/)

    const nav = readStyleBundle(new URL('../styles/shell-nav.css', import.meta.url))
    const body = cssBlock(nav, '\\.modal-body')
    assert.match(body, /color:\s*var\(--glass-ink\)/)
    assert.match(nav, /\.modal \.modal-body > p\s*\{[^}]*color:\s*var\(--glass-ink\)/s)
    assert.match(
      nav,
      /\.modal \.modal-body > p\.field-hint,[^{]*\{[^}]*color:\s*var\(--glass-ink-muted\)/,
    )

    const html = await readFile(new URL('../../index.html', import.meta.url), 'utf8')
    assert.doesNotMatch(html, /--color-text-muted/)
  })
})
