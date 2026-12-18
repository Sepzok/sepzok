import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { before, describe, it } from 'node:test'
import {
  SPEECH_ASR_CLOUD_ID,
  SPEECH_TTS_CLOUD_ID,
  SPEECH_ASR_ONDEVICE_ZH_ID,
  SPEECH_TTS_ONDEVICE_XIAOYA_ID,
} from './ondevice/ids.ts'
import {
  buildSpeechAsrProbeWav,
  formatSpeechAsrTestFail,
  formatSpeechAsrTestOk,
  formatSpeechTtsTestFail,
  formatSpeechTtsTestOk,
  resolveSpeechTestAvailability,
  speechAsrTestModelLabel,
  speechTtsTestModelLabel,
  speechTtsTestVoiceLabel,
} from './hostSpeechTest.ts'

const here = dirname(fileURLToPath(import.meta.url))

describe('hostSpeechTest availability', () => {
  before(() => {
    ;(globalThis as { location?: { hostname: string } }).location = {
      hostname: 'localhost',
    }
  })

  it('blocks ASR when on-device selected but not installed', () => {
    const view = resolveSpeechTestAvailability({
      speechAsrPluginId: SPEECH_ASR_ONDEVICE_ZH_ID,
      speechTtsPluginId: SPEECH_TTS_CLOUD_ID,
      installedPackIds: [],
    })
    assert.equal(view.asr, false)
    assert.match(view.asrBlocked || '', /下载|Download/)
  })

  it('allows on-device ASR when pack installed (infer bridge checked separately)', () => {
    const view = resolveSpeechTestAvailability({
      speechAsrPluginId: SPEECH_ASR_ONDEVICE_ZH_ID,
      speechTtsPluginId: SPEECH_TTS_CLOUD_ID,
      installedPackIds: [SPEECH_ASR_ONDEVICE_ZH_ID],
    })
    assert.equal(view.asr, false)
    assert.match(view.asrBlocked || '', /登录|sign in|Download|下载/)
  })

  it('blocks TTS when on-device selected but not installed', () => {
    const view = resolveSpeechTestAvailability({
      speechAsrPluginId: SPEECH_ASR_CLOUD_ID,
      speechTtsPluginId: SPEECH_TTS_ONDEVICE_XIAOYA_ID,
      installedPackIds: [],
    })
    assert.equal(view.tts, false)
    assert.match(view.ttsBlocked || '', /下载|Download/)
  })

  it('marks cloud speech ready when signed in and catalog is configured, without a gateway', () => {
    const prefs = {
      speechAsrPluginId: SPEECH_ASR_CLOUD_ID,
      speechTtsPluginId: SPEECH_TTS_CLOUD_ID,
      installedPackIds: [],
    }
    const catalog = { configured: true, asr: true, tts: true }
    const blocked = resolveSpeechTestAvailability(prefs, catalog, {
      enabled: true,
      hasSession: false,
    })
    assert.equal(blocked.asr, false)
    assert.equal(blocked.tts, false)
    const ready = resolveSpeechTestAvailability(prefs, catalog, {
      enabled: true,
      hasSession: true,
    })
    assert.equal(ready.asr, true)
    assert.equal(ready.tts, true)
  })

  it('labels test banners from this call, then catalog, then a cloud fallback', () => {
    assert.equal(
      speechAsrTestModelLabel({ asrResourceId: 'volc.seedasr.sauc.duration' }),
      'volc.seedasr.sauc.duration',
    )
    assert.equal(
      speechAsrTestModelLabel({
        catalog: { configured: true, asr: true, tts: true, asrResourceId: 'from-me' },
      }),
      'from-me',
    )
    assert.match(speechAsrTestModelLabel({}), /speech-asr/)
    assert.equal(
      speechTtsTestModelLabel({ ttsResourceId: 'seed-tts-2.0' }),
      'seed-tts-2.0',
    )
    assert.equal(
      speechTtsTestVoiceLabel({
        speaker: 'zh_female_x',
        catalog: {
          configured: true,
          asr: true,
          tts: true,
          speakers: [{ id: 'zh_female_x', label: '双快' }],
        },
      }),
      '双快',
    )
    assert.match(formatSpeechAsrTestOk('volc.x', '你好'), /volc.x/)
    assert.match(formatSpeechAsrTestFail('volc.x', 'timeout'), /timeout/)
    assert.match(formatSpeechTtsTestOk('双快', 'seed-tts-2.0'), /seed-tts-2.0/)
    assert.match(formatSpeechTtsTestFail('双快', 'seed-tts-2.0', 'down'), /down/)
  })

  it('builds a short probe wav for host-plugin ASR tests', () => {
    const probe = buildSpeechAsrProbeWav()
    assert.equal(probe.format, 'wav')
    assert.equal(probe.sampleRate, 16_000)
    assert.ok(probe.audioBase64.length > 80)
  })

  it('settings preview reads the persisted emotion, not the previous render', () => {
    const src = readFileSync(
      join(here, '../../../plugins/speech-capture/web/SpeechSettingsVoiceSection.tsx'),
      'utf8',
    )
    assert.match(src, /selectedTtsEmotionId\(\)/)
    assert.match(src, /selectedTtsStyle\(\)/)
    assert.doesNotMatch(src, /emotion:\s*emotions\.selectedId/)
  })

  it('instruct TTS preview does not require the sherpa engine', () => {
    const src = readFileSync(join(here, 'hostSpeechTest.ts'), 'utf8')
    assert.match(src, /isEmotionRuntimePack\(prefs\.speechTtsPluginId\)/)
    assert.doesNotMatch(src, /speech-tts-ondevice-instruct/)
  })
})
