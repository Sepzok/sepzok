import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { LLM_IMAGE_MAX_COUNT } from '../llm/messageContent.ts'
import {
  clearHostChatDraft,
  readHostChatDraft,
  readHostChatDraftImages,
  setHostChatDraft,
  subscribeHostChatDraft,
  subscribeHostChatDraftImages,
  updateHostChatDraftImages,
} from './hostChatDraft.ts'

describe('hostChatDraft store', () => {
  it('keeps draft across subscribe and clears after send', () => {
    clearHostChatDraft()
    setHostChatDraft('hello')
    assert.equal(readHostChatDraft(), 'hello')
    let snap = ''
    const off = subscribeHostChatDraft(() => {
      snap = readHostChatDraft()
    })
    setHostChatDraft('next')
    assert.equal(snap, 'next')
    clearHostChatDraft()
    assert.equal(readHostChatDraft(), '')
    off()
  })

  it('photos taken on the home strip are still there when the sheet reads them', () => {
    clearHostChatDraft()
    const shot = { id: 'a', mime: 'image/jpeg', dataUrl: 'data:image/jpeg;base64,AA' }
    let seen = 0
    const off = subscribeHostChatDraftImages(() => {
      seen = readHostChatDraftImages().length
    })
    updateHostChatDraftImages((prev) => [...prev, shot])
    assert.equal(seen, 1)
    assert.equal(readHostChatDraftImages()[0], shot)
    // Same list again: no new snapshot, no wake-up.
    const before = readHostChatDraftImages()
    updateHostChatDraftImages((prev) => prev)
    assert.equal(readHostChatDraftImages(), before)
    off()
  })

  it('caps the list at the model image limit and clears with the text', () => {
    clearHostChatDraft()
    const many = Array.from({ length: LLM_IMAGE_MAX_COUNT + 2 }, (_, i) => ({
      id: String(i),
      mime: 'image/jpeg',
      dataUrl: 'data:image/jpeg;base64,AA',
    }))
    updateHostChatDraftImages((prev) => [...prev, ...many])
    assert.equal(readHostChatDraftImages().length, LLM_IMAGE_MAX_COUNT)
    setHostChatDraft('caption')
    clearHostChatDraft()
    assert.equal(readHostChatDraft(), '')
    assert.equal(readHostChatDraftImages().length, 0)
  })
})