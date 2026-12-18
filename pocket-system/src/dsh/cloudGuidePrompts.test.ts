import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { cloudGuidePrompt } from './cloudGuidePrompts.ts'

const RETIRED = /我的服务|My service|sepzok-mine|role:"mine"|role mine/

describe('cloudGuidePrompts', () => {
  it('local prompt claims an always-on device (zh)', () => {
    const text = cloudGuidePrompt('local', 'zh-CN')
    assert.match(text, /连接码/)
    assert.match(text, /互联/)
    assert.match(text, /我的设备/)
    assert.match(text, /常开/)
    assert.doesNotMatch(text, RETIRED)
  })

  it('server prompt claims an always-on device (zh)', () => {
    const text = cloudGuidePrompt('server', 'zh-CN')
    assert.match(text, /连接码/)
    assert.match(text, /我的设备/)
    assert.doesNotMatch(text, RETIRED)
    assert.doesNotMatch(text, /TLS|HTTPS|npm start/)
  })

  it('en prompts claim into my devices', () => {
    for (const kind of ['local', 'server'] as const) {
      const text = cloudGuidePrompt(kind, 'en')
      assert.match(text, /connection code/)
      assert.match(text, /my devices/)
      assert.match(text, /Linked/)
      assert.doesNotMatch(text, RETIRED)
    }
  })
})
