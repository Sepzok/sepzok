import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import { readStyleBundle } from '../styles/styleBundle.ts'

const here = dirname(fileURLToPath(import.meta.url))
const root = join(here, '..', '..')
const readSrc = (rel: string) => readFileSync(join(root, rel), 'utf8')

const shellNavCss = readStyleBundle('src/styles/shell-nav.css')
const portHost = readSrc('src/components/PortHostNoticeHost.tsx')
const invokeHost = readSrc('src/components/LightAppInvokeNoticeHost.tsx')

describe('port-host-notice-host safe area', () => {
  it('success and failure hosts share the fixed host class', () => {
    assert.match(portHost, /className="port-host-notice-host"/)
    assert.match(invokeHost, /className="port-host-notice-host"/)
  })

  it('top calc includes host --safe-top (not only vv-offset)', () => {
    const block =
      shellNavCss.match(/\.port-host-notice-host\s*\{[^}]*\}/s)?.[0] ?? ''
    assert.match(block, /position:\s*fixed/)
    assert.match(block, /--safe-top,\s*env\(safe-area-inset-top/)
    assert.match(block, /--vv-offset-top/)
    assert.doesNotMatch(
      block,
      /top:\s*calc\(\s*var\(--vv-offset-top(?:,\s*0px)?\)\s*\+\s*12px\s*\)/,
    )
  })
})

describe('other top chrome safe area', () => {
  it('VoiceHoldCue clamps with host --safe-top', () => {
    const cue = readSrc('src/components/VoiceHoldCue.tsx')
    assert.match(cue, /readSafeTopPx/)
    assert.match(cue, /getPropertyValue\('--safe-top'\)/)
    assert.match(cue, /insetTop/)
  })

  it('create context sheet peek uses --safe-top', () => {
    const css = readSrc('src/styles/studio/studio-context-sheet-create.css')
    assert.match(css, /--safe-top,\s*env\(safe-area-inset-top/)
    assert.equal(
      (css.match(/env\(safe-area-inset-top/g) || []).length,
      (css.match(/--safe-top,\s*env\(safe-area-inset-top/g) || []).length,
    )
  })

  it('today-workbench confirm backdrop pads --safe-t', () => {
    const css = readSrc('src/lib/presets/today-workbench/styles.css')
    const block = css.match(/\.confirm-backdrop\s*\{[^}]*\}/s)?.[0] ?? ''
    assert.match(block, /--safe-t,\s*env\(safe-area-inset-top/)
  })
})
