import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, it } from 'node:test'
import { readLibraryCss } from '../../../scripts/lib/read-styles-source.mjs'
import { LIBRARY_ASSISTANT_SYSTEM_PROMPT } from './prompt.ts'
import {
  HOME_CUSTOMIZE_COMMAND_IDS,
  HOME_CUSTOMIZE_PAGE,
} from '../homeCustomize/ids.ts'

const here = dirname(fileURLToPath(import.meta.url))
const root = join(here, '../../..')
const read = (rel: string) => readFileSync(join(root, rel), 'utf8')

describe('library assistant panel layout contract', () => {
  it('shows the active companion stage in a ContextSheetShell; the faces are registered pages', () => {
    const sheet = read('src/components/CompanionFaceSheet.tsx')
    assert.match(sheet, /ContextSheetShell/)
    assert.match(sheet, /AgentCompanionCommandStrip/)
    assert.match(sheet, /getCompanionPageBody/)
    assert.match(sheet, /getCompanionPageFoot/)
    assert.doesNotMatch(sheet, /segments=\{/)
    assert.doesNotMatch(sheet, /ContextSheetSegment/)
    const activate = read('src/home-customize/activate.tsx')
    assert.match(activate, /registerCompanionPageBody\(HOME_CUSTOMIZE_PAGE\.chat/)
    assert.match(activate, /registerCompanionPageBody\(HOME_CUSTOMIZE_PAGE\.plan/)
    assert.match(activate, /registerCompanionPageFoot\(HOME_CUSTOMIZE_PAGE\.chat/)
    assert.match(activate, /registerCompanionPageFoot\(HOME_CUSTOMIZE_PAGE\.plan/)
    assert.match(activate, /face: 'peer'/)
    assert.match(activate, /library\.chats\.voice/)
    assert.match(activate, /studio\.createIm\.plan/)
    assert.doesNotMatch(activate, /has-plan/)
    // The foot keys come from the stage's own command ids, one source.
    assert.deepEqual([...HOME_CUSTOMIZE_COMMAND_IDS], [
      'home-customize-open-chat',
      'home-customize-open-plan',
    ])
  })

  it('pins plan actions in the plan foot, outside the scrollable plan list', () => {
    const pages = read('src/home-customize/pages.tsx')
    const face = pages.slice(
      pages.indexOf('export function HomeCustomizePlanFace'),
      pages.indexOf('function Notices'),
    )
    assert.doesNotMatch(face, /library-assistant-plan-actions/)
    const foot = pages.slice(pages.indexOf('export function HomeCustomizePlanFoot'))
    assert.match(foot, /library-assistant-plan-actions/)
    assert.match(foot, /<Notices \/>/)
  })

  it('organize chat foot uses HostChatComposer, not a second compose row', () => {
    const pages = read('src/home-customize/pages.tsx')
    const foot = pages.slice(pages.indexOf('export function HomeCustomizeChatFoot'))
    assert.match(foot, /HostChatComposer/)
    assert.match(foot, /root-host-chat--sheet/)
    assert.match(foot, /sendHomeCustomizeMessage/)
    assert.match(foot, /onOpenSpeechSettings/)
    assert.doesNotMatch(foot, /LibraryComposeRow/)
    assert.doesNotMatch(pages, /from '\.\.\/components\/LibraryComposeRow'/)
  })

  it('a new plan brings the sheet to the plan face; no 28% chat crush', () => {
    const session = read('src/lib/homeCustomize/session.ts')
    assert.match(
      session,
      /face: next\.mutations\.length > 0 \? 'plan' : 'chat'/,
    )
    const activate = read('src/home-customize/activate.tsx')
    assert.match(
      activate,
      /plan && s\.face === 'plan' \? HOME_CUSTOMIZE_PAGE\.plan : HOME_CUSTOMIZE_PAGE\.chat/,
    )
    // A face key moves the session's face; the sheet does not fight it.
    assert.match(activate, /if \(face\) setHomeCustomizeFace\(face\)/)
    const css = readLibraryCss()
    assert.doesNotMatch(
      css,
      /\.library-assistant-panel\.has-plan\s+\.library-assistant-chat\s*\{[^}]*max-height:\s*28%/s,
    )
    assert.doesNotMatch(css, /\.has-plan/)
    assert.match(
      css,
      /\.library-assistant-plan-list\s*\{[^}]*overflow:\s*auto/s,
    )
    assert.match(
      css,
      /\.library-assistant-plan-actions\s*\{[^}]*flex-shrink:\s*0/s,
    )
    assert.match(
      css,
      /\.library-assistant-compose\s*\{[^}]*flex-shrink:\s*0/s,
    )
    assert.doesNotMatch(
      css,
      /\.library-assistant-plan\s*\{[^}]*overflow:\s*auto[^}]*\}/s,
    )
    assert.match(read('src/home-customize/pages.tsx'), /library-assistant-face/)
  })

  it('skips long assistant essay once a plan exists (same turn and later)', () => {
    const run = readFileSync(join(root, 'src/lib/libraryAssistant/run.ts'), 'utf8')
    assert.match(run, /proposedThisTurn/)
    assert.match(
      run,
      /if\s*\(\s*content\s*&&\s*!plan\s*\)\s*\{\s*onEvent\?\.\(\s*\{\s*type:\s*'assistant'/,
    )
    assert.match(
      run,
      /if\s*\(\s*!proposedThisTurn\s*&&\s*content\s*&&\s*!plan\s*\)\s*\{\s*onEvent\?\.\(\s*\{\s*type:\s*'assistant'/,
    )
    assert.match(
      run,
      /text:\s*t\('library\.assistant\.status\.planReady'\)/,
    )
  })

  it('quick paths do not re-append assistantText after onEvent', () => {
    const session = read('src/lib/homeCustomize/session.ts')
    assert.match(session, /runQuickClassify/)
    assert.match(session, /runQuickOneshotDetect/)
    assert.doesNotMatch(
      session,
      /else if \(result\.assistantText\)[\s\S]{0,120}setLines/,
    )
  })

  it('prompt forbids internal field names in user-visible copy', () => {
    assert.match(LIBRARY_ASSISTANT_SYSTEM_PROMPT, /openCount/)
    assert.match(LIBRARY_ASSISTANT_SYSTEM_PROMPT, /lastOpenedAt/)
    assert.match(LIBRARY_ASSISTANT_SYSTEM_PROMPT, /禁止/)
    assert.match(LIBRARY_ASSISTANT_SYSTEM_PROMPT, /最多两句/)
  })

  it('assistant sheet stacks above the home-strip composer', () => {
    const tokensCss = readFileSync(
      join(root, 'src/components/contextSheet/context-sheet-tokens.css'),
      'utf8',
    )
    const rootCss = readFileSync(
      join(root, 'src/components/root-host-chat-composer.css'),
      'utf8',
    )
    const assistantZ = tokensCss.match(/--z-context-sheet:\s*(\d+)/)
    const homeZ = rootCss.match(/\.root-host-chat\s*\{[^}]*z-index:\s*(\d+)/s)
    assert.ok(assistantZ && homeZ, 'both z-index declarations required')
    assert.ok(
      Number(assistantZ[1]) > Number(homeZ[1]),
      `context-sheet z-index ${assistantZ[1]} must exceed root-host-chat ${homeZ[1]}`,
    )
    const css = readLibraryCss()
    assert.match(css, /\.library-assistant-chat\.is-empty\s*\{[^}]*flex:\s*0 0 auto/s)
  })

  it('hides home-strip while the organize assistant overlay is open', () => {
    const session = read('src/lib/homeCustomize/session.ts')
    const rootComposer = readFileSync(
      join(root, 'src/components/RootHostChatComposer.tsx'),
      'utf8',
    )
    assert.match(session, /publishLibraryAssistantOverlay\(true\)/)
    assert.match(session, /publishLibraryAssistantOverlay\(false\)/)
    assert.match(rootComposer, /libraryAssistantOpen/)
    assert.match(
      rootComposer,
      /surface === 'home-strip' &&[\s\S]{0,80}libraryAssistantOpen/,
    )
  })

  it('exports stable page ids for the two faces', () => {
    assert.equal(HOME_CUSTOMIZE_PAGE.chat, 'home-customize-chat')
    assert.equal(HOME_CUSTOMIZE_PAGE.plan, 'home-customize-plan')
  })
})