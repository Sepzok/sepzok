import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  assertVoiceChatOpenNavigation,
  voiceChatOpenNavigation,
} from './openVoiceChatNav.ts'
import { VOICE_CHAT_ROW_ID } from './voiceChatRowIds.ts'

describe('voiceChatOpenNavigation', () => {
  it('targets the host chat context sheet without library extras', () => {
    assert.equal(voiceChatOpenNavigation().mode, 'sheet')
    assert.equal('extras' in voiceChatOpenNavigation(), false)
    assertVoiceChatOpenNavigation(undefined)
    assert.throws(
      () =>
        assertVoiceChatOpenNavigation({
          librarySurface: 'chats',
        }),
      /voice_chat_open_must_not_use_library_chats/,
    )
    assert.throws(
      () =>
        assertVoiceChatOpenNavigation({
          libraryDetailAppId: VOICE_CHAT_ROW_ID,
        }),
      /voice_chat_open_must_not_use_voice_row_detail/,
    )
  })
})