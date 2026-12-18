import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import { readStudioCss } from '../../../scripts/lib/read-studio-source.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const motionCssPath = join(
  here,
  '../../styles/studio/studio-create-motion.css',
)

describe('create page motion wiring', () => {
  it('StudioCreateSheet tracks motion in state and exposes data-motion', () => {
    const sheet = readFileSync(join(here, 'StudioCreateSheet.tsx'), 'utf8')
    assert.match(sheet, /data-motion=\{sheetMotion\}/)
    assert.match(sheet, /deriveMotion/)
    assert.match(sheet, /useState<\{\s*page: CreatePageId\s*motion: CreatePageMotion\s*\}>\(\(\) => \(\{\s*page,\s*motion: 'none',/)
    assert.match(sheet, /\[motionTrack, setMotionTrack\]/)
    assert.match(sheet, /motionTrack\.page !== page/)
    assert.doesNotMatch(
      sheet,
      /data-motion=['"]none['"]/,
      'must not hard-code motion to none on every render',
    )
    assert.doesNotMatch(
      sheet,
      /const\s+sheetMotion\s*=\s*'none'/,
    )
  })

  it('motion CSS covers tab, step, preview-only opacity, and reduced motion', () => {
    const bundled = readStudioCss()
    const motionCss = readFileSync(motionCssPath, 'utf8')
    assert.match(bundled, /@keyframes studio-create-enter-tab-forward/)
    assert.match(bundled, /@keyframes studio-create-enter-tab-back/)
    assert.match(bundled, /@keyframes studio-create-enter-step/)
    assert.match(motionCss, /data-motion='tab-forward'/)
    assert.match(motionCss, /prefers-reduced-motion: reduce/)
    assert.match(motionCss, /\.is-preview-page:not\(\[hidden\]\)/)
    assert.match(motionCss, /studio-create-enter-fade/)
    assert.doesNotMatch(motionCss, /:has\(/)

    const animBlocks =
      motionCss.match(/@keyframes studio-create-enter-[\w-]+\s*\{[^}]+\}/g) ?? []
    assert.ok(animBlocks.length >= 4)
    for (const block of animBlocks) {
      assert.doesNotMatch(block, /\b(height|width)\s*:/)
    }
    const motionRules = motionCss.match(
      /\.studio-create-sheet-body\[data-motion=[^\]]+\][^{]+\{[^}]+\}/g,
    ) ?? []
    assert.ok(motionRules.length > 0)
    for (const rule of motionRules) {
      if (rule.includes('is-preview-page')) continue
      if (rule.includes('is-create-preview-full')) continue
      assert.doesNotMatch(
        rule,
        /animation:[^;]*(height|width)/,
        'page enter must not animate box size',
      )
    }
  })
})