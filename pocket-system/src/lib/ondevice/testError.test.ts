import { readSettingsCss } from '../../../scripts/lib/read-settings-css.mjs'
import { readComponentsCss } from '../../../scripts/lib/read-styles-source.mjs'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import {
  formatOnDeviceTestError,
  onDeviceTestErrorFromUnknown,
  parseOnDeviceBridgeError,
} from './testError.ts'

const here = dirname(fileURLToPath(import.meta.url))
const root = join(here, '../../..')

describe('on-device test error', () => {
  it('joins short headline with diagnostic detail', () => {
    const shown = formatOnDeviceTestError(
      '模型没加载成功，请再试。',
      'stage=context id=minicpm5-2b bytes=100/1561318368 nCtx=512 threads=4 ram=400/1536MB',
    )
    assert.match(shown, /模型没加载成功，请再试/)
    assert.match(shown, /minicpm5-2b/)
    assert.match(shown, /stage=context/)
    assert.match(shown, /nCtx=512/)
    assert.match(shown, /ram=400\/1536MB/)
  })

  it('does not replace a native error with the download fallback', () => {
    const evError = '模型没加载成功，请再试。'
    const evDetail = 'stage=file_size id=minicpm5-2b bytes=12/1561318368'
    const shown = formatOnDeviceTestError(evError, evDetail, '准备失败，请重试。')
    assert.doesNotMatch(shown, /^准备失败，请重试。$/)
    assert.match(shown, /file_size/)
  })

  it('reads detail off on-device error objects for test pages', () => {
    const err = Object.assign(new Error('出图模型没加载成功，请再试。'), {
      detail: 'stage=new_sd_ctx id=sd15 file=model.gguf bytes=1/2 ram=400/1536MB',
    })
    const shown = onDeviceTestErrorFromUnknown(err, '模型加载失败，文件仍保留。')
    assert.match(shown, /出图模型没加载成功/)
    assert.match(shown, /new_sd_ctx/)
    assert.doesNotMatch(shown, /^出图模型加载失败，请再试一次。$/)
  })

  it('keeps native error and detail instead of the download fallback', () => {
    const parsed = parseOnDeviceBridgeError(
      {
        error: '模型没加载成功，请再试。',
        code: 'ondevice_llm',
        detail: 'stage=context id=minicpm5-2b nCtx=512 ram=400/1536MB',
      },
      '准备失败，请重试。',
      'ondevice_llm',
    )
    assert.equal(parsed.message, '模型没加载成功，请再试。')
    assert.equal(parsed.code, 'ondevice_llm')
    assert.match(parsed.detail || '', /minicpm5-2b/)
    assert.notEqual(parsed.message, '准备失败，请重试。')
  })

  it('maps a callee verdict code to a sentence', () => {
    const parsed = parseOnDeviceBridgeError(
      { error: 'share_disabled', code: 'share_disabled' },
      '听写失败',
      'speech',
    )
    assert.equal(parsed.message, '对方没有开放这项能力')
    assert.equal(parsed.code, 'share_disabled')
    assert.doesNotMatch(parsed.message, /share_disabled/)
  })

  it('wraps long diagnostics on settings test error classes', () => {
    const settings = readSettingsCss()
    const components = readComponentsCss()
    for (const block of [
      settings.match(/\.settings-speech-error\s*\{[^}]*\}/)?.[0] || '',
      settings.match(/\.settings-error\s*\{[^}]*\}/)?.[0] || '',
      components.match(/\.field-error\s*\{[^}]*\}/)?.[0] || '',
    ]) {
      assert.match(block, /white-space:\s*pre-wrap/)
      assert.match(block, /overflow-wrap:\s*anywhere/)
    }
  })

  it('settings test pages join native detail into the shown error', () => {
    const files = [
      'src/components/OnDeviceLlmPanel.tsx',
      'src/components/OnDeviceVisionTestSection.tsx',
      'src/components/OnDeviceImagePanel.tsx',
      'src/components/OnDeviceOcrPanel.tsx',
      'src/components/OnDeviceDetectPanel.tsx',
      'plugins/speech-capture/web/SpeechSettingsPanel.tsx',
      'plugins/speech-capture/web/SpeechSettingsTestSection.tsx',
      'plugins/speech-capture/web/SpeechSettingsVoiceSection.tsx',
    ]
    for (const rel of files) {
      const src = readFileSync(join(root, rel), 'utf8')
      assert.match(src, /onDeviceTestErrorFromUnknown/, rel)
    }
  })
})
