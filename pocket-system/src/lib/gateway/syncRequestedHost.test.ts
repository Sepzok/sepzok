import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { hostConnectionsToSync } from './syncRequestedHost.ts'

describe('hostConnectionsToSync', () => {
  it('is empty when no requests', () => {
    assert.deepEqual(hostConnectionsToSync(undefined), [])
    assert.deepEqual(hostConnectionsToSync([]), [])
  })

  it('picks sepzok-llm / slm / speech / web and ignores others', () => {
    assert.deepEqual(
      hostConnectionsToSync([
        { connectionId: 'sepzok-llm', capabilities: ['chat_completions'] },
        { connectionId: 'custom-api-1', capabilities: ['read'] },
        { connectionId: 'sepzok-speech', capabilities: ['speech_recognize'] },
        { connectionId: 'sepzok-web', capabilities: ['web_search'] },
        { connectionId: 'sepzok-reply', capabilities: ['chat_completions'] },
      ]),
      ['sepzok-llm', 'sepzok-reply', 'sepzok-speech', 'sepzok-web'],
    )
  })

  it('rewrites pocket-* official ids before matching host sync slots', () => {
    assert.deepEqual(
      hostConnectionsToSync([
        { connectionId: 'pocket-speech', capabilities: ['speech_recognize'] },
        { connectionId: 'pocket-llm', capabilities: ['chat_completions'] },
        { connectionId: 'pocket-slm', capabilities: ['chat_completions'] },
      ]),
      ['sepzok-llm', 'sepzok-reply', 'sepzok-speech'],
    )
  })

  it('dedupes and ignores blank connectionId', () => {
    assert.deepEqual(
      hostConnectionsToSync([
        { connectionId: 'sepzok-llm', capabilities: ['chat_completions'] },
        { connectionId: '  ', capabilities: ['x'] },
        { connectionId: 'sepzok-llm', capabilities: ['chat_completions'] },
      ]),
      ['sepzok-llm'],
    )
  })
})
