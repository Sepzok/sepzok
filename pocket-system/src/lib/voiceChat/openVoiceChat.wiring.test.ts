import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import { voiceChatOpenNavigation } from './openVoiceChatNav.ts'

const here = dirname(fileURLToPath(import.meta.url))

function read(rel: string) {
  return readFileSync(join(here, rel), 'utf8')
}

describe('openVoiceChat wiring (read-source)', () => {
  it('entering the thread does not wipe earlier messages — navigation only', () => {
    const nav = read('../../app/useAppNavigation.ts')
    assert.doesNotMatch(nav, /beginNewVoiceChatConversation/)
    assert.doesNotMatch(nav, /startNewVoiceChatSegment\(/)
    assert.match(nav, /voiceChatOpenNavigation\(\)/)
    assert.doesNotMatch(nav, /librarySurface: 'chats'[\s\S]{0,120}VOICE_CHAT_ROW_ID/s)
    assert.doesNotMatch(
      nav,
      /const openVoiceChat = useCallback[\s\S]{0,280}setLibraryDetailAppId/s,
    )
    assert.match(nav, /publishHostChatSheet\(true\)/)
    const openBlock = nav.slice(
      nav.indexOf('const openVoiceChat = useCallback'),
      nav.indexOf('const closeVoiceChat = useCallback'),
    )
    assert.match(
      openBlock,
      /target\.mode !== 'sheet'[\s\S]{0,120}publishHostChatSheet\(true\)/,
    )
    assert.doesNotMatch(openBlock, /navigateView\('chat', 'push'\)/)
    const lib = read('../../views/LibraryView.tsx')
    assert.doesNotMatch(lib, /isVoiceChatRowId/)
    assert.doesNotMatch(lib, /HostRootVoiceChatPage/)
    assert.doesNotMatch(lib, /VoiceChatPage/)
    const chatPage = read('../../views/ChatLauncherPage.tsx')
    assert.match(chatPage, /publishHostChatSheet\(true\)/)
    assert.match(chatPage, /return null/)
    assert.doesNotMatch(chatPage, /HostRootVoiceChatPage/)
    const voicePage = read('../../views/library/VoiceChatPage.tsx')
    assert.match(voicePage, /presentation === 'sheet'/)
    const app = read('../../App.tsx')
    assert.match(app, /HostChatContextSheet/)
    assert.match(app, /hostChatSheetOpen/)
    assert.doesNotMatch(
      app,
      /isHostUiMobile\(\)[\s\S]{0,80}HostChatContextSheet/,
    )
    const root = read('../../views/library/HostRootVoiceChatPage.tsx')
    assert.match(root, /data-voice-compose="new"/)
    assert.match(root, /host-root-voice-chat-empty/)
    assert.match(root, /presentation === 'sheet'/)
    const host = read('../../app/HostSwipePage.tsx')
    assert.match(host, /view === 'chat'/)
    assert.match(host, /ChatLauncherPage/)
    assert.match(host, /onCompatNormalizeScene/)
    assert.doesNotMatch(host, /onManageApps.*openLibrary/)
    assert.deepEqual(voiceChatOpenNavigation().mode, 'sheet')
  })
})