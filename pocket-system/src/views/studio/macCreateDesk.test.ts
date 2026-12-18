import { readStudioCss } from '../../../scripts/lib/read-studio-source.mjs'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const sheet = readFileSync(join(here, 'StudioCreateSheet.tsx'), 'utf8')
const stage = readFileSync(join(here, 'CreateSurfacePager.tsx'), 'utf8')
const css = readStudioCss()

describe('mac create desk stage', () => {
  it('mounts an empty desk stage beside process / making, hidden by default', () => {
    assert.match(sheet, /data-testid="create-desk-stage"/)
    assert.match(sheet, /className="studio-create-desk-stage"/)
    assert.match(stage, /data-testid="create-desk-stage"/)
    assert.match(stage, /className="studio-create-desk-stage"/)
    assert.match(stage, /showMaking \? \(/)
    assert.doesNotMatch(sheet, /studio-create-chat-half/)
    assert.doesNotMatch(css, /studio-create-chat-half/)
    assert.doesNotMatch(sheet, /预览会出现/)
    assert.doesNotMatch(stage, /预览会出现/)

    const deskDefault =
      css.match(/(?:^|\n)\.studio-create-desk-stage \{[\s\S]*?\n\}/)?.[0] ?? ''
    assert.match(deskDefault, /display:\s*none/)

    assert.match(css, /@media \(min-width:\s*900px\)/)
    assert.match(
      css,
      /html\.mac-shell[\s\S]*?\.studio-create-peer-page\.is-process-page \{[\s\S]*?grid-template-columns:\s*minmax\(22rem,\s*34rem\)/,
    )
    assert.match(
      css,
      /html\.mac-shell[\s\S]*?\.studio-create-desk-stage \{[\s\S]*?display:\s*block/,
    )
    assert.match(
      css,
      /html\.mac-shell[\s\S]*?\.studio-create-sheet-foot \{[\s\S]*?grid-template-columns:\s*minmax\(22rem,\s*34rem\)/,
    )
    assert.match(
      css,
      /html\.mac-shell[\s\S]*?\.studio-create-sheet-foot > \* \{[\s\S]*?grid-column:\s*1/,
    )
    // Desk is a sibling column. The transcript well has no edge-fade pseudos.
    assert.doesNotMatch(
      css,
      /\.studio-create-peer-page\.is-process-page \.studio-create-process-floor::after/,
    )
    assert.match(sheet, /studio-create-process-floor[\s\S]*?create-desk-stage/)
  })
})
