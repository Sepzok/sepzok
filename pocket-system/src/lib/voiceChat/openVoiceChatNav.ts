import type { PocketHistoryExtras } from '../navHistory.ts'
import {
  VOICE_CHAT_ROW_ID,
  VOICE_CHAT_ROW_ID_LEFTOVER,
} from './voiceChatRowIds.ts'

export type VoiceChatOpenTarget = {
  /** Open the host conversation context sheet; do not push view=chat. */
  mode: 'sheet'
}

/** Primary open path for host voice conversation — never library chats detail. */
export function voiceChatOpenNavigation(): VoiceChatOpenTarget {
  return { mode: 'sheet' }
}

/** Guards: openVoiceChat must not route through library detail. */
export function assertVoiceChatOpenNavigation(extras?: PocketHistoryExtras): void {
  if (!extras) return
  if (extras.librarySurface === 'chats') {
    throw new Error('voice_chat_open_must_not_use_library_chats')
  }
  const detail = extras.libraryDetailAppId
  if (detail === VOICE_CHAT_ROW_ID || detail === VOICE_CHAT_ROW_ID_LEFTOVER) {
    throw new Error('voice_chat_open_must_not_use_voice_row_detail')
  }
}