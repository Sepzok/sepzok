import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  buildCodeRainSource,
  ghostRainResetQuota,
  ghostRainShouldExhaust,
  hasAgentCodeRainSource,
  shouldShowGhostCodeRain,
} from './codeRainSource.ts'
import { EMPTY_STARTER_ATTR } from './emptyStarter.ts'
import type { ChatMessage } from '../../types'

function msg(
  partial: Pick<ChatMessage, 'role' | 'content'> & Partial<ChatMessage>,
): ChatMessage {
  return {
    id: partial.id || 'm1',
    createdAt: 1,
    ...partial,
  }
}

describe('buildCodeRainSource', () => {
  it('prefers draft and chat over starter files', () => {
    const source = buildCodeRainSource({
      draft: '做个番茄钟',
      messages: [
        msg({ role: 'user', content: '再加倒计时' }),
        msg({ role: 'assistant', content: '好，我开始写' }),
        msg({ role: 'assistant', kind: 'thinking', content: 'secret chain' }),
      ],
      files: { 'index.html': 'STARTER_HTML_SHOULD_NOT_APPEAR' },
    })
    assert.match(source, /番茄钟/)
    assert.match(source, /倒计时/)
    assert.match(source, /开始写/)
    assert.doesNotMatch(source, /secret chain/)
    assert.doesNotMatch(source, /STARTER_HTML/)
  })

  it('falls back to starter file text when the chat is empty', () => {
    const source = buildCodeRainSource({
      draft: '   ',
      messages: [msg({ role: 'assistant', kind: 'status', content: 'working' })],
      files: {
        'index.html': '<main id="app">empty hint</main>',
        'main.js': 'console.log(1)',
      },
    })
    assert.match(source, /empty hint/)
    assert.match(source, /console.log/)
    assert.doesNotMatch(source, /working/)
  })

  it('clips oversized messages', () => {
    const source = buildCodeRainSource({
      draft: '',
      messages: [msg({ role: 'user', content: '字'.repeat(800) })],
    })
    assert.ok(source.length <= 400)
  })
})

describe('hasAgentCodeRainSource', () => {
  it('ignores thinking and status rows', () => {
    assert.equal(
      hasAgentCodeRainSource({
        draft: '  ',
        messages: [
          msg({ role: 'assistant', kind: 'thinking', content: 'plan' }),
          msg({ role: 'assistant', kind: 'status', content: 'working' }),
        ],
      }),
      false,
    )
  })

  it('counts draft or visible chat as agent text', () => {
    assert.equal(
      hasAgentCodeRainSource({
        draft: '加个按钮',
        messages: [],
      }),
      true,
    )
    assert.equal(
      hasAgentCodeRainSource({
        draft: '',
        messages: [msg({ role: 'assistant', content: '已写好' })],
      }),
      true,
    )
  })
})

describe('shouldShowGhostCodeRain', () => {
  const realFiles = { 'index.html': '<html><body>real</body></html>' }
  const starterFiles = {
    'index.html': `<main id="app" ${EMPTY_STARTER_ATTR}="1"><h1>x</h1><p>hint</p></main>`,
    'main.js': "console.log('Sepzok app ready')",
  }

  it('shows over a real preview only while a modify is running with chat text', () => {
    assert.equal(
      shouldShowGhostCodeRain({
        skinMode: false,
        files: realFiles,
        busy: true,
        messages: [msg({ role: 'assistant', content: '预览出来了' })],
      }),
      true,
    )
  })

  it('plays the first-page handoff burst after the empty cover leaves', () => {
    assert.equal(
      shouldShowGhostCodeRain({
        skinMode: false,
        files: realFiles,
        busy: false,
        handoff: true,
        messages: [msg({ role: 'assistant', content: '第一页写好了' })],
      }),
      true,
    )
    assert.equal(
      shouldShowGhostCodeRain({
        skinMode: false,
        files: realFiles,
        busy: false,
        handoff: true,
        messages: [msg({ role: 'assistant', kind: 'status', content: 'working' })],
      }),
      false,
    )
  })

  it('stops after the modify ends and ignores draft-only or idle history', () => {
    assert.equal(
      shouldShowGhostCodeRain({
        skinMode: false,
        files: realFiles,
        busy: false,
        messages: [msg({ role: 'assistant', content: '上次改完了' })],
      }),
      false,
    )
    assert.equal(
      shouldShowGhostCodeRain({
        skinMode: false,
        files: realFiles,
        busy: true,
        messages: [],
      }),
      false,
    )
    assert.equal(
      shouldShowGhostCodeRain({
        skinMode: true,
        files: realFiles,
        busy: true,
        messages: [msg({ role: 'assistant', content: 'hi' })],
      }),
      false,
    )
    assert.equal(
      shouldShowGhostCodeRain({
        skinMode: false,
        files: starterFiles,
        busy: true,
        messages: [msg({ role: 'assistant', content: 'hi' })],
      }),
      false,
    )
    assert.equal(
      shouldShowGhostCodeRain({
        skinMode: false,
        files: realFiles,
        busy: true,
        messages: [msg({ role: 'assistant', kind: 'status', content: 'working' })],
      }),
      false,
    )
  })
})

describe('ghostRainShouldExhaust', () => {
  it('ends after the pass quota or the time cap', () => {
    assert.equal(ghostRainResetQuota(4), 12)
    assert.equal(
      ghostRainShouldExhaust({ resets: 11, quota: 12, elapsedMs: 100 }),
      false,
    )
    assert.equal(
      ghostRainShouldExhaust({ resets: 12, quota: 12, elapsedMs: 100 }),
      true,
    )
    assert.equal(
      ghostRainShouldExhaust({
        resets: 1,
        quota: 12,
        elapsedMs: 10_000,
      }),
      true,
    )
  })
})
