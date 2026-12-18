import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  ONDEVICE_NO_THINK_MARK,
  applyOnDeviceNoThink,
  stripOnDeviceThink,
  usesOnDeviceEmptyThinkPrefill,
} from './chatPrompt.ts'

describe('on-device chat prompt', () => {
  it('strips think blocks and a trailing open think', () => {
    assert.equal(stripOnDeviceThink('<think>plan</think>你好'), '你好')
    assert.equal(stripOnDeviceThink('<think>still going'), '')
    assert.equal(stripOnDeviceThink('直接说'), '直接说')
  })

  it('strips leaked no_think marks from replies', () => {
    assert.equal(stripOnDeviceThink('请打开设置。/no_think'), '请打开设置。')
    assert.equal(stripOnDeviceThink('Nice day. / no-think'), 'Nice day.')
    assert.equal(stripOnDeviceThink('打开笔记。／no_think'), '打开笔记。')
    assert.equal(stripOnDeviceThink('Hello.\nno_think'), 'Hello.')
    assert.equal(stripOnDeviceThink('请打开设置。no_think'), '请打开设置。')
    assert.equal(stripOnDeviceThink('no_think Nice day.'), 'Nice day.')
    assert.equal(stripOnDeviceThink('打开笔记。 no-think'), '打开笔记。')
    assert.equal(stripOnDeviceThink('打开笔记。/不思考'), '打开笔记。')
  })

  it('skips the text mark for Qwen 3.5 and when the model is unknown', () => {
    assert.equal(usesOnDeviceEmptyThinkPrefill('qwen35-08b'), true)
    assert.equal(usesOnDeviceEmptyThinkPrefill('minicpm5-2b'), true)
    assert.equal(usesOnDeviceEmptyThinkPrefill('smollm-135m'), false)
    const qwen = applyOnDeviceNoThink(
      [{ role: 'user', content: '天气怎样' }],
      false,
      'qwen35-08b',
    )
    assert.equal(qwen[0].content, '天气怎样')
    const unknown = applyOnDeviceNoThink([{ role: 'user', content: '天气怎样' }])
    assert.equal(unknown[0].content, '天气怎样')
    const leftover = applyOnDeviceNoThink(
      [{ role: 'user', content: `天气怎样 ${ONDEVICE_NO_THINK_MARK}` }],
      false,
      'qwen35-08b',
    )
    assert.equal(leftover[0].content, '天气怎样')
  })

  it('appends /no_think to the last user turn for models without think prefill', () => {
    const out = applyOnDeviceNoThink(
      [
        { role: 'system', content: '短答' },
        { role: 'user', content: '天气怎样' },
      ],
      false,
      'smollm-135m',
    )
    assert.equal(out[1].content, `天气怎样 ${ONDEVICE_NO_THINK_MARK}`)
    assert.equal(out[0].content, '短答')
    const again = applyOnDeviceNoThink(out, false, 'smollm-135m')
    assert.equal(again[1].content, `天气怎样 ${ONDEVICE_NO_THINK_MARK}`)
  })

  it('leaves messages alone when thinking is enabled', () => {
    const out = applyOnDeviceNoThink(
      [{ role: 'user', content: '慢慢想' }],
      true,
    )
    assert.equal(out[0].content, '慢慢想')
  })
})
