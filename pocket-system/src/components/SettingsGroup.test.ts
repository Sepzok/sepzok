import { readSettingsCss } from '../../scripts/lib/read-settings-css.mjs'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'

const group = readFileSync(new URL('./SettingsGroup.tsx', import.meta.url), 'utf8')
const css = readSettingsCss()

describe('SettingsGroup footer (T2)', () => {
  it('exposes optional footer after the card inside the section', () => {
    assert.match(group, /footer\?: ReactNode/)
    assert.match(group, /<section className="settings-group" aria-label=\{ariaLabel\}>/)
    assert.match(
      group,
      /settings-group-card[\s\S]*settings-group-footer/,
      'footer must render after settings-group-card',
    )
    assert.match(group, /typeof footer === 'string'[\s\S]*<p className="settings-group-footer">/)
    assert.match(group, /<div className="settings-group-footer">\{footer\}<\/div>/)
    assert.doesNotMatch(group, /settings-group-card[\s\S]*footer[\s\S]*settings-group-card/)
  })

  it('keeps hint on SettingsHint in the group head (T3)', () => {
    assert.match(group, /<SettingsHint label=\{title \|\| ''\}>\{hint\}<\/SettingsHint>/)
    assert.doesNotMatch(group, /settings-group-hint/)
  })

  it('styles group footer like muted row copy with title-aligned inset', () => {
    assert.match(css, /\.settings-group-footer\s*\{[^}]*color:\s*var\(--color-text-muted\)/)
    assert.match(css, /\.settings-group-footer\s*\{[^}]*font-size:\s*var\(--glass-font-small\)/)
    assert.match(css, /\.settings-group-footer\s*\{[^}]*line-height:\s*1\.4/)
    assert.match(css, /\.settings-group-footer\s*\{[^}]*padding:\s*0 var\(--space-4\)/)
    // Titles and footers keep their own 16px inset so they share a left edge with the text inside the card.
    assert.doesNotMatch(
      css,
      /\.settings-(?:subpage-body|groups)[^{]*\.settings-group-(?:footer|title)[^{]*\{[^}]*padding-inline:\s*0/,
    )
  })

  it('aligns toggle row hints (T1) with footer typography', () => {
    assert.match(css, /\.settings-toggle-hint\s*\{[^}]*font-size:\s*var\(--glass-font-small\)/)
    assert.match(css, /\.settings-toggle-hint\s*\{[^}]*color:\s*var\(--glass-ink-muted\)/)
    assert.match(css, /\.settings-toggle-hint\s*\{[^}]*line-height:\s*1\.4/)
  })
})

describe('SettingsGroup selected rows (glass)', () => {
  it('marks the selected choice or action row with a soft accent wash, not a ring', () => {
    assert.match(
      css,
      /\.settings-group-card \.settings-choice-row\.is-selected\s*\{[^}]*background:\s*var\(--glass-accent-soft\)/,
    )
    assert.match(
      css,
      /\.settings-action-row\.is-selected\s*\{[^}]*background:\s*var\(--glass-accent-soft\)/,
    )
    assert.doesNotMatch(css, /\.is-selected\s*\{[^}]*box-shadow:\s*inset 0 0 0 1\.5px/)
  })

  it('leaves corner rounding to the card clip instead of per-row radii', () => {
    assert.doesNotMatch(
      css,
      /\.settings-group-card\s*>\s*\.settings-(?:choice|action)-row\.is-selected:(?:first|last)-child/,
    )
    assert.doesNotMatch(
      css,
      /\.settings-group-card\s+\.settings-choice-row\.is-selected\s*\{[^}]*border-(?:start|end|top|bottom)/,
    )
  })
})
