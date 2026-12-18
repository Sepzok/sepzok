import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, it } from 'node:test'

const here = dirname(fileURLToPath(import.meta.url))
const root = join(here, '../../..')

function read(rel: string): string {
  return readFileSync(join(root, rel), 'utf8')
}

describe('ContextSheet shared shell contract', () => {
  it('exports shell + foot tabs from contextSheet index', () => {
    const index = read('src/components/contextSheet/index.ts')
    assert.match(index, /ContextSheetShell/)
    assert.match(index, /ContextSheetFootTabs/)
    assert.doesNotMatch(index, /ContextSheetSegment/)
  })

  it('shell is a single-layer backdrop + panel without head segment switch', () => {
    const shell = read('src/components/contextSheet/ContextSheetShell.tsx')
    assert.match(shell, /context-sheet-backdrop/)
    assert.match(shell, /context-sheet-panel/)
    assert.match(shell, /context-sheet-body/)
    assert.match(shell, /context-sheet-foot/)
    assert.doesNotMatch(shell, /ContextSheetSegment/)
    assert.doesNotMatch(shell, /segments\?/)
    assert.match(shell, /onDismiss/)
    assert.doesNotMatch(shell, /sepzok-companion-page-modal/)
  })

  it('shell portals to document.body so fixed layout escapes pager transforms', () => {
    const shell = read('src/components/contextSheet/ContextSheetShell.tsx')
    assert.match(shell, /createPortal/)
    assert.match(shell, /document\.body/)
    // In-tree mount alone cannot fix organize assistant on shell-pager-track.
    assert.doesNotMatch(
      shell,
      /return \(\s*<div\s+className="context-sheet-backdrop"/,
    )
  })

  it('shell registers system back so AI organize and host chat dismiss without exiting host', () => {
    const shell = read('src/components/contextSheet/ContextSheetShell.tsx')
    assert.match(shell, /pushOverlayBack/)
    assert.match(
      shell,
      /pushOverlayBack\(\(\) => \{\s*onDismissRef\.current\(\)\s*return true/,
    )
    // Callers must not double-register; shell is the only source.
    const hostChat = read('src/components/HostChatContextSheet.tsx')
    const companion = read('src/components/CompanionFaceSheet.tsx')
    const homeCustomize = read('src/home-customize/HomeCustomizeSheet.tsx')
    assert.doesNotMatch(hostChat, /pushOverlayBack/)
    assert.doesNotMatch(companion, /pushOverlayBack/)
    assert.doesNotMatch(homeCustomize, /pushOverlayBack/)
    assert.match(companion, /ContextSheetShell/)
    assert.match(homeCustomize, /CompanionFaceSheet/)
  })

  it('home customization switches faces with the foot command keys, not head segments', () => {
    const sheet = read('src/components/CompanionFaceSheet.tsx')
    assert.match(sheet, /AgentCompanionCommandStrip placement="foot"/)
    // Command strip above page foot so the composer is the bottom edge.
    const footBlock = sheet.slice(sheet.indexOf('foot={'))
    const stripAt = footBlock.indexOf('AgentCompanionCommandStrip')
    const pageFootAt = footBlock.indexOf('{foot}')
    assert.ok(stripAt >= 0 && pageFootAt >= 0, 'foot must include strip and page foot')
    assert.ok(
      stripAt < pageFootAt,
      'AgentCompanionCommandStrip must render above the page foot composer',
    )
    assert.doesNotMatch(sheet, /segments=\{/)
    assert.doesNotMatch(sheet, /ContextSheetSegment/)
  })

  it('CSS peeks the scene via top padding and foot tabs match create foot chrome', () => {
    const css = read('src/components/contextSheet/context-sheet.css')
    assert.match(css, /\.context-sheet-backdrop\s*\{[^}]*padding-top:/s)
    assert.match(
      css,
      /\.context-sheet-panel\s*\{[^}]*[\s;{]height:\s*var\(--context-sheet-height\)/s,
    )
    assert.match(css, /--context-sheet-head/)
    assert.match(css, /--context-sheet-foot/)
    assert.match(css, /\.context-sheet-foot-tabs/)
    assert.doesNotMatch(css, /\.context-sheet-segment/)
  })

  it('host and library chat sheets use one scrollport (body hidden, thread scrolls)', () => {
    const host = read('src/components/host-chat-context-sheet.css')
    const library = read('src/styles/library/library-store-shell.css')
    assert.match(
      host,
      /\.host-chat-context-sheet\s+\.context-sheet-body\s*\{[^}]*overflow:\s*hidden/s,
    )
    assert.match(host, /\.host-chat-context-sheet\s+\.voice-chat-sheet/)
    assert.match(
      host,
      /\.host-chat-context-sheet\s+\.host-chat-thread-list\s*\{[^}]*scroll-padding-bottom:\s*max\(16px,\s*var\(--context-sheet-foot/s,
    )
    assert.match(
      library,
      /\.library-assistant-panel\s+\.context-sheet-body\s*\{[^}]*overflow:\s*hidden/s,
    )
    // Thin path: padding alone without hiding body scroll.
    assert.doesNotMatch(
      host,
      /\.host-chat-context-sheet\s+\.context-sheet-body\s*\{[^}]*overflow:\s*auto/s,
    )
  })

  it('floor rule describes scene base + tabbed sheet, not plan-under-chat stack', () => {
    const rule = read('.cursor/rules/studio-create-plan-floor.mdc')
    assert.match(rule, /场景底座|scene/i)
    assert.match(rule, /同一层 sheet|单层 ContextSheet|单层 sheet/)
    assert.match(rule, /对话.*基础|tier:\s*'tab'/)
    assert.match(rule, /五键塞回底栏|步骤行/)
    assert.doesNotMatch(rule, /顶栏分段/)
    assert.doesNotMatch(rule, /计划底座，对话\/预览整盖/)
  })
})