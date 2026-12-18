import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import { speakAssistantDisplay } from '../../lib/chat/userSpeakDisplay.ts'
import { setLocaleForTests } from '../../lib/i18n/runtime.ts'

const here = dirname(fileURLToPath(import.meta.url))
const voice = readFileSync(join(here, './VoiceChatPage.tsx'), 'utf8')

describe('VoiceChatPage shared chat bubble', () => {
  it('is the node page and does not load a local dictation thread', () => {
    assert.match(voice, /components\/chat\/ChatBubble/)
    assert.doesNotMatch(voice, /speakAssistantDisplay/)
    assert.doesNotMatch(voice, /loadVoiceChatMessages|talkVoiceChat/)
    assert.match(voice, /data-chat-authority="node"/)
    assert.match(voice, /data-speak-rewrite="0"/)
    assert.doesNotMatch(voice, /create-open-idea|light-app-idea/)
  })

  it('rewrites assistant display without mutating stored content', () => {
    setLocaleForTests('zh-CN')
    const stored = '改了 index.html'
    const shown = speakAssistantDisplay('assistant', stored)
    assert.match(shown, /^改了 .+ \(/)
    assert.match(shown, /index\.html\)/)
    assert.equal(stored, '改了 index.html')
    assert.equal(speakAssistantDisplay('user', stored), stored)
  })

  it('mounts under-bubble feedback on VoiceChat only while stamp is open', () => {
    assert.match(voice, /ChatBubbleFeedbackRow/)
    assert.match(voice, /stamp\.isOpen\(m\.id\)/)
    assert.match(voice, /chat-bubble-feedback|ChatBubbleFeedbackRow/)
  })

  it('does not fold long assistant replies on the node voice thread', () => {
    assert.match(voice, /fold=\{false\}/)
  })
})
