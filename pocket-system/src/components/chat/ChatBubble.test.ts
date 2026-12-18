import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))

describe('ChatBubble shared contract', () => {
  it('pins one fold toggle to the bubble bottom-trailing corner', () => {
    const css = readFileSync(join(here, '../../styles/chat.css'), 'utf8')
    const src = readFileSync(join(here, './ChatBubble.tsx'), 'utf8')
    assert.match(src, /chat-bubble-fold-toggle/)
    assert.match(src, /messageBodyFold/)
    assert.match(src, /interactive/)
    assert.match(css, /\.chat-bubble-fold-toggle\s*\{/)
    assert.match(css, /position:\s*absolute/)
    assert.match(css, /right:\s*0/)
    assert.match(css, /bottom:\s*0/)
    assert.match(css, /min-width:\s*44px/)
    assert.match(css, /min-height:\s*44px/)
    assert.doesNotMatch(src, /create-open-idea|light-app-idea/)
  })

  it('node VoiceChat uses ChatBubble; the home hold underlay does not mirror a transcript', () => {
    const voice = readFileSync(
      join(here, '../../views/library/VoiceChatPage.tsx'),
      'utf8',
    )
    const underlay = readFileSync(
      join(here, '../HomeHoldUnderlay.tsx'),
      'utf8',
    )
    assert.match(voice, /ChatBubble/)
    assert.match(voice, /ChatBubbleFeedbackRow/)
    assert.doesNotMatch(voice, /speakAssistantDisplay|loadVoiceChatMessages/)
    assert.doesNotMatch(underlay, /ChatBubble/)
    assert.doesNotMatch(underlay, /loadVoiceChatMessages/)
  })

  it('home and node chats leave fold off; studio simple folds older faces only', () => {
    const hostRoot = readFileSync(
      join(here, '../../views/library/HostRootVoiceChatPage.tsx'),
      'utf8',
    )
    const voice = readFileSync(
      join(here, '../../views/library/VoiceChatPage.tsx'),
      'utf8',
    )
    const project = readFileSync(
      join(here, '../../views/ProjectView.tsx'),
      'utf8',
    )
    const simple = readFileSync(
      join(here, '../../views/studio/StudioSimpleChat.tsx'),
      'utf8',
    )
    for (const body of [hostRoot, voice, project]) {
      assert.match(body, /fold=\{false\}/)
    }
    assert.match(simple, /latestAssistantChatFaceId/)
    assert.match(simple, /m\.id === latestFaceId/)
    assert.match(simple, /fold=\{!foldOff\}/)
  })

  it('keeps feedback footer outside bubble pad', () => {
    const src = readFileSync(join(here, './ChatBubble.tsx'), 'utf8')
    const css = readFileSync(join(here, '../../styles/chat.css'), 'utf8')
    const row = readFileSync(join(here, './ChatBubbleFeedbackRow.tsx'), 'utf8')
    assert.match(src, /footer/)
    assert.match(src, /chat-bubble-block/)
    assert.match(src, /chat-bubble-meta-row/)
    assert.match(src, /aigc/)
    assert.match(src, /AiGeneratedBadge/)
    assert.match(src, /variant="subtle"/)
    assert.match(src, /chat-bubble-meta-leading/)
    assert.match(src, /has-external-meta/)
    assert.match(css, /\.chat-bubble-meta-row\s*\{/)
    assert.match(css, /\.chat-bubble-meta-leading\s*\{/)
    assert.match(css, /\.ai-generated-badge\.ai-generated-badge--subtle\s*\{/)
    assert.match(css, /\.chat-bubble-feedback\s*\{/)
    assert.match(css, /min-width:\s*44px/)
    assert.match(css, /min-height:\s*44px/)
    assert.match(css, /--bubble-radius:\s*16px/)
    assert.match(row, /chat-bubble-helpful/)
    assert.match(row, /onHelpful/)
    assert.match(row, /data-testid="chat-bubble-helpful"/)
    assert.match(row, /chat-bubble-dislike/)
    assert.match(row, /chat-bubble-report/)
    assert.match(row, /chat-bubble-copy/)
    assert.doesNotMatch(row, /requestOpenUserFeedback/)
    assert.match(row, /writeClipboardText/)
  })

  it('call sites mount feedback only while stamp is open', () => {
    const voice = readFileSync(
      join(here, '../../views/library/VoiceChatPage.tsx'),
      'utf8',
    )
    const simple = readFileSync(
      join(here, '../../views/studio/StudioSimpleChat.tsx'),
      'utf8',
    )
    const im = readFileSync(
      join(here, '../../views/studio/StudioImTranscript.tsx'),
      'utf8',
    )
    const project = readFileSync(
      join(here, '../../views/ProjectView.tsx'),
      'utf8',
    )
    for (const body of [voice, simple, im, project]) {
      assert.match(body, /stamp\.isOpen\(/)
      assert.match(body, /ChatBubbleFeedbackRow/)
    }
  })
})
