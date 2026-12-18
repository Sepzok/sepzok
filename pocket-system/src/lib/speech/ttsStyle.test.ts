import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, it } from 'node:test'
import {
  SPEECH_TTS_CLOUD_ID,
  SPEECH_TTS_ONDEVICE_XIAOYA_ID,
} from './ondevice/ids.ts'
import { saveSpeechOnDevicePrefs } from '../../../plugins/ondevice-engine-sherpa/web/ondevice/prefs.ts'
import {
  TTS_STYLE_MAX_CHARS,
  declareTtsStyle,
  parseTtsStyle,
  pluginSupportsTtsStyle,
  saveTtsStyle,
  selectedTtsStyle,
  styleArgForTtsInvoke,
} from './ttsStyle.ts'

declareTtsStyle(SPEECH_TTS_CLOUD_ID)

const mem = new Map<string, string>()

beforeEach(() => {
  mem.clear()
  ;(globalThis as { localStorage?: Storage }).localStorage = {
    get length() {
      return mem.size
    },
    clear() {
      mem.clear()
    },
    getItem(key: string) {
      return mem.has(key) ? mem.get(key)! : null
    },
    setItem(key: string, value: string) {
      mem.set(key, value)
    },
    removeItem(key: string) {
      mem.delete(key)
    },
    key() {
      return null
    },
  } as Storage
})

afterEach(() => {
  mem.clear()
})

const CLOUD_TTS_ID_ALLOW = new Set([
  'ondevice/ids.ts',
  'ondevice/ids.assembled.ts',
  'ondevice/prefs.ts',
  'hostSpeechPrefs.ts',
])

function speechSources(dir: string, prefix = ''): string[] {
  const found: string[] = []
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const rel = prefix ? `${prefix}/${entry.name}` : entry.name
    if (entry.isDirectory()) found.push(...speechSources(join(dir, entry.name), rel))
    else if (entry.name.endsWith('.ts') && !entry.name.endsWith('.test.ts')) found.push(rel)
  }
  return found
}

describe('ttsStyle', () => {
  it('keeps the cloud speech id out of feature checks', () => {
    const root = new URL('.', import.meta.url)
    const hits = speechSources(root.pathname).filter((rel) => {
      if (CLOUD_TTS_ID_ALLOW.has(rel)) return false
      return readFileSync(new URL(rel, root), 'utf8').includes('SPEECH_TTS_CLOUD_ID')
    })
    assert.deepEqual(hits, [])
  })

  it('reads style support from the speech unit, not a cloud id check', () => {
    const source = readFileSync(new URL('./ttsStyle.ts', import.meta.url), 'utf8')
    assert.equal(source.includes('SPEECH_TTS_CLOUD_ID'), false)
    assert.equal(source.includes("'speech-tts'"), false)
    assert.equal(pluginSupportsTtsStyle(SPEECH_TTS_CLOUD_ID), true)
  })

  it('accepts cloud style and persists it as the default invoke arg', () => {
    saveSpeechOnDevicePrefs({ speechTtsPluginId: SPEECH_TTS_CLOUD_ID })
    assert.equal(pluginSupportsTtsStyle(SPEECH_TTS_CLOUD_ID), true)
    assert.equal(saveTtsStyle('用说书的语气，情绪跟着情节走'), '用说书的语气，情绪跟着情节走')
    assert.equal(selectedTtsStyle(), '用说书的语气，情绪跟着情节走')
    assert.equal(
      styleArgForTtsInvoke(undefined, SPEECH_TTS_CLOUD_ID),
      '用说书的语气，情绪跟着情节走',
    )
    assert.equal(
      styleArgForTtsInvoke('用旁白的语气', SPEECH_TTS_CLOUD_ID),
      '用旁白的语气',
    )
  })

  it('rejects style on on-device fast read-aloud', () => {
    saveSpeechOnDevicePrefs({
      speechTtsPluginId: SPEECH_TTS_ONDEVICE_XIAOYA_ID,
      installedPackIds: [SPEECH_TTS_ONDEVICE_XIAOYA_ID],
    })
    assert.equal(pluginSupportsTtsStyle(SPEECH_TTS_ONDEVICE_XIAOYA_ID), false)
    assert.throws(() => saveTtsStyle('用说书的语气'), /语气说明|style/i)
    assert.throws(
      () => styleArgForTtsInvoke('用说书的语气', SPEECH_TTS_ONDEVICE_XIAOYA_ID),
      /语气说明|style/i,
    )
    assert.equal(styleArgForTtsInvoke(undefined, SPEECH_TTS_ONDEVICE_XIAOYA_ID), undefined)
  })

  it('omits blank style and rejects overflow', () => {
    assert.equal(parseTtsStyle('  '), undefined)
    assert.throws(
      () => parseTtsStyle('x'.repeat(TTS_STYLE_MAX_CHARS + 1)),
      /太长|too long|style_too_long/i,
    )
  })
})
