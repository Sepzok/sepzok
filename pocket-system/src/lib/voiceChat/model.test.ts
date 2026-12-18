import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import { ONDEVICE_MODEL_QWEN35_08B_ID } from '../llm/ondevice/ids.ts'
import {
  resolveLiveChatModelLabel,
  shortOfficialModelLabel,
  stripModelParenLabel,
} from './model.ts'

const translate = (key: string) => {
  if (key === 'settings.ai.official.model.flash') return 'Qwen3.5 Flash（更快）'
  if (key === 'settings.ai.official.model.plus') return 'Qwen3.5 Plus（更强）'
  if (key === 'settings.ondevice.model.qwen35_08b') return 'Qwen3.5 0.8B 轻量'
  return key
}

describe('voiceChat model label', () => {
  it('resolves the live label through the host interact route', () => {
    const src = readFileSync(
      join(dirname(fileURLToPath(import.meta.url)), 'model.ts'),
      'utf8',
    )
    assert.match(src, /resolveHostVoiceChatRoute\(\)/)
    assert.doesNotMatch(src, /resolveVoiceChatRoute\(\{/)
  })
  it('strips official faster/stronger parentheticals', () => {
    assert.equal(stripModelParenLabel('Qwen3.5 Flash（更快）'), 'Qwen3.5 Flash')
    assert.equal(stripModelParenLabel('Qwen3.5 Plus (stronger)'), 'Qwen3.5 Plus')
    assert.equal(
      shortOfficialModelLabel('qwen3.5-flash', translate),
      'Qwen3.5 Flash',
    )
    assert.equal(
      shortOfficialModelLabel('qwen3.5-plus', translate),
      'Qwen3.5 Plus',
    )
  })

  it('resolves official, on-device, and empty routes', () => {
    assert.equal(
      resolveLiveChatModelLabel({
        route: 'official',
        officialModelId: 'qwen3.5-flash',
        translate,
      }),
      'Qwen3.5 Flash',
    )
    assert.equal(
      resolveLiveChatModelLabel({
        route: 'official',
        officialModelId: 'deepseek-v4-flash',
        officialByok: true,
        translate,
      }),
      'deepseek-v4-flash',
    )
    assert.equal(
      resolveLiveChatModelLabel({
        route: 'ondevice',
        ondeviceModelId: ONDEVICE_MODEL_QWEN35_08B_ID,
        translate,
      }),
      'Qwen3.5 0.8B 轻量',
    )
    assert.equal(resolveLiveChatModelLabel({ route: 'none', translate }), '')
  })

  it('does not treat ASR ids as the chat label', () => {
    assert.equal(
      resolveLiveChatModelLabel({
        route: 'official',
        officialModelId: 'qwen3.5-plus',
        translate,
      }),
      'Qwen3.5 Plus',
    )
    assert.doesNotMatch(
      resolveLiveChatModelLabel({
        route: 'ondevice',
        ondeviceModelId: ONDEVICE_MODEL_QWEN35_08B_ID,
        translate,
      }),
      /asr|speech|听写/i,
    )
  })
})
