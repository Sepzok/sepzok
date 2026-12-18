import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import { scanCss, scanProject } from './check-fixed-chrome-safe-area.mjs'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')

describe('check-fixed-chrome-safe-area', () => {
  it('allows a fixed top bar that reads --safe-top', () => {
    const css =
      '.bar { position: fixed; top: 0; padding-top: var(--safe-top, env(safe-area-inset-top, 0px)); }'
    assert.deepEqual(scanCss(css, 'a.css'), [])
  })

  it('flags a fixed top bar that does not read a safe inset', () => {
    const hits = scanCss('.bar { position: fixed; top: 0; height: 48px; }', 'a.css')
    assert.equal(hits.length, 1)
    assert.match(hits[0].selector, /\.bar/)
    assert.match(hits[0].message, /--safe-top/)
  })

  it('flags inset 0 and sticky top 0px', () => {
    assert.equal(
      scanCss('.scrim { position: fixed; inset: 0; }', 'a.css').length,
      1,
    )
    assert.equal(
      scanCss('.pin { position: sticky; top: 0px; }', 'a.css').length,
      1,
    )
  })

  it('ignores margin-top and bars that are not stuck to the top', () => {
    assert.deepEqual(
      scanCss('.bar { position: fixed; margin-top: 0; bottom: 0; }', 'a.css'),
      [],
    )
    assert.deepEqual(
      scanCss('.bar { position: absolute; top: 0; }', 'a.css'),
      [],
    )
  })

  it('accepts an exemption on the previous line', () => {
    const css =
      '/* safe-area-exempt: .bar 全屏铺底 */\n.bar { position: fixed; inset: 0; }'
    assert.deepEqual(scanCss(css, 'a.css'), [])
  })

  it('accepts an exemption on the same line', () => {
    const css =
      '.bar { position: fixed; top: 0; } /* safe-area-exempt: .bar 旋转舞台 */'
    assert.deepEqual(scanCss(css, 'a.css'), [])
  })

  it('rejects an exemption that has no reason', () => {
    const css = '/* safe-area-exempt: .bar */\n.bar { position: fixed; top: 0; }'
    const hits = scanCss(css, 'a.css')
    assert.ok(hits.some((hit) => hit.message.includes('原因')))
  })

  it('counts --safe-t and does not treat a preview-only variable as enough', () => {
    const bad =
      '.bar { position: sticky; top: 0; padding-top: var(--pocket-preview-safe-t); }'
    assert.equal(scanCss(bad, 'a.css').length, 1)
    const good =
      '.bar { position: sticky; top: 0; padding-top: var(--safe-t, env(safe-area-inset-top, 0px)); }'
    assert.deepEqual(scanCss(good, 'a.css'), [])
  })

  it('flags a top-stuck rule nested in a media query', () => {
    const css = '@media (min-width: 1px) { .bar { position: fixed; top: 0; } }'
    assert.equal(scanCss(css, 'a.css').length, 1)
  })

  it('keeps host context-sheet peek padding on --safe-top', () => {
    const css = readFileSync(
      join(root, 'src/components/contextSheet/context-sheet.css'),
      'utf8',
    )
    assert.match(css, /--safe-top,\s*env\(safe-area-inset-top/)
    assert.doesNotMatch(
      css,
      /padding-top:\s*calc\([^)]*env\(safe-area-inset-top[^)]*\)\s*\)(?![^;]*--safe-top)/,
    )
  })

  it('keeps the app tree clean', () => {
    const hits = scanProject(root)
    assert.deepEqual(
      hits,
      [],
      hits.map((hit) => `${hit.file}:${hit.line} ${hit.selector}`).join('\n'),
    )
  })
})
