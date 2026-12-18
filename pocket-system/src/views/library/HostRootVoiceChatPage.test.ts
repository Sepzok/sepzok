import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const root = readFileSync(join(here, './HostRootVoiceChatPage.tsx'), 'utf8')
const voice = readFileSync(join(here, './VoiceChatPage.tsx'), 'utf8')

describe('host chat send failures stay on the page', () => {
  it('host page surfaces talk failures in-thread instead of only in the dock cue', () => {
    assert.match(root, /onFailure: \(next: VoiceChatFailure\) => setFailure\(next\)/)
    assert.match(root, /data-testid="host-root-voice-chat-error"/)
    assert.match(root, /role="alert"/)
    assert.match(root, /retryVoiceChatReply/)
    assert.match(root, /host-root-voice-chat-retry/)
    assert.match(root, /setFailure\(null\)/)
  })

  it('blocks the composer and shows points gate notice when route is none', () => {
    assert.match(root, /useHostVoiceChatRoute/)
    assert.match(root, /routeBlocked/)
    assert.match(root, /PointsGateNotice/)
    assert.match(root, /blocked: routeBlocked/)
    assert.match(root, /if \(routeBlocked\) return/)
    assert.doesNotMatch(root, /onGoDiscover/)
    assert.match(root, /voice-chat-route-fallback-notice/)
    assert.match(root, /aiGuidance\(isLocalChatPinned\(\)\)/)
    assert.match(root, /onGoSettings\?\.\(guide\.page\)/)
    assert.match(root, /t\(guide\.action\)/)
  })

  it('node page disables sending while the chat scope is incomplete', () => {
    assert.match(voice, /busy: busy \|\| !nodeRef/)
  })
})

describe('voice chat labels generated replies', () => {
  it('host page marks assistant bubbles as AI-generated and wires dislike / report to the reply', () => {
    assert.match(root, /host-voice-chat-turn/)
    assert.match(root, /aigc=\{m\.role === 'assistant'\}/)
    assert.doesNotMatch(root, /<AiGeneratedBadge/)
    assert.doesNotMatch(root, /host-voice-chat-aigc-meta/)
    assert.match(root, /m\.role === 'assistant'/)
    assert.match(root, /onHelpful=\{\(\) =>/)
    assert.match(root, /sendReplyHelpful\(\{ reply: m\.content, surface: 'voice' \}\)/)
    assert.match(root, /onDislike=\{\(\) =>\s*requestReplyDislikeFeedback\(/)
    assert.match(root, /onReport=\{\(\) =>\s*requestReplyReportFeedback\(/)
    assert.match(root, /questionBefore\(threadMessages, index\)/)
  })

  it('node page marks assistant bubbles as AI-generated in both lists', () => {
    assert.doesNotMatch(voice, /<AiGeneratedBadge/)
    const aigcProps = voice.match(/aigc=\{/g) ?? []
    assert.equal(aigcProps.length, 2)
    assert.match(voice, /aigc=\{row\.role === 'assistant'\}/)
    assert.match(voice, /aigc=\{m\.role === 'assistant' && m\.kind !== 'status'\}/)
  })
})

describe('host root voice chat scroll and segment labels', () => {
  it('lazy-loads archive slices, sticks to latest, and shows jump-to-latest', () => {
    assert.match(root, /visibleArchiveEndIndex/)
    assert.match(root, /archive\.slice\(archiveFrom, archiveTo\)/)
    assert.match(root, /initialVoiceChatArchiveFrom/)
    assert.match(root, /scrollTopAfterPrepend/)
    assert.match(root, /skipStickRef/)
    assert.match(root, /host-root-voice-chat-jump-latest/)
    assert.match(root, /chat\.scroll\.toLatest/)
    assert.match(root, /shouldStayFollowingOnScroll/)
    assert.match(root, /suggestionRow, trailingNextSteps\.length, promptsExpanded/)
    assert.match(root, /visualViewport/)
    assert.match(root, /labelKind === 'newBelow'/)
    assert.match(root, /formatSegmentTime\(item\.at/)
  })
})

describe('host root voice chat empty guidance', () => {
  it('new-segment empty after history fills one list page without clipping chips', () => {
    const css = readFileSync(
      join(here, '../../styles/library/library-apps-icons.css'),
      'utf8',
    )
    assert.match(root, /host-voice-chat-empty is-after-history/)
    const rule = css.match(
      /\.host-voice-chat-empty\.is-after-history\s*\{[^}]+\}/s,
    )
    assert.ok(rule, 'is-after-history rule present')
    assert.match(rule[0], /min-height:\s*100%/)
    assert.match(rule[0], /flex:\s*1 1 auto/)
    assert.match(rule[0], /justify-content:\s*flex-start/)
    // Stale page-composer clearance; list height already stops above the foot.
    assert.doesNotMatch(rule[0], /84px/)
    assert.doesNotMatch(rule[0], /calc\(100%\s*-\s*84px\)/)
    // Non-shrinking + center clips a tall chip cluster past the bottom edge.
    assert.doesNotMatch(rule[0], /flex:\s*1 0 auto/)
    assert.doesNotMatch(rule[0], /justify-content:\s*center/)
  })

  it('renders greeting and conversational prompt chips that send example asks', () => {
    assert.match(root, /data-testid="host-root-voice-chat-empty"/)
    assert.match(root, /resolveHomeGuidance\(\{/)
    assert.match(root, /t\(guidance\.greetingKey\)/)
    assert.match(root, /library\.chats\.voice\.prompts/)
    assert.match(root, /guidance\.prompts\.map/)
    assert.match(root, /host-root-voice-chat-prompt-\$\{item\.id\}/)
    assert.match(root, /send\(\{\s*text,\s*images:\s*\[\]\s*\}\)/)
    assert.match(root, /sendPrompt\(item\)/)
    assert.doesNotMatch(root, /library\.chats\.voice\.shortcut\./)
    assert.doesNotMatch(root, /library\.chats\.voice\.suggest\./)
    assert.doesNotMatch(root, /library\.chats\.voice\.link\./)
    assert.doesNotMatch(root, /host-voice-chat-empty-links/)
    assert.doesNotMatch(root, /host-root-voice-chat-shortcut-/)
    assert.doesNotMatch(root, /host-root-voice-chat-suggest-/)
    assert.doesNotMatch(root, /run:\s*onCreateApp/)
    assert.doesNotMatch(root, /run:\s*onManageApps/)
    assert.doesNotMatch(root, /onGoSettings\('points-manage'\)/)
    assert.doesNotMatch(root, /onManageApps/)
    assert.doesNotMatch(root, /onCreateApp/)
    assert.doesNotMatch(
      root,
      /messages\.length === 0[\s\S]{0,400}library\.chats\.voice\.threadEmpty/,
    )
    // No usable route: guidance is hidden (foot notice guides), not shown disabled.
    // Greeting stays in a blank segment. Asks and follow-ups share one composer row.
    assert.match(root, /homeSuggestionRow\(\{/)
    assert.doesNotMatch(root, /segmentBlank:\s*currentSegmentBlank/)
    assert.match(
      root,
      /showGreeting = currentSegmentBlank && guidance\.greetingKey !== null/,
    )
    assert.match(root, /data-testid="host-root-voice-chat-prompts"/)
    assert.match(root, /is-above-composer/)
    assert.match(
      root,
      /'host-voice-chat-empty-suggestions is-above-composer is-compact-row'/,
    )
    assert.match(
      root,
      /'host-voice-chat-empty-suggestions is-above-composer is-compact-row is-expanded'/,
    )
    assert.doesNotMatch(root, /is-horizontal-scroll/)
    assert.match(root, /HOME_VOICE_GUIDANCE_CHIP_VISIBLE/)
    assert.match(root, /host-root-voice-chat-prompts-more/)
    assert.match(root, /HostVoiceChatCreateContextBar/)
    assert.match(root, /HostVoiceChatHandoffCard/)
    assert.match(root, /resolveHostVoiceCreateContext/)
    assert.match(root, /aigc=\{m\.role === 'assistant'\}/)
    // User bubbles must not be wrapped in an extra bare div (breaks flex-end alignment).
    assert.doesNotMatch(root, /return <div key=\{m\.id\}>\{bubble\}<\/div>/)
    // Pinned context bar renders outside the scrolling thread wrapper so bubbles never peek behind it.
    assert.ok(
      root.indexOf('<HostVoiceChatCreateContextBar') <
        root.indexOf('className="host-chat-thread-scroll-wrap"'),
      'create context bar must sit above the scroll wrap',
    )
    const surfaceCss = readFileSync(
      join(here, '../../components/host-voice-chat-surface.css'),
      'utf8',
    )
    const libShellCss = readFileSync(
      join(here, '../../styles/library/library-store-shell.css'),
      'utf8',
    )
    const studioCreateCss = readFileSync(
      join(here, '../../styles/studio/studio-context-sheet-create.css'),
      'utf8',
    )
    // 首页对话浮层的底板是玻璃（ContextSheetShell 读 --glass-sheet-*），内容层不再自带不透明底。
    const sheetCss = readFileSync(
      join(here, '../../components/contextSheet/context-sheet.css'),
      'utf8',
    )
    assert.match(sheetCss, /\.context-sheet-panel\s*\{[^}]*--glass-sheet-bg/)
    assert.doesNotMatch(
      surfaceCss.replace(/\.host-voice-chat-surface:not\(\.host-root-voice-chat-sheet\)\s*\{[^}]*\}/, ''),
      /--chat-sheet-bg/,
    )
    const chatCss = readFileSync(join(here, '../../styles/chat.css'), 'utf8')
    assert.match(chatCss, /\.ai-generated-badge\.ai-generated-badge--subtle\s*\{/)
    assert.match(chatCss, /\.ai-generated-badge-sparkle\s*\{/)
    assert.match(libShellCss, /\.context-sheet-panel\.library-assistant-panel[\s\S]*?--chat-sheet-bg/)
    assert.match(studioCreateCss, /\.studio-create-sheet\.base-chat-create[\s\S]*?--glass-sheet-bg/)
    assert.match(
      root,
      /className="host-voice-chat-empty-suggestions is-above-composer is-sentence"/,
    )
    assert.match(root, /suggestionRow === 'guidance' \? guidancePrompts\(\)/)
    assert.match(root, /suggestionRow === 'nextSteps'/)
    assert.match(root, /data-testid="host-root-voice-chat-next-steps"/)
    assert.doesNotMatch(root, /is-next-steps/)
    assert.doesNotMatch(root, /guidancePrompts\(false\)/)
    assert.doesNotMatch(
      root,
      /data-testid="host-root-voice-chat-empty"[\s\S]{0,500}guidancePrompts/,
    )
    // Tapping an ask while scrolled up still follows the new turn.
    assert.match(root, /followingRef\.current = true[\s\S]{0,160}talkVoiceChat\(/)
    assert.doesNotMatch(
      root,
      /host-root-voice-chat-prompt-[\s\S]{0,120}disabled=\{busy \|\| routeBlocked\}/,
    )
    assert.match(root, /host-root-voice-chat-foot/)
    // Foot growth (wrapped suggestion chips) re-pins the list while following.
    assert.match(root, /ResizeObserver/)
    assert.match(
      root,
      /ResizeObserver[\s\S]{0,400}followingRef\.current[\s\S]{0,200}scrollToLatest/,
    )
  })

  it('offers a last-used-app prompt that enters the edit conversation', () => {
    const app = readFileSync(join(here, '../../App.tsx'), 'utf8')
    const sheet = readFileSync(
      join(here, '../../components/HostChatContextSheet.tsx'),
      'utf8',
    )
    // Same MRU the app switcher uses; the chip opens that app's edit conversation.
    assert.match(app, /lastApp=\{recentAppsForBar\[0\] \?\? null\}/)
    assert.match(sheet, /lastApp=\{lastApp\}/)
    assert.doesNotMatch(app, /onManageApps=\{\(\) => enterHomeManage/)
    assert.doesNotMatch(app, /onCreateApp=\{\(\) => beginNewAppStudio/)
    assert.doesNotMatch(sheet, /onManageApps/)
    assert.doesNotMatch(sheet, /onCreateApp/)
    assert.match(sheet, /launcherAppCount=\{launcherAppCount\}/)
    assert.match(root, /lastAppId: lastApp\?\.id/)
    assert.match(root, /lastAppName: lastApp\?\.name/)
    // Required prop: a forgotten caller must fail tsc, not show newcomer guidance.
    assert.match(root, /launcherAppCount: number/)
    assert.doesNotMatch(root, /launcherAppCount\s*=\s*0/)
    assert.match(sheet, /launcherAppCount: number/)
    // Handoff rows still open creation; empty chips must not.
    assert.match(root, /onOpenCreate\(appId\)/)
    assert.doesNotMatch(
      root,
      /guidance\.prompts\.map[\s\S]{0,800}onOpenCreate/,
    )
  })
})
