import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import {
  clearHostChatDraft,
  readHostChatDraft,
  setHostChatDraft,
} from './hostChatDraft.ts'
import { readAppSource } from '../../../scripts/lib/read-app-source.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const srcRoot = join(here, '../..')

const NO_COMPOSER_PATHS = [
  'components/HomeChatDock.tsx',
  'views/library/HostRootVoiceChatPage.tsx',
  'views/library/VoiceChatPage.tsx',
  'components/HomeHoldUnderlay.tsx',
]

describe('root host chat composer guards', () => {
  it('chat pages and home dock do not render HostChatComposer', () => {
    for (const rel of NO_COMPOSER_PATHS) {
      const text = readFileSync(join(srcRoot, rel), 'utf8')
      assert.doesNotMatch(text, /<HostChatComposer[\s>]/)
    }
    assert.match(
      readFileSync(join(srcRoot, 'components/RootHostChatComposer.tsx'), 'utf8'),
      /<HostChatComposer[\s>]/,
    )
  })

  it('no homeChatInputMode or sepzok.home.chatInputMode in src', () => {
    for (const rel of [
      ...NO_COMPOSER_PATHS,
      'components/RootHostChatComposer.tsx',
      'App.tsx',
    ]) {
      const text = readFileSync(join(srcRoot, rel), 'utf8')
      assert.doesNotMatch(text, /homeChatInputMode/)
      assert.doesNotMatch(text, /sepzok\.home\.chatInputMode/)
    }
  })

  it('draft survives expand simulation and clears on send', () => {
    clearHostChatDraft()
    setHostChatDraft('typed on home')
    assert.equal(readHostChatDraft(), 'typed on home')
    clearHostChatDraft()
    assert.equal(readHostChatDraft(), '')
  })

  it('RootHostChatComposer opens chat on focus, not before', () => {
    const root = readFileSync(
      join(srcRoot, 'components/RootHostChatComposer.tsx'),
      'utf8',
    )
    assert.match(root, /onComposerFocus/)
    assert.match(root, /onOpenVoiceChat\(\)/)
    assert.doesNotMatch(root, /setTimeout[\s\S]{0,200}\.focus\(/)
    assert.doesNotMatch(root, /requestAnimationFrame[\s\S]{0,200}\.focus\(/)
  })

  it('home-strip without dock slot stays hidden (search open / unmounted)', () => {
    const root = readFileSync(
      join(srcRoot, 'components/RootHostChatComposer.tsx'),
      'utf8',
    )
    assert.match(root, /homeStripMissingSlot = !inSheet && homeStrip && !slot/)
    assert.match(root, /hidden \|\| homeStripMissingSlot/)
  })

  it('home-strip send opens conversation and queues until bridge mounts', () => {
    const root = readFileSync(
      join(srcRoot, 'components/RootHostChatComposer.tsx'),
      'utf8',
    )
    const onSend = root.slice(root.indexOf('const onSend = useCallback'))
    assert.match(onSend, /homeStrip \|\| !bridge/)
    assert.match(onSend, /onOpenVoiceChat\(\)/)
    assert.match(onSend, /queueHostChatPendingSend\(payload\)/)
    // Silent no-op send on home is the bug: must not only optional-chain bridge.
    assert.doesNotMatch(
      onSend.slice(0, onSend.indexOf('onComposerFocus')),
      /^\s*bridge\?\.send\(payload\)\s*$/m,
    )
  })


  it('blurs textarea when hold enters voice', () => {
    const root = readFileSync(
      join(srcRoot, 'components/RootHostChatComposer.tsx'),
      'utf8',
    )
    assert.match(root, /holdUi\.phase/)
    assert.match(root, /voice_armed/)
    assert.match(root, /\.blur\(\)/)
  })

  it('App mounts RootHostChatComposer outside routed pages', () => {
    const app = readAppSource()
    assert.match(app, /RootHostChatComposer/)
    assert.match(app, /HostChatContextSheet/)
    assert.match(app, /publishRootHostChatSurface/)
  })

  it('home-strip hides while host chat sheet is open', () => {
    const root = readFileSync(
      join(srcRoot, 'components/RootHostChatComposer.tsx'),
      'utf8',
    )
    assert.match(root, /hostChatSheetOpen/)
    assert.match(root, /libraryAssistantOpen \|\|\s*hostChatSheetOpen/)
  })

  it('the conversation composer lives in the sheet foot, never under the sheet backdrop', () => {
    const root = readFileSync(
      join(srcRoot, 'components/RootHostChatComposer.tsx'),
      'utf8',
    )
    const sheet = readFileSync(
      join(srcRoot, 'components/HostChatContextSheet.tsx'),
      'utf8',
    )
    // The global instance paints only the home strip; a fixed conversation bar
    // would sit at z-60, beneath the z-70 sheet backdrop, and never be seen.
    assert.match(root, /surface !== 'home-strip'/)
    assert.doesNotMatch(root, /root-host-chat--conversation/)
    assert.match(sheet, /<RootHostChatComposer[\s\S]*?placement="sheet"/)
  })

  it('sheet mode does not fake clearance with a page foot spacer under the thread', () => {
    const page = readFileSync(
      join(srcRoot, 'views/library/HostRootVoiceChatPage.tsx'),
      'utf8',
    )
    // Composer is in ContextSheet foot; spacer is only for full-page chrome.
    assert.match(page, /presentation === 'sheet' \? null/)
    assert.match(page, /root-host-chat-foot-spacer/)
    const css = readFileSync(
      join(srcRoot, 'components/host-chat-context-sheet.css'),
      'utf8',
    )
    assert.match(
      css,
      /\.host-chat-context-sheet\s+\.context-sheet-body\s*\{[^}]*overflow:\s*hidden/s,
    )
  })
  it('sheet chrome is portaled into slots, never lifted through parent state', () => {
    const sheet = readFileSync(
      join(srcRoot, 'components/HostChatContextSheet.tsx'),
      'utf8',
    )
    const page = readFileSync(
      join(srcRoot, 'views/library/HostRootVoiceChatPage.tsx'),
      'utf8',
    )
    // Lifting fresh JSX from a child effect into parent state re-rendered the
    // sheet (and its composer) in a tight loop.
    assert.doesNotMatch(sheet, /onSheetChrome|setSheetChrome/)
    assert.doesNotMatch(page, /onSheetChrome/)
    assert.match(page, /createPortal\(footNode, sheetSlots\.foot\)/)
  })
})