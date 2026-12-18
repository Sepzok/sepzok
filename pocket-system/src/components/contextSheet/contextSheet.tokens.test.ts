import assert from 'node:assert/strict'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, it } from 'node:test'
import { readStyleBundle } from '../../styles/styleBundle.ts'

const here = dirname(fileURLToPath(import.meta.url))
const root = join(here, '../../..')
const srcRoot = join(root, 'src')

function read(rel: string): string {
  return readFileSync(join(root, rel), 'utf8')
}

function readRootToken(css: string, name: string): number {
  const re = new RegExp(`--${name}:\\s*(\\d+)`)
  const m = css.match(re)
  assert.ok(m, `missing --${name} in overlay tokens`)
  return Number(m[1])
}

function listCssFiles(dir: string): string[] {
  const out: string[] = []
  for (const name of readdirSync(dir)) {
    const path = join(dir, name)
    const st = statSync(path)
    if (st.isDirectory()) {
      out.push(...listCssFiles(path))
    } else if (name.endsWith('.css')) {
      out.push(path)
    }
  }
  return out
}

describe('ContextSheet overlay tokens', () => {
  const tokens = read('src/components/contextSheet/context-sheet-tokens.css')
  const zSheet = readRootToken(tokens, 'z-context-sheet')
  const zStudioIm = readRootToken(tokens, 'z-modal-studio-im')
  const zModal = readRootToken(tokens, 'z-modal')

  it('orders modal above context sheet and studio-im between them', () => {
    assert.ok(zModal > zSheet, 'generic modal must sit above context sheets')
    assert.ok(zStudioIm > zSheet, 'studio im modal must sit above context sheets')
    assert.ok(zModal > zStudioIm, 'generic confirm must sit above in-sheet studio modals')
  })

  it('wires CSS consumers to the shared z-index variables', () => {
    const shell = readStyleBundle('src/styles/shell-nav.css')
    const sheet = read('src/components/contextSheet/context-sheet.css')
    const bubbles = read('src/styles/studio/studio-chat-bubbles.css')
    assert.match(shell, /\.modal-backdrop\s*\{[^}]*z-index:\s*var\(--z-modal\)/s)
    assert.match(sheet, /\.context-sheet-backdrop\s*\{[^}]*z-index:\s*var\(--z-context-sheet\)/s)
    assert.match(
      bubbles,
      /\.modal-backdrop\[data-layer='studio-im-process'\][\s\S]*z-index:\s*var\(--z-modal-studio-im\)/,
    )
  })

  it('defines a single shared context sheet height token', () => {
    assert.match(tokens, /--context-sheet-height:\s*min\(84%,\s*720px\)/)
    const sheet = read('src/components/contextSheet/context-sheet.css')
    const create = read('src/styles/studio/studio-context-sheet-create.css')
    const companion = read('src/styles/studio/studio-agent-companion.css')
    assert.match(
      sheet,
      /\.context-sheet-panel\s*\{[^}]*[\s;{]height:\s*var\(--context-sheet-height\)/s,
    )
    assert.match(create, /[\s;{]height:\s*var\(--context-sheet-height\)/)
    assert.match(companion, /[\s;{]height:\s*var\(--context-sheet-height\)/)
  })

  it('home voice chat new-segment flow subscribes to store and archives via startNewVoiceChatSegment', () => {
    const page = read('src/views/library/HostRootVoiceChatPage.tsx')
    assert.match(page, /subscribeVoiceChat/)
    assert.match(page, /startNewVoiceChatSegment\(\)/)
    assert.match(page, /useSyncExternalStore\(\s*subscribeVoiceChat/)
    const segments = read('src/lib/voiceChat/segments.test.ts')
    assert.match(segments, /startNewVoiceChatSegment\(\), false\)/)
    assert.match(segments, /startNewVoiceChatSegment\(\), true\)/)
    assert.match(segments, /loadVoiceChatMessages\(\), \[\]\)/)
  })

  it('a fresh home chat segment shows greeting + prompts even below older history', () => {
    const page = read('src/views/library/HostRootVoiceChatPage.tsx')
    // Keyed on "no chat text in the current segment", not on an empty list: the
    // creation handoff row or archived history above must not hide the prompts.
    assert.match(page, /currentSegmentBlank[\s\S]*?!messages\.some\(isThreadChatMessage\)/)
    assert.match(page, /showGreeting = currentSegmentBlank && guidance\.greetingKey !== null/)
    assert.match(page, /\{showGreeting && guidance\.greetingKey \? \(/)
    assert.match(page, /homeSuggestionRow\(\{/)
    assert.match(page, /guidance\.prompts/)
    assert.doesNotMatch(
      page,
      /data-testid="host-root-voice-chat-empty"[\s\S]{0,500}guidancePrompts/,
    )
    assert.doesNotMatch(page, /\{messages\.length === 0 \? \(\s*<div\s+className="host-voice-chat-empty/)
  })

  it('forbids duplicate min(70%, 560px) literals outside the token file', () => {
    const literal = /min\(70%,\s*560px\)/
    const tokenPath = join(srcRoot, 'components/contextSheet/context-sheet-tokens.css')
    const dirs = [join(srcRoot, 'styles'), join(srcRoot, 'components')]
    for (const dir of dirs) {
      for (const file of listCssFiles(dir)) {
        if (file === tokenPath) continue
        const text = readFileSync(file, 'utf8')
        assert.doesNotMatch(
          text,
          literal,
          `${file.replace(srcRoot + '/', 'src/')} must use var(--context-sheet-height)`,
        )
      }
    }
  })
})