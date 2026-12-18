#!/usr/bin/env node
// Clear-glass art direction (docs/design/GLASS_STYLE.md).
// Counts only go down (primaryFillWiped stays at 0):
//   ungatedBackdrop — backdrop-filter applied outside data-backdrop-paint="ok"
//   paintedWithoutGlass — a host stylesheet sets background, radius, or color
//     and never reads a --glass-* token
//   paintLiterals — those same properties set to a literal instead of var()
//   inlinePaintLiterals — hex colors inside JSX style={{ }}
//   primaryFillWiped — --glass-primary-bg cleared by a later background-image:none
//     (or stuffed into background-color); white ink on a light card
//   cardGlassOverlay — a position:fixed overlay paints the translucent card face;
//     floating text surfaces read the solid --glass-decision-* plate instead
// Pill radii and opaque white panels stay on check-ui-chrome, same direction.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { runRatchet } from './lib/ratchet.mjs'
import { trackedSourceFiles } from './lib/tracked-source.mjs'

const ROOT = join(fileURLToPath(import.meta.url), '..', '..')

const HOST_CSS = /^(src|apps|plugins)\//
const TOKEN_FILE = 'src/styles/glass-tokens.css'
// Out of the host chrome art direction (docs/design/GLASS_STYLE.md): light-app
// bodies, presets, DSH / desktop / SaaS clients, draw & cast plugins, voxel.
const SKIP = [
  /^src\/light-app\//,
  /^src\/lib\/presets\//,
  /^src\/lib\/voxel\//,
  /^src\/desktop\//,
  /^src\/dsh\//,
  /^apps\/dsh-/,
  /^plugins\/cast-display\//,
  /^plugins\/module-draw\//,
]

function stripComments(css) {
  return css.replace(/\/\*[\s\S]*?\*\//g, '')
}

/** backdrop-filter declarations whose enclosing prelude never names the paint probe. */
export function ungatedBackdropCount(css) {
  const src = stripComments(css)
  let i = 0
  const stack = []
  let count = 0
  while (i < src.length) {
    const open = src.indexOf('{', i)
    const close = src.indexOf('}', i)
    if (open < 0 && close < 0) break
    if (close < 0 || (open >= 0 && open < close)) {
      stack.push(src.slice(i, open))
      i = open + 1
      continue
    }
    const body = src.slice(i, close)
    const gated = stack.some((prelude) => prelude.includes('data-backdrop-paint'))
    const re = /(?:-webkit-)?backdrop-filter\s*:\s*([^;]+);/g
    for (const match of body.matchAll(re)) {
      if (!gated && !/^\s*none\s*$/.test(match[1])) count += 1
    }
    stack.pop()
    i = close + 1
  }
  return count
}

const PAINT =
  /(?:^|[{;])\s*(?:background(?:-color|-image)?|border-radius|color)\s*:/

/** True when the sheet paints and does not read a glass token. */
export function paintsWithoutGlass(css) {
  const body = stripComments(css)
  return PAINT.test(body) && !/var\(\s*--glass-/.test(body)
}

/** Hex colors written in a JSX style object. */
export function inlinePaintLiteralCount(source) {
  let count = 0
  const re = /style=\{\{([\s\S]*?)\}\}/g
  for (const match of source.matchAll(re)) {
    count += match[1].match(/#[0-9a-fA-F]{3,8}\b/g)?.length ?? 0
  }
  return count
}

/** Paint declarations whose value is a literal instead of a variable. */
export function paintLiteralCount(css) {
  const body = stripComments(css)
  let count = 0
  const re = /(?:^|[{;])\s*(?:background(?:-color|-image)?|border-radius|color)\s*:\s*([^;]+);/g
  for (const match of body.matchAll(re)) {
    if (!match[1].includes('var(')) count += 1
  }
  return count
}

/**
 * --glass-primary-bg is a linear-gradient. Rules that assign it and then set
 * background-image: none (or put the gradient in background-color) leave a light
 * card fill under white --glass-primary-ink. Count stays at 0.
 * Order-aware: `background-image: none` then `background: var(--glass-primary-bg)` is fine.
 */
export function primaryFillWipedCount(css) {
  const body = stripComments(css)
  let count = 0
  const ruleRe = /\{([^{}]*)\}/g
  for (const match of body.matchAll(ruleRe)) {
    const decls = [...match[1].matchAll(/([a-z-]+)\s*:\s*([^;]+);/gi)].map((m) => ({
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
        count += 1
      }
      if (
        lastPrimaryAt >= 0 &&
        i > lastPrimaryAt &&
        d.prop === 'background-image' &&
        /^\s*none\s*$/i.test(d.value)
      ) {
        count += 1
      }
    }
  }
  return count
}

/**
 * Floating (position:fixed) blocks that paint the translucent --glass-card-bg.
 * Content streams and scrolls beneath fixed overlays; the card face is only
 * legible in-flow. Overlay surfaces use the decision plate or the sheet.
 */
export function cardGlassOverlayCount(css) {
  const src = stripComments(css)
  let i = 0
  const stack = []
  let count = 0
  while (i < src.length) {
    const open = src.indexOf('{', i)
    const close = src.indexOf('}', i)
    if (open < 0 && close < 0) break
    if (close < 0 || (open >= 0 && open < close)) {
      stack.push(src.slice(i, open))
      i = open + 1
      continue
    }
    const body = src.slice(i, close)
    if (
      /position:\s*fixed/.test(body) &&
      /background(?:-color)?:\s*var\(\s*--glass-card-bg\s*\)/.test(body)
    ) {
      count += 1
    }
    stack.pop()
    i = close + 1
  }
  return count
}

function inHostUi(file) {
  return HOST_CSS.test(file) && !SKIP.some((re) => re.test(file))
}

export function hostStylesheets(root = ROOT) {
  return trackedSourceFiles(root, ['.css']).filter((file) => inHostUi(file) && file !== TOKEN_FILE)
}

export function hostViewFiles(root = ROOT) {
  return trackedSourceFiles(root, ['.tsx']).filter((file) => inHostUi(file) && !/\.test\./.test(file))
}

export function glassStyleReport(root = ROOT) {
  const ungatedFiles = []
  const paintedFiles = []
  const primaryFillWipedFiles = []
  const cardGlassOverlayFiles = []
  let ungatedBackdrop = 0
  let paintLiterals = 0
  let inlinePaintLiterals = 0
  let primaryFillWiped = 0
  let cardGlassOverlay = 0
  for (const file of hostStylesheets(root)) {
    const css = readFileSync(join(root, file), 'utf8')
    const n = ungatedBackdropCount(css)
    if (n) ungatedFiles.push(`${n} ${file}`)
    ungatedBackdrop += n
    paintLiterals += paintLiteralCount(css)
    if (paintsWithoutGlass(css)) paintedFiles.push(file)
    const wiped = primaryFillWipedCount(css)
    if (wiped) {
      primaryFillWiped += wiped
      primaryFillWipedFiles.push(`${wiped} ${file}`)
    }
    const overlay = cardGlassOverlayCount(css)
    if (overlay) {
      cardGlassOverlay += overlay
      cardGlassOverlayFiles.push(`${overlay} ${file}`)
    }
  }
  for (const file of hostViewFiles(root)) {
    inlinePaintLiterals += inlinePaintLiteralCount(readFileSync(join(root, file), 'utf8'))
  }
  return {
    counts: {
      inlinePaintLiterals,
      cardGlassOverlay,
      paintLiterals,
      primaryFillWiped,
      ungatedBackdrop,
      paintedWithoutGlass: paintedFiles.length,
    },
    ungatedFiles,
    paintedFiles,
    primaryFillWipedFiles,
    cardGlassOverlayFiles,
  }
}

export const report = glassStyleReport()

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (process.argv.includes('--list')) {
    console.log('ungated backdrop-filter:')
    for (const row of report.ungatedFiles) console.log(`  ${row}`)
    console.log('painted without --glass-*:')
    for (const row of report.paintedFiles) console.log(`  ${row}`)
    console.log('primary fill wiped (--glass-primary-bg then background-image:none):')
    for (const row of report.primaryFillWipedFiles) console.log(`  ${row}`)
    console.log('fixed overlay on translucent card face (--glass-card-bg):')
    for (const row of report.cardGlassOverlayFiles) console.log(`  ${row}`)
  }
  const code = runRatchet('check-glass-style', report.counts)
  if (code !== 0) {
    console.error('See docs/design/GLASS_STYLE.md. List the current files with --list.')
  }
  process.exit(code)
}
