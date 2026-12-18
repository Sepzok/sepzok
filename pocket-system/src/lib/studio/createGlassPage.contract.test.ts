import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const read = (rel: string) => readFileSync(join(here, '../..', rel), 'utf8')

// Files written wholly in glass: no unsupported syntax at all.
const GLASS_CREATE_CSS = [
  'styles/studio/studio-idea-bench.css',
  'styles/studio/studio-create-motion.css',
]
// The sheet file still holds older history rules; only the layout bans apply.
const BLUR_GUARDED_CSS = [...GLASS_CREATE_CSS, 'styles/studio/studio-context-sheet-create.css']

describe('create page glass contract', () => {
  it('keeps run as a head action, never one of the step keys', () => {
    const activate = read('light-app/activate.tsx')
    assert.match(activate, /LIGHT_APP_HEAD_ACTION_IDS\s*=\s*\['light-app-open-run'\]/)
    assert.match(activate, /tier:\s*'head-action'/)
    const chrome = read('components/AgentCompanionChrome.tsx')
    assert.match(chrome, /placement === 'head'/)
    assert.match(chrome, /glass-steps__num/)
    assert.match(chrome, /glass-seg/)
    const sheet = read('views/studio/StudioCreateSheet.tsx')
    assert.match(sheet, /placement="head"/)
    assert.match(sheet, /create-sheet-collapse/)
  })

  it('draws no grey bar under the step keys and animates within 300ms', () => {
    const motion = read('styles/studio/studio-create-motion.css')
    assert.doesNotMatch(motion, /studio-create-step-bar|step-track/)
    for (const m of motion.matchAll(/transition[^;]*?(\d+)ms/g)) {
      assert.ok(Number(m[1]) <= 300, `transition over 300ms: ${m[0]}`)
    }
    assert.match(motion, /prefers-reduced-motion:\s*reduce/)
  })

  it('lays the idea card as its own row and never over the categories', () => {
    const css = read('styles/studio/studio-idea-bench.css')
    assert.match(css, /\.studio-idea-spot \{[^}]*flex:\s*0 0 auto/)
    assert.doesNotMatch(
      css,
      /\.studio-idea-spot[^{,]*\{[^}]*position:\s*(absolute|fixed|sticky)/,
    )
    assert.match(css, /\.studio-idea-tiles \{[^}]*overflow-y:\s*auto/)
  })

  it('pops the more menu above the card on an opaque backing with outside-click close', () => {
    const css = read('styles/studio/studio-idea-bench.css')
    assert.match(
      css,
      /\.studio-idea-more-menu \{[\s\S]*?background-color:\s*rgb\(var\(--glass-tint-rgb\)\)/,
    )
    const tsx = read('components/CreateIdeaWorkbench.tsx')
    assert.match(tsx, /document\.addEventListener\('pointerdown', onPointerDown, true\)/)
    assert.match(tsx, /event\.key !== 'Escape'/)
  })

  it('collapses the card while the keyboard is open instead of squeezing it', () => {
    const tsx = read('components/CreateIdeaWorkbench.tsx')
    assert.match(tsx, /useHostKeyboardOpen\(\)/)
    assert.match(tsx, /const compact = [^\n]*keyboardOpen/)
  })

  it('keeps a real composer on the idea page', () => {
    const surfaces = read('lib/studio/createSurfaces.ts')
    assert.match(surfaces, /input\.page === 'process' \|\| input\.page === 'idea'\) return true/)
  })

  it('stays inside Chromium 97 and the pill token', () => {
    for (const rel of GLASS_CREATE_CSS) {
      const css = read(rel).replace(/\/\*[\s\S]*?\*\//g, '')
      assert.doesNotMatch(css, /:has\(/, `${rel}: :has()`)
      assert.doesNotMatch(css, /@container|@layer|color-mix\(/, `${rel}: unsupported at-rule`)
      assert.doesNotMatch(css, /999px|9999px/, `${rel}: use --glass-radius-pill`)
      assert.doesNotMatch(css, /view-transition/, `${rel}: view transition`)
    }
  })

  it('keeps :has() and layers out of the sheet file', () => {
    const css = read('styles/studio/studio-context-sheet-create.css').replace(/\/\*[\s\S]*?\*\//g, '')
    assert.doesNotMatch(css, /:has\(|@container|@layer/)
  })

  it('only blurs where the backdrop probe passed', () => {
    for (const rel of BLUR_GUARDED_CSS) {
      const css = read(rel).replace(/\/\*[\s\S]*?\*\//g, '')
      for (const m of css.matchAll(/([^{}]*)\{([^{}]*backdrop-filter[^{}]*)\}/g)) {
        assert.match(
          m[1],
          /data-backdrop-paint='ok'/,
          `${rel}: unguarded backdrop-filter in ${m[1].trim()}`,
        )
      }
    }
  })
})
