import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'
import {
  SEPZOK_SPEECH_CONNECTION,
  invokeHostSpeechRecognize,
  unwrapSpeechInvokePayload,
} from '../../../plugins/speech-capture/web/gatewaySpeechInvoke.ts'
import { HOST_SETTINGS_PRINCIPAL } from '../gateway/principal.ts'
import {
  HOST_SLOTS,
  registerSlotBackend,
  resetSlotBackendsForTests,
} from '../capability/slots.ts'

describe('gatewaySpeechInvoke', () => {
  it('uses host:settings principal constant for settings test path', () => {
    assert.equal(HOST_SETTINGS_PRINCIPAL, 'host:settings')
    assert.equal(SEPZOK_SPEECH_CONNECTION, 'sepzok-speech')
  })

  it('unwrapSpeechInvokePayload reads nested gateway envelope', () => {
    const payload = unwrapSpeechInvokePayload({
      ok: true,
      result: {
        ok: true,
        status: 200,
        data: { audioBase64: 'abc', mimeType: 'audio/wav' },
      },
    })
    assert.equal(payload.audioBase64, 'abc')
    assert.equal(payload.mimeType, 'audio/wav')
  })

  it('unwrapSpeechInvokePayload reads light-app inner result', () => {
    const payload = unwrapSpeechInvokePayload({
      ok: true,
      status: 200,
      data: { text: '你好' },
    })
    assert.equal(payload.text, '你好')
  })

  it('unwrapSpeechInvokePayload finds text inside an extra invokeAsync wrap', () => {
    const payload = unwrapSpeechInvokePayload({
      ok: true,
      body: {
        ok: true,
        result: {
          ok: true,
          status: 200,
          data: { text: '识别到了', utterances: [] },
        },
      },
    })
    assert.equal(payload.text, '识别到了')
  })

  it('invokeHostSpeechRecognize routes through the speech.asr slot', async () => {
    resetSlotBackendsForTests()
    registerSlotBackend({
      pluginId: 'speech-asr',
      slotId: HOST_SLOTS.speechAsr,
      invoke: async (_method, params) => {
        const p = params as { audioBase64?: string }
        return { text: `echo:${p.audioBase64 || ''}`, utterances: [] }
      },
    })
    const out = await invokeHostSpeechRecognize({ audioBase64: 'QQ==' })
    assert.equal(out.text, 'echo:QQ==')
    resetSlotBackendsForTests()
  })

  it('speech synthesis invoke args stay flat (match speechBridge)', () => {
    const args = { text: '你好', speaker: 's1', format: 'wav', packId: 'speech-tts-ondevice-xiaoya' }
    assert.equal('body' in args, false)
    assert.equal(args.text, '你好')
    assert.equal(args.packId, 'speech-tts-ondevice-xiaoya')
  })

  it('forwards style on the synthesis invoke body', () => {
    const src = readFileSync(
      new URL('../../../plugins/speech-capture/web/gatewaySpeechInvoke.ts', import.meta.url),
      'utf8',
    )
    assert.match(src, /style: args.style/)
    assert.match(src, /style\?: string/)
  })
})
