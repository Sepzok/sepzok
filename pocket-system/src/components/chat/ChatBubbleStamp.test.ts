import { readStudioCss } from '../../../scripts/lib/read-studio-source.mjs'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))

describe('chat bubble stamp', () => {
  it('keeps sender and time out of flow until the bubble is opened', () => {
    const studioCss = readStudioCss()
    const chatCss = readFileSync(join(here, '../../styles/chat.css'), 'utf8')
    const stamp = readFileSync(join(here, './ChatBubbleStamp.tsx'), 'utf8')
    assert.match(
      studioCss,
      /\.chat-list \.bubble-meta,\s*\.studio-im-transcript \.bubble-meta,\s*\.studio-im-process-modal \.bubble-meta\s*\{[\s\S]*?position:\s*absolute/,
    )
    assert.match(studioCss, /\.bubble\.is-stamp-open \.bubble-meta/)
    assert.match(studioCss, /visibility:\s*hidden/)
    assert.doesNotMatch(
      studioCss,
      /\.chat-list \.bubble-meta[\s\S]{0,400}margin-bottom:\s*var\(--space-1\)/,
    )
    assert.match(studioCss, /--bubble-stamp-slot:\s*1rem/)
    assert.match(
      studioCss,
      /\.studio-im-transcript \.studio-im-row\s*\{[\s\S]*?margin-bottom:\s*var\(--bubble-stamp-slot\)/,
    )
    assert.match(
      studioCss,
      /\.chat-list > \.bubble\s*\{[\s\S]*?margin-bottom:\s*var\(--bubble-stamp-slot\)/,
    )
    assert.match(
      studioCss,
      /\.studio-im-process-modal \.bubble\s*\{[\s\S]*?margin-bottom:\s*var\(--bubble-stamp-slot\)/,
    )
    const stampRule =
      studioCss.match(
        /\.chat-list \.bubble-meta,\s*\.studio-im-transcript \.bubble-meta,\s*\.studio-im-process-modal \.bubble-meta\s*\{[\s\S]*?\}/,
      )?.[0] ?? ''
    assert.match(stampRule, /height:\s*var\(--bubble-stamp-slot\)/)
    assert.match(stampRule, /overflow:\s*hidden/)
    assert.match(stampRule, /white-space:\s*nowrap/)
    assert.match(stampRule, /top:\s*100%/)
    assert.doesNotMatch(stampRule, /top:\s*calc\(/)
    assert.match(stampRule, /left:\s*var\(--bubble-pad-x/)
    assert.match(
      chatCss,
      /\.bubble\s*\{[\s\S]*?--bubble-pad-x:\s*var\(--space-3\)/,
    )
    assert.match(
      studioCss,
      /\.bubble-user \.bubble-meta\s*\{[\s\S]*?right:\s*var\(--bubble-pad-x/,
    )
    assert.match(stamp, /hidden=\{!open\}/)
    assert.match(stamp, /studio-create-im-bubble-select/)
    assert.match(stamp, /chat-message-actions/)
    assert.match(stamp, /studio-message-actions/)
    assert.match(stamp, /chat-bubble-fold-toggle/)
    assert.match(stamp, /bubble-detail-btn/)
    assert.match(stamp, /studio-im-process-msg-toggle/)
    assert.match(stamp, /studio-im-toggle/)
  })

  it('uses the shared stamp on create, simple, technical, and voice transcripts', () => {
    const im = readFileSync(
      join(here, '../../views/studio/StudioImTranscript.tsx'),
      'utf8',
    )
    const simple = readFileSync(
      join(here, '../../views/studio/StudioSimpleChat.tsx'),
      'utf8',
    )
    const tech = readFileSync(
      join(here, '../../views/studio/StudioTechnicalChat.tsx'),
      'utf8',
    )
    const voice = readFileSync(
      join(here, '../../views/library/VoiceChatPage.tsx'),
      'utf8',
    )
    for (const src of [im, simple, tech]) {
      assert.match(src, /ChatBubbleStamp|useChatBubbleStamp/)
      assert.match(src, /stampClass|stampOpen/)
    }
    assert.match(voice, /useChatBubbleStamp/)
    assert.match(voice, /ChatBubble/)
    assert.match(voice, /stampOpen/)
    assert.match(tech, /StudioBubbleDetailBtn/)
    assert.doesNotMatch(
      tech,
      /<div className="bubble-meta">[\s\S]*StudioBubbleDetailBtn/,
    )
  })
})
