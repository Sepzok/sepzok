import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  publishHostChatSheet,
  readHostChatSheet,
  resetHostChatSheetForTests,
  subscribeHostChatSheet,
} from './hostChatSheet.ts'

describe('hostChatSheet overlay store', () => {
  it('publishes open state to subscribers', () => {
    resetHostChatSheetForTests()
    const seen: boolean[] = []
    const unsub = subscribeHostChatSheet(() => {
      seen.push(readHostChatSheet())
    })
    assert.equal(readHostChatSheet(), false)
    publishHostChatSheet(true)
    publishHostChatSheet(true)
    assert.deepEqual(seen, [true])
    publishHostChatSheet(false)
    assert.deepEqual(seen, [true, false])
    unsub()
  })
})