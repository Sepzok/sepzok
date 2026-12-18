import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'

function read(name: string): string {
  return readFileSync(new URL(`./${name}`, import.meta.url), 'utf8')
}

function readPlugin(rel: string): string {
  return readFileSync(
    new URL(`../../plugins/speech-capture/web/${rel}`, import.meta.url),
    'utf8',
  )
}

const speech = readPlugin('SpeechSettingsPanel.tsx')
const voice = readPlugin('SpeechSettingsVoiceSection.tsx')
const testSection = readPlugin('SpeechSettingsTestSection.tsx')
const keyboard = read('KeyboardSettingsSection.tsx')
const quick = read('SpeechQuickTestButton.tsx')
const runtime = read('OnDeviceRuntimeRow.tsx')

const pages = [speech, voice, testSection, keyboard, quick]

function groupOpenTags(source: string): string[] {
  return source.match(/<SettingsGroup\b[^>]*>/g) || []
}

function fieldHintClasses(source: string): string[] {
  return [...source.matchAll(/className="([^"]*\bfield-hint\b[^"]*)"/g)].map(
    (match) => match[1],
  )
}

describe('speech and keyboard settings layout', () => {
  it('does not put SettingsHint on its own row or on a group title', () => {
    for (const source of pages) {
      assert.doesNotMatch(source, /<SettingsHint/)
      assert.doesNotMatch(source, /settings-intro-with-hint/)
      for (const tag of groupOpenTags(source)) {
        assert.doesNotMatch(tag, /\shint=/)
      }
    }
    assert.doesNotMatch(voice, /<Field[^>]*\shint=/)
  })

  it('shows voice emotion and style in the voice group, not behind a fold', () => {
    assert.doesNotMatch(voice, /SettingsDisclosure/)
    assert.match(voice, /speech-emotion-chips/)
    assert.match(voice, /settings\.speech\.style'/)
  })

  it('uses settings-page-intro only for speech errors', () => {
    assert.doesNotMatch(voice, /settings-page-intro/)
    assert.doesNotMatch(testSection, /settings-page-intro/)
    assert.doesNotMatch(keyboard, /settings-page-intro/)
    assert.doesNotMatch(quick, /settings-page-intro/)
    const intros = speech.match(/<div className="settings-page-intro">[\s\S]*?<\/div>/g) || []
    assert.ok(intros.length > 0)
    for (const intro of intros) {
      assert.match(intro, /settings-error/)
      assert.doesNotMatch(intro, /field-hint/)
      assert.doesNotMatch(intro, /settings\.speech\.cloudAsr[^T]|settings\.speech\.cloudTts[^T]/)
    }
    assert.doesNotMatch(speech, /settings-page-intro[\s\S]{0,240}settings\.speech\.cloudAsr'/)
    assert.doesNotMatch(speech, /settings-page-intro[\s\S]{0,240}settings\.speech\.cloudTts'/)
  })

  it('does not use field-hint; errors use settings-error', () => {
    for (const source of [speech, voice, testSection, keyboard, quick]) {
      assert.deepEqual(fieldHintClasses(source), [])
      if (source !== quick) assert.match(source, /className="settings-error"/)
    }
    assert.deepEqual(fieldHintClasses(runtime), [])
    assert.match(runtime, /settings-section-preview">\{props\.detail\}/)
    assert.match(runtime, /settings-speech-error">\{props\.stuckHint\}/)
  })

  it('keeps consequence copy on a footer or a row, and drops repeated blurbs', () => {
    assert.match(keyboard, /footer=\{t\('settings\.keyboard\.hint'\)\}/)
    assert.match(keyboard, /footer=\{t\('settings\.keyboard\.pad\.hint'\)\}/)
    assert.match(keyboard, /hint=\{t\('settings\.keyboard\.secretPadHint'\)\}/)
    assert.doesNotMatch(keyboard, /settings\.keyboard\.apps\.hint/)
    assert.doesNotMatch(keyboard, /settings\.keyboard\.keySoundHint/)
    assert.doesNotMatch(keyboard, /settings\.keyboard\.keyHapticsHint/)
    assert.match(speech, /footer=\{t\('settings\.speech\.micLevelHint'\)\}/)
    assert.match(speech, /settings\.speech\.enginePending/)
    assert.doesNotMatch(speech, /settings\.speech\.runtimeHint/)
    assert.match(voice, /placeholder=\{t\('settings\.speech\.styleHint'\)\}/)
    assert.doesNotMatch(testSection, /settings\.speech\.testAsrEmptyHint/)
    assert.doesNotMatch(quick, /\btitle=/)
    assert.match(quick, /settings-section-preview/)
  })

  it('puts remove actions in a trailing danger group', () => {
    const pad = keyboard.indexOf("settings.keyboard.pad.title")
    const remove = keyboard.lastIndexOf("settings.keyboard.apps.remove")
    assert.ok(pad > 0 && remove > pad)
    assert.match(
      keyboard,
      /settings\.keyboard\.apps\.remove'\)\}[\s\S]{0,80}danger/,
    )
    assert.match(speech, /settings\.speech\.remove'\)\}[\s\S]{0,40}danger/)
  })
})
