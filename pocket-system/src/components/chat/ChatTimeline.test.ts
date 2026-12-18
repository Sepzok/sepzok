import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))

describe('earlier-chats entry', () => {
  it('sits in its own centered row and does not stick over messages', () => {
    const css = readFileSync(join(here, '../../styles/chat.css'), 'utf8')
    const earlier = css.match(/\.chat-timeline-earlier\s*\{[^}]*\}/)?.[0] ?? ''
    assert.match(earlier, /display:\s*flex/)
    assert.match(earlier, /justify-content:\s*center/)
    assert.match(earlier, /align-self:\s*stretch/)
    assert.match(earlier, /width:\s*100%/)
    assert.match(earlier, /flex-shrink:\s*0/)
    assert.doesNotMatch(css, /\.chat-timeline-earlier[^{]*\{[^}]*position:\s*sticky/)
    assert.doesNotMatch(css, /\.chat-timeline-earlier[^{]*\{[^}]*align-self:\s*flex-start/)
    const timeline = readFileSync(join(here, './ChatTimeline.tsx'), 'utf8')
    const voice = readFileSync(
      join(here, '../../views/library/VoiceChatPage.tsx'),
      'utf8',
    )
    assert.match(timeline, /className="chat-timeline-earlier"/)
    assert.match(voice, /className="chat-timeline-earlier"/)
  })
})
