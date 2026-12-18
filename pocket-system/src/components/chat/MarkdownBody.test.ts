import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))

describe('MarkdownBody assistant-only contract', () => {
  it('parses GFM and sanitizes, without ever passing raw HTML through', () => {
    const src = readFileSync(join(here, './MarkdownBody.tsx'), 'utf8')
    assert.match(src, /remark-gfm/)
    assert.match(src, /rehype-sanitize/)
    assert.doesNotMatch(src, /from ['"]rehype-raw['"]/)
    assert.doesNotMatch(src, /dangerouslySetInnerHTML/)
  })

  it('external links go through the host bridge, never window.open', () => {
    const src = readFileSync(join(here, './MarkdownBody.tsx'), 'utf8')
    assert.match(src, /openExternalUrl/)
    assert.doesNotMatch(src, /window\.open/)
  })

  it('ChatBubble keeps markdown off unless the caller opts in', () => {
    const src = readFileSync(join(here, './ChatBubble.tsx'), 'utf8')
    assert.match(src, /markdown = false/)
    assert.match(src, /markdown \? <MarkdownBody/)
    assert.match(src, /bubble-markdown-clamp/)
  })

  it('every conversation surface opts in for non-user messages only', () => {
    const files = [
      '../../views/library/HostRootVoiceChatPage.tsx',
      '../../views/library/VoiceChatPage.tsx',
      '../../views/ProjectView.tsx',
      '../../views/studio/StudioSimpleChat.tsx',
    ]
    for (const file of files) {
      const src = readFileSync(join(here, file), 'utf8')
      assert.match(src, /markdown=\{[^}\n]*role !== 'user'/, file)
      assert.doesNotMatch(src, /markdown=\{true\}/, file)
    }
  })

  it('markdown styles scroll wide tables and code, and clamp by height', () => {
    const css = readFileSync(join(here, '../../styles/chat.css'), 'utf8')
    assert.match(css, /\.chat-md\s*\{/)
    assert.match(css, /\.chat-md-table-wrap\s*\{[^}]*overflow-x:\s*auto/)
    assert.match(css, /\.chat-md pre\s*\{[^}]*overflow-x:\s*auto/)
    assert.match(css, /\.bubble-markdown-clamp\s*\{[^}]*max-height:/)
  })
})
