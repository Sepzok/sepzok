import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  SPEECH_ASR_ONDEVICE_ZH_ID,
  SPEECH_TTS_ONDEVICE_FAST_ID,
  SPEECH_TTS_ONDEVICE_XIAOYA_ID,
} from './ids.ts'
import { getSpeechPack } from '../../../../plugins/ondevice-engine-sherpa/web/ondevice/packs.ts'
import {
  resolveBrowserSpeechLayout,
  resolveParaformerLayout,
  resolveXiaoyaLayout,
} from '../../../../plugins/ondevice-engine-sherpa/web/ondevice/packLayout.ts'

function roleNames(id: string, role: string): string[] {
  const names = getSpeechPack(id)?.nativeFiles.find((file) => file.role === role)?.names
  if (!names?.length) throw new Error(`${id} has no ${role} files`)
  return names
}

describe('browser speech pack layout', () => {
  it('resolves Paraformer from int8 or fp32 model names', () => {
    const int8 = resolveParaformerLayout({
      'sherpa-onnx-paraformer-zh-small-2024-03-09/model.int8.onnx': new Uint8Array([1]),
      'sherpa-onnx-paraformer-zh-small-2024-03-09/tokens.txt': new Uint8Array([2]),
    }, roleNames(SPEECH_ASR_ONDEVICE_ZH_ID, 'model'), roleNames(SPEECH_ASR_ONDEVICE_ZH_ID, 'tokens'))
    assert.equal(int8.model.endsWith('model.int8.onnx'), true)
    const fp32 = resolveParaformerLayout({
      'model.onnx': new Uint8Array([1]),
      'tokens.txt': new Uint8Array([2]),
    }, roleNames(SPEECH_ASR_ONDEVICE_ZH_ID, 'model'), roleNames(SPEECH_ASR_ONDEVICE_ZH_ID, 'tokens'))
    assert.equal(fp32.model, 'model.onnx')
  })

  it('requires 小雅 lexicon and three fsts', () => {
    const files = {
      'vits-piper-zh_CN-xiao_ya-medium/zh_CN-xiao_ya-medium.onnx': new Uint8Array([1]),
      'vits-piper-zh_CN-xiao_ya-medium/tokens.txt': new Uint8Array([2]),
      'vits-piper-zh_CN-xiao_ya-medium/lexicon.txt': new Uint8Array([3]),
      'vits-piper-zh_CN-xiao_ya-medium/phone.fst': new Uint8Array([4]),
      'vits-piper-zh_CN-xiao_ya-medium/date.fst': new Uint8Array([5]),
      'vits-piper-zh_CN-xiao_ya-medium/number.fst': new Uint8Array([6]),
    }
    const layout = resolveXiaoyaLayout(files)
    assert.equal(layout.lexicon.endsWith('lexicon.txt'), true)
    assert.equal(layout.phone.endsWith('phone.fst'), true)
    assert.throws(() => {
      const missing = { ...files }
      delete missing['vits-piper-zh_CN-xiao_ya-medium/lexicon.txt']
      resolveXiaoyaLayout(missing)
    }, /朗读/)
  })

  it('rejects SenseVoice and retired Huayan on the browser path', () => {
    const files = { 'tokens.txt': new Uint8Array([1]) }
    assert.throws(
      () => resolveBrowserSpeechLayout('speech-asr-ondevice-multilang', files),
      /unsupported_on_browser/,
    )
    assert.throws(
      () => resolveBrowserSpeechLayout(SPEECH_TTS_ONDEVICE_FAST_ID, files),
      /unsupported_on_browser/,
    )
    assert.equal(resolveBrowserSpeechLayout(SPEECH_ASR_ONDEVICE_ZH_ID, {
      'model.int8.onnx': new Uint8Array([1]),
      'tokens.txt': new Uint8Array([2]),
    }).kind, 'asr')
    assert.equal(
      resolveBrowserSpeechLayout(SPEECH_TTS_ONDEVICE_XIAOYA_ID, {
        'zh_CN-xiao_ya-medium.onnx': new Uint8Array([1]),
        'tokens.txt': new Uint8Array([2]),
        'lexicon.txt': new Uint8Array([3]),
        'phone.fst': new Uint8Array([4]),
        'date.fst': new Uint8Array([5]),
        'number.fst': new Uint8Array([6]),
      }).kind,
      'tts',
    )
  })
})
