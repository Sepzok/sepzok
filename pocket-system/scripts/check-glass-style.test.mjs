import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import {
  glassStyleReport,
  inlinePaintLiteralCount,
  paintLiteralCount,
  paintsWithoutGlass,
  primaryFillWipedCount,
  ungatedBackdropCount,
  cardGlassOverlayCount,
} from './check-glass-style.mjs'

const root = join(fileURLToPath(import.meta.url), '..', '..')

describe('check-glass-style', () => {
  it('counts blur only when the paint probe is not on the rule', () => {
    const gated = `
      html[data-backdrop-paint='ok'] .card { backdrop-filter: blur(20px); }
      html:not([data-backdrop-paint='ok']) .card { backdrop-filter: none; }
    `
    assert.equal(ungatedBackdropCount(gated), 0)
    const open = `.card { -webkit-backdrop-filter: blur(8px); backdrop-filter: blur(8px); }`
    assert.equal(ungatedBackdropCount(open), 2)
  })

  it('treats a painted sheet without a glass token as off the art direction', () => {
    assert.equal(paintsWithoutGlass('.card { background: #fff; color: #111; }'), true)
    assert.equal(
      paintsWithoutGlass('.card { background: var(--glass-card-bg); color: var(--glass-ink); }'),
      false,
    )
    assert.equal(paintsWithoutGlass('.row { display: flex; gap: 8px; }'), false)
    assert.equal(paintLiteralCount('.a { background: #fff; color: var(--glass-ink); }'), 1)
    assert.equal(inlinePaintLiteralCount('style={{ color: "#b42318", background: "var(--glass-card-bg)" }}'), 1)
  })

  it('ignores blur mentioned only in a comment', () => {
    assert.equal(ungatedBackdropCount('/* backdrop-filter: blur(20px); */ .a { display: block; }'), 0)
  })

  it('flags only fixed overlays on the translucent card face', () => {
    assert.equal(
      cardGlassOverlayCount(`
        .bad { position: fixed; bottom: 0; background-color: var(--glass-card-bg); }
      `),
      1,
    )
    assert.equal(
      cardGlassOverlayCount(`
        .ok-inflow { background: var(--glass-card-bg); color: var(--glass-ink); }
        .ok-solid { position: fixed; background-color: var(--glass-decision-bg); }
        .ok-nested-child { position: absolute; background-color: var(--glass-card-bg); }
      `),
      0,
    )
    assert.equal(
      cardGlassOverlayCount('/* position: fixed; background: var(--glass-card-bg); */ .a {}'),
      0,
    )
  })

  it('flags primary gradient wiped after assignment, not when cleared before shorthand', () => {
    assert.equal(
      primaryFillWipedCount(`
        .bad { background: var(--glass-primary-bg); background-image: none; }
      `),
      1,
    )
    assert.equal(
      primaryFillWipedCount(`
        .bad-color { background-color: var(--glass-primary-bg); background-image: none; }
      `),
      1,
    )
    assert.equal(
      primaryFillWipedCount(`
        .ok { background-image: none; background: var(--glass-primary-bg); }
        .ok-image { background-color: transparent; background-image: var(--glass-primary-bg); }
      `),
      0,
    )
  })

  it('matches the committed baseline', () => {
    const baselines = JSON.parse(readFileSync(join(root, 'scripts/guard-baselines.json'), 'utf8'))
    const { counts } = glassStyleReport(root)
    assert.deepEqual(counts, baselines['check-glass-style'])
  })

  it('documents the glass style contract', () => {
    const doc = readFileSync(join(root, 'docs/design/GLASS_STYLE.md'), 'utf8')
    assert.match(doc, /check:glass-style/)
    assert.match(doc, /--glass-decision-bg/)
    assert.match(doc, /决定面（`--glass-decision-bg`）在探测通过时也不放薄/)
    assert.match(doc, /方案里并存两种用法/)
    assert.match(doc, /通用玻璃/)
    assert.match(doc, /协议类决定面/)
  })

  it('keeps out-of-scheme product surfaces out of the paintedWithoutGlass ratchet', () => {
    const { paintedFiles } = glassStyleReport(root)
    for (const file of paintedFiles) {
      assert.doesNotMatch(file, /^apps\/dsh-/)
      assert.doesNotMatch(file, /^plugins\/(cast-display|module-draw)\//)
      assert.doesNotMatch(file, /^src\/(desktop|dsh|lib\/voxel)\//)
    }
  })
})
