import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  capabilityPlainLabel,
  capabilityRequestKey,
  capabilityRequestLabel,
  isLightAppCapabilityRequest,
  isLightAppGrantSet,
} from './capabilityLabels.ts'

const t = (key: string) => key

describe('studio capability labels', () => {
  it('keys a request by connection and caps', () => {
    assert.equal(
      capabilityRequestKey({
        connectionId: 'sepzok-llm',
        capabilities: ['chat_completions'],
      }),
      'sepzok-llm||chat_completions',
    )
  })

  it('uses i18n for official hosts instead of description', () => {
    assert.equal(
      capabilityRequestLabel(
        {
          connectionId: 'sepzok-llm',
          capabilities: ['chat_completions'],
          description: '宿主 OpenAI 兼容 chat',
        },
        t,
      ),
      'prompts.capabilityGrant.request.llm',
    )
    assert.equal(
      capabilityRequestLabel(
        {
          connectionId: 'sepzok-reply',
          capabilities: ['chat_completions'],
          description: '本机短答 chat',
        },
        t,
      ),
      'prompts.capabilityGrant.request.slm',
    )
    assert.equal(
      capabilityRequestLabel(
        { connectionId: 'sepzok-speech', capabilities: ['speech_recognize'] },
        t,
      ),
      'prompts.capabilityGrant.request.speech',
    )
  })

  it('still prefers description for non-official hosts', () => {
    assert.equal(
      capabilityRequestLabel(
        {
          connectionId: 'erp-shop',
          provider: 'erp',
          capabilities: ['read'],
          description: '门店单据',
        },
        t,
      ),
      '门店单据',
    )
  })

  it('ignores vendor speech descriptions on the grant label', () => {
    assert.equal(
      capabilityRequestLabel(
        {
          connectionId: 'sepzok-speech',
          capabilities: ['speech_synthesis'],
          description: '豆包语音合成',
        },
        t,
      ),
      'prompts.capabilityGrant.request.speech',
    )
    assert.equal(
      capabilityRequestLabel(
        {
          connectionId: 'pocket-speech',
          capabilities: ['speech_recognize'],
          description: '豆包按句识别',
        },
        t,
      ),
      'prompts.capabilityGrant.request.speech',
    )
    assert.doesNotMatch(
      capabilityRequestLabel(
        {
          connectionId: 'sepzok-speech',
          capabilities: ['speech_synthesis'],
          description: 'Doubao speech synthesis',
        },
        t,
      ),
      /豆包|Doubao/i,
    )
  })

  it('picks local vs online speech copy from injected route modes', () => {
    assert.equal(
      capabilityPlainLabel('speech_synthesis', t, { tts: 'ondevice' }),
      'prompts.capabilityGrant.cap.speech_synthesis',
    )
    assert.equal(
      capabilityPlainLabel('speech_synthesis', t, { tts: 'ondevice_missing' }),
      'prompts.capabilityGrant.cap.speech_synthesis',
    )
    assert.equal(
      capabilityPlainLabel('speech_synthesis', t, { tts: 'cloud' }),
      'prompts.capabilityGrant.cap.speech_synthesis_online',
    )
    assert.equal(
      capabilityPlainLabel('speech_recognize', t, { asr: 'ondevice' }),
      'prompts.capabilityGrant.cap.speech_recognize',
    )
    assert.equal(
      capabilityPlainLabel('speech_recognize', t, { asr: 'cloud' }),
      'prompts.capabilityGrant.cap.speech_recognize_online',
    )
    assert.equal(
      capabilityPlainLabel('speech_synthesis', t),
      'prompts.capabilityGrant.cap.speech_synthesis',
    )
  })

  it('maps known capability ids', () => {
    assert.equal(
      capabilityPlainLabel('speech_synthesis', t),
      'prompts.capabilityGrant.cap.speech_synthesis',
    )
    assert.equal(capabilityPlainLabel('custom.route', t), 'custom.route')
  })

  it('treats pkg and light connections as light-app grants', () => {
    assert.equal(
      isLightAppCapabilityRequest({ connectionId: 'pkg:demo-action-provide' }),
      true,
    )
    assert.equal(
      isLightAppCapabilityRequest({ connectionId: 'light:app_x' }),
      true,
    )
    assert.equal(
      isLightAppCapabilityRequest({ connectionId: 'sepzok-llm' }),
      false,
    )
    assert.equal(
      isLightAppGrantSet([{ connectionId: 'pkg:notes' }]),
      true,
    )
    assert.equal(
      isLightAppGrantSet([
        { connectionId: 'pkg:notes' },
        { connectionId: 'sepzok-llm' },
      ]),
      false,
    )
  })
})
