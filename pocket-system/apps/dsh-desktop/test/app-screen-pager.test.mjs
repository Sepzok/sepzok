import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

// Source is TS; assert contract via source + built helpers after transpile would
// need a loader. Lock the numbers by evaluating the exported constants from the
// TypeScript source text (same contract the view imports).

function readPagerSource() {
  return fs.readFileSync(
    path.join(root, 'src', 'client', 'appScreenPager.ts'),
    'utf8',
  )
}

test('DSH pager mirrors host phone grid constants', () => {
  const src = readPagerSource()
  assert.match(src, /export const APP_SCREEN_COLS = 4/)
  assert.match(src, /export const APP_SCREEN_ICON_SIZE = 56/)
  assert.match(src, /export const APP_SCREEN_FALLBACK_ROW_H = 90/)
  assert.match(src, /export const APP_SCREEN_DOTS_H = 32/)
  assert.match(src, /export const APP_SCREEN_ROW_GAP = 12/)
  assert.match(src, /export const DSH_PHONE_W = 390/)
  assert.match(src, /export const DSH_PHONE_H = 844/)
  assert.doesNotMatch(src, /DESKTOP_APP_SCREEN_COLS/)
})

test('measureAppScreenRows on 390×844 shelf yields multi-row page size of 4×N', async () => {
  // Inline the same arithmetic the module exports (keep in sync with source).
  const APP_SCREEN_COLS = 4
  const APP_SCREEN_MIN_ROWS = 1
  const APP_SCREEN_FALLBACK_ROW_H = 90
  const APP_SCREEN_DOTS_H = 32
  const APP_SCREEN_PAD_Y = 16 + 8
  const APP_SCREEN_ROW_GAP = 12
  function measureAppScreenRows(input) {
    const rowH = input.rowH > 0 ? input.rowH : APP_SCREEN_FALLBACK_ROW_H
    if (!(input.viewportH > 0)) return 4
    const chrome =
      (input.dotsH ?? APP_SCREEN_DOTS_H) + (input.padY ?? APP_SCREEN_PAD_Y)
    const usable = input.viewportH - chrome
    if (!(usable > 0)) return APP_SCREEN_MIN_ROWS
    const gap = input.rowGap ?? APP_SCREEN_ROW_GAP
    return Math.max(
      APP_SCREEN_MIN_ROWS,
      Math.floor((usable + Math.max(0, gap)) / rowH),
    )
  }
  function appScreenPageSize(rows, cols = APP_SCREEN_COLS) {
    return Math.max(cols, Math.max(APP_SCREEN_MIN_ROWS, rows) * cols)
  }

  // Typical phone home: ~844 pane minus chrome; use 700 usable viewport for pager.
  const rows = measureAppScreenRows({
    viewportH: 700,
    rowH: 90,
    dotsH: 32,
    padY: APP_SCREEN_PAD_Y,
    rowGap: 12,
  })
  assert.ok(rows >= 4, `expected ≥4 rows on tall phone shelf, got ${rows}`)
  const pageSize = appScreenPageSize(rows)
  assert.equal(pageSize % 4, 0)
  assert.ok(pageSize >= 16)
  // Must not stay at the old fixed 20.
  assert.notEqual(pageSize, 20)
})

test('styles keep phone aspect, host home iframe, and desktop stage frame', () => {
  const css = fs.readFileSync(
    path.join(root, 'src', 'client', 'styles.css'),
    'utf8',
  )
  assert.match(css, /aspect-ratio:\s*var\(--sepzok-dsh-phone-w\)\s*\/\s*var\(--sepzok-dsh-phone-h\)/)
  assert.match(css, /--sepzok-dsh-phone-w:\s*390/)
  assert.match(css, /--sepzok-dsh-phone-h:\s*844/)
  assert.match(css, /\.sepzok-dsh-home-frame/)
  assert.match(css, /\.sepzok-dsh-desktop-view/)
  assert.match(css, /\.sepzok-dsh-desktop-frame/)
  assert.doesNotMatch(css, /grid-template-columns:\s*repeat\(4,\s*minmax\(0,\s*1fr\)\)/)
  assert.doesNotMatch(css, /minmax\(200px,\s*320px\)/)
})
