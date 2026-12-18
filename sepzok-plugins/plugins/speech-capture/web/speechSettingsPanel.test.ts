import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const repoRoot = join(here, '../../..')
const settingsView = readFileSync(join(repoRoot, 'src/views/SettingsView.tsx'), 'utf8')

describe('SpeechSettingsPanel layout', () => {
  const src = readFileSync(join(here, 'SpeechSettingsPanel.tsx'), 'utf8')
  const moduleItemPanel = readFileSync(join(here, 'speechModuleItemPanel.tsx'), 'utf8')

  it('does not keep the old input/output drill on the hub', () => {
    assert.doesNotMatch(src, /onNavigate\('speech-input'\)/)
    assert.doesNotMatch(src, /onNavigate\('speech-output'\)/)
    assert.doesNotMatch(settingsView, /onNavigate\('speech-input'\)/)
    assert.doesNotMatch(settingsView, /onNavigate\('speech-output'\)/)
    assert.doesNotMatch(settingsView, /openSettingsPage\('speech'\)/)
  })

  it('keeps voice and test sections for module details', () => {
    assert.match(src, /SpeechSettingsVoiceSection/)
    assert.match(src, /SpeechSettingsTestSection/)
    assert.match(moduleItemPanel, /enabled \? <SpeechSettingsTestSection/)
    assert.match(moduleItemPanel, /SpeechSettingsVoiceSection/)
  })

  it('does not repeat install or select on speech module details', () => {
    const start = src.indexOf('const renderEngineItem')
    const end = src.indexOf('const instructPack')
    assert.ok(start > 0 && end > start)
    const item = src.slice(start, end)
    assert.match(item, /settings\.speech\.emotionEngine/)
    assert.match(item, /PackSourceLinks/)
    assert.doesNotMatch(item, /SettingsActionRow/)
    assert.doesNotMatch(item, /settings\.speech\.use/)
    assert.doesNotMatch(item, /settings\.speech\.downloadMb/)
    assert.doesNotMatch(item, /settings\.speech\.remove/)
    assert.doesNotMatch(item, /settings\.speech\.cancelDownload/)
  })
})