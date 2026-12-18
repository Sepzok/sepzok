import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { setLocaleForTests, t } from '../i18n/runtime.ts'
import {
  getAgentLlmLiveKind,
  getAgentLlmLivePreview,
  setAgentLlmLivePreview,
  studioAgentWaitLiveText,
  subscribeAgentLlmLivePreview,
} from './llmLivePreview.ts'

describe('llmLivePreview', () => {
  it('publishes trimmed text and notifies subscribers', () => {
    setAgentLlmLivePreview('')
    const seen: string[] = []
    const unsub = subscribeAgentLlmLivePreview(() => {
      seen.push(getAgentLlmLivePreview())
    })
    setAgentLlmLivePreview('  想想这一步  ', 'thinking')
    assert.equal(getAgentLlmLivePreview(), '想想这一步')
    assert.equal(getAgentLlmLiveKind(), 'thinking')
    assert.deepEqual(seen, ['想想这一步'])
    setAgentLlmLivePreview('想想这一步', 'thinking')
    assert.deepEqual(seen, ['想想这一步'])
    unsub()
    setAgentLlmLivePreview('gone', 'text')
    assert.deepEqual(seen, ['想想这一步'])
    setAgentLlmLivePreview('')
    assert.equal(getAgentLlmLiveKind(), '')
  })

  it('keeps wait copy unmarked so it is not drawn as thinking', () => {
    setAgentLlmLivePreview(studioAgentWaitLiveText())
    assert.equal(getAgentLlmLiveKind(), '')
    setAgentLlmLivePreview('正文增量', 'text')
    assert.equal(getAgentLlmLiveKind(), 'text')
    setAgentLlmLivePreview('')
  })

  it('reuses the HUD thinking line while the next model turn is silent', () => {
    setLocaleForTests('zh-CN')
    assert.equal(studioAgentWaitLiveText(), t('studio.hud.plain.thinking'))
    assert.equal(studioAgentWaitLiveText((key) => `x:${key}`), 'x:studio.hud.plain.thinking')
  })
})
