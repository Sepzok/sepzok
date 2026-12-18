import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
const here = dirname(fileURLToPath(import.meta.url))

describe('createContextSheetSegments', () => {
  it('wires create peers in the sheet, not companion modals', () => {
    const sheet = readFileSync(
      join(here, '../../views/studio/StudioCreateSheet.tsx'),
      'utf8',
    )
    const activate = readFileSync(
      join(here, '../../light-app/activate.tsx'),
      'utf8',
    )
    const bubble = readFileSync(
      join(here, '../../views/studio/StudioBubblePageLinks.tsx'),
      'utf8',
    )
    assert.doesNotMatch(sheet, /ContextSheetSegment/)
    assert.match(sheet, /getCompanionPageBody\(LIGHT_APP_PAGE\.idea\)/)
    assert.match(sheet, /getCompanionPageBody\(LIGHT_APP_PAGE\.plan\)/)
    assert.match(sheet, /studio-create-peer-page/)
    assert.doesNotMatch(sheet, /modalOpen/)
    assert.doesNotMatch(bubble, /agentCompanionApi\.enter/)
    assert.match(bubble, /floors\.onRequestPage/)
    assert.match(activate, /isCreateContextSheetPeerStage/)
    assert.match(activate, /companionPageApi\.close\(\)/)
    assert.match(activate, /opensStage: STAGE\.idea/)
    assert.match(activate, /floors\.onRequestPage/)
  })

  it('keeps the preview scene visible under the create sheet scrim', () => {
    const previewCss = readFileSync(
      join(here, '../../styles/studio/studio-preview-stage.css'),
      'utf8',
    )
    const createCss = readFileSync(
      join(here, '../../styles/studio/studio-context-sheet-create.css'),
      'utf8',
    )
    assert.doesNotMatch(
      previewCss,
      /\.studio\.is-create-sheet:not\(\.is-create-preview-framed\):not\(\.is-create-preview-full\)\s+\.studio-body\s*\{[^}]*opacity:\s*0/s,
    )
    assert.match(createCss, /\.studio\.is-create-sheet[\s\S]*::before/)
    assert.match(createCss, /--color-scrim/)
  })

  it('create sheet seam is a standard system sheet (scheme A)', () => {
    const sheet = readFileSync(
      join(here, '../../views/studio/StudioCreateSheet.tsx'),
      'utf8',
    )
    const createCss = readFileSync(
      join(here, '../../styles/studio/studio-context-sheet-create.css'),
      'utf8',
    )
    assert.match(sheet, /studio-create-sheet-grabber/)
    assert.match(sheet, /data-testid="create-sheet-grabber"/)
    assert.match(sheet, /aria-hidden="true"/)
    // The sheet reads the shared glass sheet tokens, nothing local.
    assert.match(
      createCss,
      /\.studio-create-sheet\.base-chat-create \{[^}]*border-radius:\s*var\(--glass-radius-sheet\) var\(--glass-radius-sheet\) 0 0/,
    )
    assert.match(createCss, /\.studio-create-sheet-grabber/)
    assert.match(
      createCss,
      /\.studio-create-sheet\.base-chat-create \{[^}]*box-shadow:\s*var\(--glass-sheet-shadow\)/,
    )
    // Uniform peek scrim — not a soft top-to-bottom blend (scheme B).
    assert.match(
      createCss,
      /::before[\s\S]*?background:\s*color-mix\(in srgb, var\(--color-scrim/,
    )
    assert.doesNotMatch(
      createCss,
      /::before[\s\S]*?background:\s*linear-gradient/,
    )
    // Do not widen the content column as part of the seam refresh.
    assert.doesNotMatch(createCss, /36rem|42rem/)
  })
})
