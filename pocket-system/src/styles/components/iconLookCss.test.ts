import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const backdrop = readFileSync(
  join(here, 'components-shell-backdrop.css'),
  'utf8',
)

describe('launcher icon look css tokens', () => {
  it('app-icon-badge corners use --icon-radius, not literal 22%', () => {
    const badgeChunk = backdrop.slice(
      backdrop.indexOf('.app-icon-badge'),
      backdrop.indexOf('.runner-menu'),
    )
    assert.doesNotMatch(badgeChunk, /border-radius:\s*22%/)
    assert.match(badgeChunk, /var\(--icon-radius/)
  })

  it('glass and plated glyphs scale via --icon-glyph-scale', () => {
    assert.match(
      backdrop,
      /\.app-icon-badge\.is-glass \.app-icon-badge-glyph,\s*\n\.app-icon-badge\.is-plated \.app-icon-badge-glyph\s*\{[^}]*width:\s*var\(--icon-glyph-scale/s,
    )
  })

  it('--depth-icon shadow strength uses --icon-shadow-k', () => {
    assert.match(backdrop, /--depth-icon:[\s\S]*--icon-shadow-k/)
    const dark = backdrop.match(
      /html\[data-host-wallpaper-tone='dark'\]\s*\{([^}]*--depth-icon:[^}]*)\}/s,
    )?.[1]
    assert.ok(dark)
    assert.match(dark, /--icon-shadow-k/)
    assert.doesNotMatch(backdrop, /--depth-icon:\s*inset 0 0 0 1px/)
  })
})