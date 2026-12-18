import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  formatSpeechInvokeError,
  isOnDeviceNeedsManualStart,
  isSpeechEngineBusyError,
} from './surfaceErrors.ts'

describe('formatSpeechInvokeError', () => {
  it('maps missing text to user copy', () => {
    assert.match(formatSpeechInvokeError(new Error('缺少 text'), 'tts'), /朗读参数/)
  })

  it('maps sherpa engine errors', () => {
    assert.match(
      formatSpeechInvokeError(new Error('sherpa-onnx 尚未链接'), 'tts'),
      /本机朗读引擎尚未就绪/,
    )
  })

  it('maps CosyVoice errors to the emotion pack, not the sherpa engine', () => {
    assert.match(
      formatSpeechInvokeError(new Error('情感朗读引擎尚未就绪，请重新下载'), 'tts'),
      /情感朗读引擎/,
    )
    assert.match(
      formatSpeechInvokeError(new Error('[emotion_engine_missing] 情感朗读还没就绪'), 'tts'),
      /情感朗读引擎/,
    )
    assert.doesNotMatch(
      formatSpeechInvokeError(new Error('情感朗读引擎尚未就绪，请重新下载'), 'tts'),
      /语音引擎/,
    )
  })

  it('maps unknown emotion to a short user line', () => {
    assert.equal(formatSpeechInvokeError(new Error('未知情感：hype'), 'tts'), '没有这个情感。')
    assert.equal(
      formatSpeechInvokeError(new Error('当前朗读方式不支持情感'), 'tts'),
      '当前朗读方式不支持情感。',
    )
  })

  it('maps unsupported style to a short user line', () => {
    assert.equal(
      formatSpeechInvokeError(new Error('当前朗读方式不支持语气说明'), 'tts'),
      '当前朗读方式不支持语气说明。',
    )
    assert.match(
      formatSpeechInvokeError(new Error('语气说明过长（最多 200 字）'), 'tts'),
      /太长/,
    )
  })

  it('maps text_too_long to a short user line', () => {
    assert.match(
      formatSpeechInvokeError(new Error('合成文本过长（最多 2000 字）'), 'tts'),
      /太长/,
    )
  })

  it('maps needs_manual_start to settings start copy', () => {
    assert.match(
      formatSpeechInvokeError(new Error('needs_manual_start'), 'tts'),
      /手动启动/,
    )
    assert.equal(isOnDeviceNeedsManualStart(new Error('本机朗读已停止，请到设置 → 语音手动启动。')), true)
    assert.equal(isOnDeviceNeedsManualStart({ code: 'engine_stuck' }), true)
    assert.equal(isOnDeviceNeedsManualStart(new Error('网络失败')), false)
  })

  it('detects a busy on-device engine', () => {
    assert.equal(
      isSpeechEngineBusyError({
        code: 'engine_busy',
        message: '语音朗读正在运行，请稍后再试。',
      }),
      true,
    )
    assert.equal(
      isSpeechEngineBusyError(new Error('语音朗读正在运行，请稍后再试。')),
      true,
    )
    assert.equal(isSpeechEngineBusyError(new Error('网络失败')), false)
  })
})
