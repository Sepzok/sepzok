import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import { moduleEnableSwitchShown, speechOffChoiceShown } from './enableVisibility.ts'

const here = dirname(fileURLToPath(import.meta.url))
const panel = readFileSync(join(here, '../../../components/CapabilityModulesPanel.tsx'), 'utf8')

describe('moduleEnableSwitchShown', () => {
  it('offers off for both speech slots in the full bundle, never for chat', () => {
    assert.equal(speechOffChoiceShown('asr'), true)
    assert.equal(speechOffChoiceShown('tts'), true)
    assert.equal(speechOffChoiceShown('llm'), false)
  })

  it('shows the switch only when the row allows it and the module is usable', () => {
    const base = { showEnable: true, showInstall: false, installed: false, downloading: false }
    assert.equal(moduleEnableSwitchShown(base), true)
    assert.equal(moduleEnableSwitchShown({ ...base, showEnable: false }), false)
    assert.equal(moduleEnableSwitchShown({ ...base, showInstall: true, installed: false }), false)
    assert.equal(moduleEnableSwitchShown({ ...base, showInstall: true, installed: true }), true)
    assert.equal(
      moduleEnableSwitchShown({ ...base, showInstall: true, installed: true, downloading: true }),
      false,
    )
  })
})

describe('module row status does not repeat the switch', () => {
  it('drops the enabled status text when the switch shows the same state', () => {
    assert.match(panel, /if \(enabled\) return switchShown \? '' : t\('settings\.modules\.status\.enabled'\)/)
    assert.match(panel, /const switchShown = moduleEnableSwitchShown\(\{ showEnable, showInstall, installed, downloading \}\)/)
    assert.match(panel, /status=\{statusFor\(mod, switchShown\)\}/)
  })
})
