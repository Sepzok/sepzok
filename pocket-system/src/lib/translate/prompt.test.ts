import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  buildTranslatePrompt,
  detectTranslateLang,
  stripTranslateArtifacts,
} from './prompt.ts'

describe('translate prompt', () => {
  it('detects Chinese vs English', () => {
    assert.equal(detectTranslateLang('今天天气真好'), 'zh')
    assert.equal(detectTranslateLang('Please open Settings'), 'en')
  })

  it('asks for translation only', () => {
    const zh = buildTranslatePrompt('帮我把灯关了。', 'zh', 'en')
    assert.match(zh, /Output only the translation/)
    assert.match(zh, /帮我把灯关了/)
    const en = buildTranslatePrompt('Turn off the lights.', 'en', 'zh')
    assert.match(en, /Simplified Chinese/)
  })

  it('strips think blocks and no_think marks', () => {
    assert.equal(stripTranslateArtifacts('<think>plan</think>Please turn off the lights.'), 'Please turn off the lights.')
    assert.equal(stripTranslateArtifacts('请打开设置。/no_think'), '请打开设置。')
    assert.equal(stripTranslateArtifacts('打开笔记。/不思考'), '打开笔记。')
    assert.equal(stripTranslateArtifacts('Nice day. / no-think'), 'Nice day.')
    assert.equal(stripTranslateArtifacts('打开笔记。／no_think'), '打开笔记。')
    assert.equal(stripTranslateArtifacts('请打开设置。no_think'), '请打开设置。')
    assert.equal(stripTranslateArtifacts('no_think Nice day.'), 'Nice day.')
  })
})
