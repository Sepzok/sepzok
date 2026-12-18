import assert from 'node:assert/strict'
import { afterEach, describe, it } from 'node:test'
import {
  clearHostChatPendingSend,
  queueHostChatPendingSend,
  readHostChatComposerBridge,
  readHostChatPendingSend,
  registerHostChatComposerBridge,
} from './hostChatComposerBridge.ts'

afterEach(() => {
  registerHostChatComposerBridge(null)
  clearHostChatPendingSend()
})

describe('hostChatComposerBridge pending send', () => {
  it('flushes a queued payload when the chat page registers', () => {
    const sent: Array<{ text: string; images: unknown[] }> = []
    queueHostChatPendingSend({ text: '从首页发出', images: [] })
    assert.equal(readHostChatPendingSend()?.text, '从首页发出')
    assert.equal(readHostChatComposerBridge(), null)

    registerHostChatComposerBridge({
      send: (payload) => sent.push(payload),
      busy: false,
      blocked: false,
      allowMedia: true,
    })

    assert.deepEqual(sent, [{ text: '从首页发出', images: [] }])
    assert.equal(readHostChatPendingSend(), null)
  })

  it('keeps pending across unregister so remount still delivers once', () => {
    const sent: string[] = []
    queueHostChatPendingSend({ text: '等对话页', images: [] })
    registerHostChatComposerBridge(null)
    assert.equal(readHostChatPendingSend()?.text, '等对话页')

    registerHostChatComposerBridge({
      send: (payload) => sent.push(payload.text),
      busy: false,
      blocked: false,
      allowMedia: true,
    })
    assert.deepEqual(sent, ['等对话页'])

    registerHostChatComposerBridge({
      send: (payload) => sent.push(`again:${payload.text}`),
      busy: true,
      blocked: false,
      allowMedia: true,
    })
    assert.deepEqual(sent, ['等对话页'])
  })

  it('sends immediately when a bridge is already registered', () => {
    const sent: string[] = []
    registerHostChatComposerBridge({
      send: (payload) => sent.push(payload.text),
      busy: false,
      blocked: false,
      allowMedia: true,
    })
    queueHostChatPendingSend({ text: '已在对话页', images: [] })
    assert.deepEqual(sent, ['已在对话页'])
    assert.equal(readHostChatPendingSend(), null)
  })

  it('holds pending while the bridge is blocked, then flushes when cleared', () => {
    const sent: string[] = []
    queueHostChatPendingSend({ text: '等解锁', images: [] })
    registerHostChatComposerBridge({
      send: (payload) => sent.push(payload.text),
      busy: false,
      blocked: true,
      allowMedia: true,
    })
    assert.deepEqual(sent, [])
    assert.equal(readHostChatPendingSend()?.text, '等解锁')

    registerHostChatComposerBridge({
      send: (payload) => sent.push(payload.text),
      busy: false,
      blocked: false,
      allowMedia: true,
    })
    assert.deepEqual(sent, ['等解锁'])
    assert.equal(readHostChatPendingSend(), null)
  })
})
