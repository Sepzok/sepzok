import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import { readInUseHomeViewSource } from '../../views/home/readInUseHomeViewSource.mjs'

const here = dirname(fileURLToPath(import.meta.url))

describe('host composer draft', () => {
  it('root composer is the single host chat input surface', () => {
    const home = readFileSync(join(here, '../HomeChatDock.tsx'), 'utf8')
    const root = readFileSync(join(here, '../RootHostChatComposer.tsx'), 'utf8')
    const chat = readFileSync(join(here, '../VoiceFirstComposer.tsx'), 'utf8')
    const hostChat = readFileSync(
      join(here, '../HostChatThreadFrame.tsx'),
      'utf8',
    )
    const voicePage = readFileSync(
      join(here, '../../views/library/VoiceChatPage.tsx'),
      'utf8',
    )
    const hostRoot = readFileSync(
      join(here, '../../views/library/HostRootVoiceChatPage.tsx'),
      'utf8',
    )
    const underlay = readFileSync(join(here, '../HomeHoldUnderlay.tsx'), 'utf8')
    assert.doesNotMatch(home, /HostChatComposer/)
    assert.match(home, /home-chat-dock-composer-slot/)
    assert.match(home, /publishHomeChatDockSlot/)
    assert.doesNotMatch(home, /home-chat-dock-keyboard/)
    assert.doesNotMatch(home, /homeChatInputMode/)
    assert.match(root, /HostChatComposer/)
    assert.match(root, /hostChatDraft/)
    assert.match(chat, /HostComposerDraft/)
    assert.match(hostChat, /VoiceFirstComposer/)
    assert.match(hostChat, /useHostSpeechInput/)
    assert.match(hostChat, /host-chat-composer/)
    assert.doesNotMatch(voicePage, /<HostChatComposer/)
    assert.doesNotMatch(hostRoot, /<HostChatComposer/)
    assert.match(voicePage, /registerHostChatComposerBridge/)
    assert.match(hostRoot, /registerHostChatComposerBridge/)
    assert.doesNotMatch(underlay, /HostChatComposer/)
    assert.match(underlay, /root-host-chat-foot-spacer/)
    assert.match(hostChat, /HostChatSendPayload/)
    assert.match(hostChat, /pickImageFiles/)
    const inUseHome = readInUseHomeViewSource()
    assert.doesNotMatch(inUseHome, /LibraryAppsSearchExperience/)
    assert.match(home, /data-testid="home-chat-dock-search-input"/)
  })
})