import { readStudioCss, readStudioViewSource } from '../../../scripts/lib/read-studio-source.mjs'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const transcript = readFileSync(join(here, 'StudioImTranscript.tsx'), 'utf8')
const liveSrc = readFileSync(join(here, 'StudioImProcessLive.tsx'), 'utf8')
const css = readStudioCss()
const chatCss = readFileSync(join(here, '../../styles/chat.css'), 'utf8')
const modal = readFileSync(join(here, '../../components/HostModalBackdrop.tsx'), 'utf8')
const dialog = readFileSync(join(here, '../../components/Modal.tsx'), 'utf8')
const view = readStudioViewSource()

describe('StudioImTranscript process detail', () => {
  it('expands a running process on the transcript and keeps finished logs in a modal', () => {
    assert.match(transcript, /<Modal/)
    assert.match(transcript, /openProcessId/)
    assert.match(transcript, /aria-haspopup="dialog"/)
    assert.match(transcript, /studio-im-process-modal/)
    assert.match(transcript, /ProcessMessageList/)
    assert.match(transcript, /create-inline-process/)
    assert.match(transcript, /running && canOpen/)
    assert.match(transcript, /is-inline/)
    assert.match(transcript, /chrome\.common\.close/)
    const openIcon = liveSrc.slice(liveSrc.indexOf('export function ProcessOpenIcon'))
    assert.match(openIcon, /<path d="M21 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h6" \/>/)
    assert.match(openIcon, /<path d="m21 3-9 9" \/>/)
    assert.match(openIcon, /<path d="M15 3h6v6" \/>/)
    assert.doesNotMatch(openIcon, /M4 10h16/)
    assert.doesNotMatch(openIcon, /M6 9l6 6 6-6/)
    assert.doesNotMatch(openIcon, /M9 6l6 6-6 6/)
    assert.doesNotMatch(transcript, /openIds/)
    assert.match(
      transcript,
      /className="studio-im-process-head studio-im-process-summary"\s+aria-haspopup="dialog"/,
    )
    assert.doesNotMatch(transcript, /studio-im-chevron/)
    assert.doesNotMatch(transcript, /M6 9l6 6 6-6/)
    assert.doesNotMatch(transcript, /M9 6l6 6-6 6/)
  })

  it('opens attached process from the wrap-up chat icon', () => {
    assert.match(transcript, /findImProcess/)
    assert.match(transcript, /has-attached-process/)
    assert.match(transcript, /studio-im-chat-process/)
    assert.match(
      transcript,
      /className="studio-im-toggle studio-im-chat-process"\s+aria-haspopup="dialog"/,
    )
    assert.match(transcript, /row\.process \? \(/)
    assert.match(transcript, /findImProcess\(rows, openProcessId\)/)
    const attached =
      css.match(
        /\.studio-im-transcript \.bubble\.has-attached-process\s*\{[\s\S]*?\}/,
      )?.[0] ?? ''
    assert.match(attached, /display:\s*grid/)
    assert.match(attached, /grid-template-columns:\s*minmax\(0,\s*1fr\)\s+auto/)
    assert.match(attached, /align-items:\s*start/)
    assert.doesNotMatch(attached, /align-items:\s*center/)
    const chatToggle =
      css.match(
        /\.studio-im-transcript \.bubble\.has-attached-process \.studio-im-chat-process\s*\{[\s\S]*?\}/,
      )?.[0] ?? ''
    assert.match(chatToggle, /grid-column:\s*2/)
    assert.match(chatToggle, /grid-row:\s*1/)
    assert.match(chatToggle, /align-self:\s*start/)
  })

  it('pins the process open control so it does not follow the lead ellipsis', () => {
    const head =
      css.match(/\.studio-im-process-head\s*\{[\s\S]*?\}/)?.[0] ?? ''
    const lead =
      css.match(/\.studio-im-process-lead\s*\{[\s\S]*?\}/)?.[0] ?? ''
    const toggle =
      css.match(/\.studio-im-toggle\s*\{[\s\S]*?\}/)?.[0] ?? ''
    assert.match(head, /display:\s*grid/)
    assert.match(head, /grid-template-columns:\s*minmax\(0,\s*1fr\)\s+auto/)
    assert.match(head, /width:\s*100%/)
    assert.match(head, /min-width:\s*0/)
    assert.match(head, /align-items:\s*start/)
    assert.doesNotMatch(head, /align-items:\s*center/)
    assert.doesNotMatch(head, /width:\s*auto/)
    assert.match(lead, /overflow:\s*hidden/)
    assert.match(lead, /text-overflow:\s*ellipsis/)
    assert.match(lead, /white-space:\s*nowrap/)
    assert.match(lead, /min-width:\s*0/)
    assert.doesNotMatch(lead, /flex-wrap:\s*wrap/)
    assert.doesNotMatch(lead, /display:\s*flex/)
    assert.match(toggle, /grid-column:\s*2/)
    assert.match(toggle, /grid-row:\s*1/)
    assert.match(toggle, /align-self:\s*start/)
    assert.match(toggle, /justify-self:\s*end/)
    assert.match(
      transcript,
      /<span className="studio-im-toggle" aria-hidden>/,
    )
  })

  it('folds long process-modal messages in place', () => {
    const start = transcript.indexOf('function ProcessMessageList')
    const list = transcript.slice(
      start,
      transcript.indexOf('export function StudioImTranscript'),
    )
    assert.match(list, /processMessageFold/)
    assert.match(list, /expandedIds/)
    assert.match(list, /studio-im-process-msg-toggle/)
    assert.match(list, /studio\.createIm\.expandMessage/)
    assert.match(list, /studio\.createIm\.collapseMessage/)
    assert.match(list, /aria-expanded=\{expanded\}/)
    assert.match(list, /fold\.needsFold && !expanded/)
    assert.match(list, /fold\.clampClass/)
    assert.match(list, /event\.stopPropagation/)
    assert.doesNotMatch(list, /onOpenMessageDetail/)
    assert.doesNotMatch(list, /<Modal/)
    assert.doesNotMatch(list, /<div className="bubble-body">\{m\.content\}<\/div>/)
    assert.match(
      css,
      /\.studio-im-process-modal \.studio-im-process-msg \{[\s\S]*?grid-template-columns:\s*1fr auto/,
    )
    assert.match(
      css,
      /\.studio-im-process-msg-toggle \{[\s\S]*?grid-column:\s*2[\s\S]*?align-self:\s*start[\s\S]*?min-height:\s*44px/,
    )
  })

  it('shows write_file and edit_file failures on the process row', () => {
    const start = transcript.indexOf("if (row.type === 'process')")
    const block = transcript.slice(start, transcript.indexOf('const m = row.message'))
    assert.match(block, /row\.errorDetail/)
    assert.match(block, /StudioErrorDetailFold/)
    assert.match(block, /detail=\{row\.errorDetail\}/)
    assert.match(block, /onSendErrorDetail/)
  })

  it('shows tool failure args inside the process modal', () => {
    const start = transcript.indexOf('function ProcessMessageList')
    const list = transcript.slice(
      start,
      transcript.indexOf('export function StudioImTranscript'),
    )
    assert.match(list, /toolFailureDetail/)
    assert.match(list, /StudioErrorDetailFold/)
    assert.match(list, /speakDialogDisplay\(m\.content/)
    assert.match(list, /isOffLocaleUserSpeak\(m\.content\)/)
    assert.match(list, /m\.kind === 'assistant'/)
    assert.match(list, /\{dialogText\}/)
    assert.match(list, /soft=\{m\.content\}/)
    assert.match(list, /detail=\{failDetail\}/)
    assert.match(list, /onSendOfficial/)
    assert.match(list, /onSendErrorDetail/)
  })

  it('shows expandable update_create_plan detail inside the process modal', () => {
    const start = transcript.indexOf('function ProcessMessageList')
    const list = transcript.slice(
      start,
      transcript.indexOf('export function StudioImTranscript'),
    )
    assert.match(list, /createPlanToolDetail/)
    assert.match(list, /planDetail/)
    assert.match(list, /studio\.createIm\.planUpdateDetail/)
    assert.match(list, /detail=\{planDetail\}/)
  })

  it('sticks the open process to the latest line unless the reader left that scroller', () => {
    const start = transcript.indexOf('function ProcessMessageList')
    const list = transcript.slice(
      start,
      transcript.indexOf('export function StudioImTranscript'),
    )
    assert.match(list, /scrollRunningProcess/)
    assert.match(list, /isNearScrollBottom/)
    assert.match(list, /followInlineRef/)
    assert.match(list, /followOuterRef/)
    assert.match(list, /useLayoutEffect/)
    assert.match(list, /followInlineRef\.current = isNearScrollBottom\(inline\)/)
    assert.match(list, /followOuterRef\.current = isNearScrollBottom\(outer\)/)
    assert.match(list, /INLINE_PROCESS_SCROLL_SELECTOR/)
    assert.match(list, /PROCESS_MODAL_SCROLL_PARENT_SELECTOR/)
    assert.match(list, /inline: followInlineRef\.current/)
    assert.match(list, /outer: followOuterRef\.current/)
    assert.doesNotMatch(list, /if \(!followRef\.current\) return/)
    assert.doesNotMatch(list, /scrollIntoView/)
    assert.doesNotMatch(list, /scrollChatToLatest\(/)
    assert.doesNotMatch(list, /last\?\.content\.length/)
  })

  it('keeps a live wait line at the bottom of an open running process', () => {
    const start = transcript.indexOf('function ProcessMessageList')
    const list = transcript.slice(
      start,
      transcript.indexOf('export function StudioImTranscript'),
    )
    assert.match(list, /running\?: boolean/)
    assert.match(list, /lastLine\?: string/)
    assert.match(list, /ProcessModalLiveTail/)
    assert.doesNotMatch(list, /sessionMessages/)
    assert.doesNotMatch(list, /liveText\?: string/)
    assert.doesNotMatch(list, /processLiveThinkingMessage/)
    assert.doesNotMatch(list, /write_file/)
    const modal = transcript.slice(
      transcript.indexOf('{openProcess ? ('),
    )
    assert.match(modal, /running=\{openProcess\.status === 'running'\}/)
    assert.match(modal, /lastLine=\{openProcess\.lastLine\}/)
    assert.doesNotMatch(modal, /sessionMessages=\{messages\}/)
    assert.doesNotMatch(modal, /processRunningLiveText\(openProcess\.lastLine/)
    assert.match(
      css,
      /\.studio-im-process-modal \.studio-im-live \{[\s\S]*?margin-top:\s*0\.5rem/,
    )
  })

  it('puts the running latest line in a live strip fused with the dots', () => {
    assert.match(liveSrc, /function ProcessLiveLine/)
    assert.match(liveSrc, /useStudioLlmLive/)
    assert.match(liveSrc, /function ProcessRunningLive/)
    assert.match(
      liveSrc,
      /processStalledRunningLiveText\(\{/,
    )
    assert.match(liveSrc, /LIVE_WAIT_STALL_MS/)
    assert.match(liveSrc, /processLiveActivityKey/)
    assert.match(liveSrc, /processWaitLeadVisible/)
    assert.match(liveSrc, /function ProcessRunningStack/)
    assert.match(liveSrc, /studio\.hud\.plain\.thinking/)
    assert.doesNotMatch(liveSrc, /tip=\{waitFiller\}/)
    assert.match(
      transcript,
      /running \? \(\s*<ProcessRunningStack/,
    )
    assert.doesNotMatch(
      transcript,
      /<ProcessRunningStack[\s\S]*?messages=\{messages\}/,
    )
    assert.doesNotMatch(
      transcript,
      /{running \? <ProcessRunningLive lastLine=\{row\.lastLine\} \/> : null}/,
    )
    assert.doesNotMatch(transcript, /liveLine\?: string/)
    assert.doesNotMatch(
      transcript,
      /processRunningLiveText\(row\.lastLine, liveLine, liveKind\)/,
    )
    assert.match(transcript, /const liveLast = speakForLive\(row\.lastLine/)
    assert.match(
      transcript,
      /\{liveLast \? ` · \$\{liveLast\}` : ''\}/,
    )
    assert.doesNotMatch(
      transcript,
      /!running && row\.lastLine \? ` · \$\{row\.lastLine\}` : ''/,
    )
    assert.match(
      liveSrc,
      /processWaitLeadVisible\(rawRunning, waitText, allowLead\)/,
    )
    assert.match(
      liveSrc,
      /processWaitLeadLabel\(rawRunning, waitText, statusLabel\)/,
    )
    assert.match(liveSrc, /processDisplayedLiveText\(rawRunning, waitText, tip\)/)
    assert.match(liveSrc, /LIVE_WAIT_TIP_MS/)
    assert.match(liveSrc, /PROCESS_WAIT_TIP_KEYS/)
    assert.doesNotMatch(liveSrc, /processWaitChangeCount/)
    assert.doesNotMatch(liveSrc, /PROCESS_WAIT_CHANGES_KEY/)
    assert.doesNotMatch(
      liveSrc,
      /allowLead && processRunningLeadVisible\(rawRunning, waitText\)/,
    )
    assert.match(liveSrc, /speakForLive\(displayed/)
    assert.match(transcript, /allowLead=\{row\.messages\.length > 0\}/)
    assert.match(liveSrc, /showLead \? \(/)
    const runningLead =
      css.match(
        /\.studio-im-process\.is-running \.studio-im-process-lead \{[\s\S]*?\}/,
      )?.[0] ?? ''
    assert.ok(runningLead)
    assert.doesNotMatch(runningLead, /display:\s*none/)
    const runningStack =
      css.match(
        /\.studio-im-process\.is-running \.studio-im-process-stack \{[\s\S]*?\}/,
      )?.[0] ?? ''
    assert.match(runningStack, /flex-direction:\s*row/)
    assert.match(runningStack, /min-height:\s*1\.35em/)
    assert.doesNotMatch(runningStack, /max-height/)
    assert.doesNotMatch(runningStack, /flex-direction:\s*column/)
    const idleStack =
      css.match(/(?:^|\n)\.studio-im-process-stack \{[\s\S]*?\}/)?.[0] ?? ''
    assert.match(idleStack, /flex-direction:\s*column/)
    const live = liveSrc.slice(
      liveSrc.indexOf('function ProcessLiveLine'),
      liveSrc.indexOf('export function ProcessOpenIcon'),
    )
    assert.match(live, /PendingDots/)
    assert.match(live, /studio-im-live/)
    assert.match(live, /studio-im-live-marquee/)
    assert.match(live, /studio-im-live-text/)
    assert.match(live, /aria-live=\{announce \? 'polite' : 'off'\}/)
    assert.match(liveSrc, /announce=\{!waitFiller\}/)
    assert.doesNotMatch(liveSrc, /tip=\{waitFiller\}/)
    assert.match(live, /studio-im-live-tip-mark/)
    assert.match(live, /tip \? ' is-tip' : ''/)
    assert.doesNotMatch(live, /studio-im-live-tip-mark.*shown/)
    assert.match(live, /isLiveLineReplace/)
    assert.match(live, /liveLineNeedsMarquee/)
    assert.match(live, /liveLineMarqueeDurationSec/)
    assert.match(live, /live\.clientWidth/)
    assert.doesNotMatch(live, /clip\.clientWidth/)
    assert.match(live, /animationDuration: `\$\{marqueeSec\}s`/)
    assert.match(live, /animationDuration: `\$\{LIVE_LINE_ROLL_MS\}ms`/)
    assert.doesNotMatch(live, /transform:.*background-position/)
    const lead = transcript.slice(
      transcript.indexOf('const stack ='),
      transcript.indexOf('return (', transcript.indexOf('const stack =')),
    )
    assert.doesNotMatch(lead, /running \? <PendingDots/)
    assert.match(transcript, /aria-label=\{statusLabel\}/)
  })

  it('shines live text with background-position and marquees on another node', () => {
    const shine = css.slice(
      css.indexOf('.studio-im-live-text {'),
      css.indexOf('.studio-im-live-tip-mark {'),
    )
    assert.match(shine, /background-clip:\s*text/)
    assert.match(shine, /-webkit-background-clip:\s*text/)
    assert.match(shine, /background-position:\s*100%\s+0/)
    assert.match(shine, /studio-im-live-shine var\(--studio-im-live-wave\)/)
    assert.match(shine, /var\(--color-accent\) 78%, var\(--color-text\)/)
    assert.match(shine, /62%, var\(--color-bg-panel\)\) 0%/)
    assert.match(shine, /62%, var\(--color-bg-panel\)\) 36%/)
    assert.match(shine, /62%, var\(--color-bg-panel\)\) 64%/)
    assert.doesNotMatch(shine, /white\s+\d|,\s*white/)
    assert.doesNotMatch(shine, /transform:/)
    assert.doesNotMatch(shine, /2\.4s/)
    assert.doesNotMatch(shine, /280%/)
    assert.doesNotMatch(shine, /is-tip/)
    const tipText =
      css.match(
        /\.studio-im-live\.is-tip \.studio-im-live-text \{[\s\S]*?\}/,
      )?.[0] ?? ''
    assert.match(tipText, /color:\s*var\(--color-text-muted\)/)
    assert.match(tipText, /background-image:\s*none/)
    assert.match(tipText, /animation:\s*none/)
    assert.doesNotMatch(tipText, /studio-im-live-shine/)
    const tipMark =
      css.match(/\.studio-im-live-tip-mark \{[\s\S]*?\}/)?.[0] ?? ''
    assert.match(tipMark, /flex-shrink:\s*0/)
    assert.match(tipMark, /color:\s*var\(--color-text-muted\)/)
    assert.match(
      css,
      /\.studio-im-live\.is-overflow \.studio-im-live-marquee \{[\s\S]*?animation-name:\s*studio-im-live-marquee/,
    )
    assert.match(css, /\.studio-im-live\.is-overflow \.studio-im-live-copy \{/)
    assert.doesNotMatch(css, /^\.studio-im-live-copy \{/m)
    const marquee = css.slice(
      css.indexOf('@keyframes studio-im-live-marquee'),
      css.indexOf('@keyframes studio-im-live-roll'),
    )
    assert.match(marquee, /transform:\s*translateX\(-50%\)/)
    assert.doesNotMatch(marquee, /background-position/)
    assert.match(
      css,
      /@keyframes studio-im-live-roll \{[\s\S]*?translateY\(-1\.35em\)/,
    )
    assert.match(
      css,
      /@media \(prefers-reduced-motion: reduce\) \{[\s\S]*?\.studio-im-live-text,[\s\S]*?\.studio-im-live\.is-overflow \.studio-im-live-marquee,[\s\S]*?animation:\s*none/,
    )
    assert.doesNotMatch(
      transcript,
      /running \? <PendingDots \/> : null/,
    )
  })

  it('hands the shine into the dots on one shared wave', () => {
    assert.match(css, /\.studio-im-live \{[^}]*--studio-im-live-wave:\s*1\.6s/)
    const shineKf = css.slice(
      css.indexOf('@keyframes studio-im-live-shine'),
      css.indexOf('@keyframes studio-im-live-ripple'),
    )
    assert.match(shineKf, /56%\s*\{[\s\S]*?background-position:\s*0%\s+0/)
    assert.match(shineKf, /70%,\s*100%\s*\{[\s\S]*?background-position:\s*-45%\s+0/)
    assert.doesNotMatch(shineKf, /64%,\s*100%/)
    assert.match(css, /\.studio-im-live-text \{[\s\S]*?background-size:\s*200%/)
    assert.match(
      css,
      /\.studio-im-live \.studio-im-pending-dots span \{[\s\S]*?opacity:\s*0\.35;[\s\S]*?studio-im-live-ripple var\(--studio-im-live-wave\)/,
    )
    assert.match(
      css,
      /\.studio-im-live \.studio-im-pending-dots span \{[\s\S]*?animation-delay:\s*calc\(var\(--studio-im-live-wave\) \* 0\.56\)/,
    )
    assert.match(
      css,
      /\.studio-im-live \.studio-im-pending-dots span:nth-child\(2\) \{[\s\S]*?0\.6\)/,
    )
    assert.match(
      css,
      /\.studio-im-live \.studio-im-pending-dots span:nth-child\(3\) \{[\s\S]*?0\.64\)/,
    )
    const liveDots = css.slice(
      css.indexOf('.studio-im-live .studio-im-pending-dots span {'),
      css.indexOf('@keyframes studio-im-live-shine'),
    )
    assert.doesNotMatch(liveDots, /studio-hud-dot-bounce/)
    assert.match(css, /\.studio-modify-panel-activity span \{[\s\S]*?studio-hud-dot-bounce/)
  })

  it('scrolls a selected idea card into view without jumping the list tail', () => {
    const start = transcript.indexOf('export function StudioImTranscript')
    const body = transcript.slice(start)
    assert.match(body, /data-message-id=\{m\.id\}/)
    assert.match(body, /speakAssistantDisplay\(m\.role, m\.content/)
    assert.match(body, /selectedId/)
    assert.match(body, /scrollIntoView\(\{\s*block:\s*'nearest'/)
    assert.match(body, /data-message-id="\$\{escaped\}"/)
    assert.doesNotMatch(body, /scrollChatToLatest\(endRef\?\.current ?? null\).*selectedId/)
  })

  it('shows preference chip dimensions so two 简洁 stay distinct', () => {
    const start = transcript.indexOf('function ChoiceBubbleBody')
    const body = transcript.slice(start, transcript.indexOf('function ProcessMessageList'))
    assert.match(body, /chip\.dimLabel/)
    assert.match(body, /bubble-choice-chip-dim/)
    assert.doesNotMatch(
      body,
      /<span key=\{chip\.id\} className="bubble-choice-chip">\s*\{chip\.label\}\s*<\/span>/,
    )
    assert.match(css, /\.bubble-choice-chip-dim \{/)
  })

  it('does not keep an editable plan card in the transcript', () => {
    assert.doesNotMatch(transcript, /onEditPlan/)
    assert.doesNotMatch(transcript, /studio\.createPlan\.edit/)
    assert.match(css, /\.studio-create-plan-pin \{/)
    assert.match(css, /\.studio-create-plan-floor \{/)
  })

  it('ports message dialogs to document.body with a fixed card above create chrome', () => {
    assert.match(modal, /createPortal/)
    assert.match(modal, /document\.body/)
    assert.match(
      css,
      /\.modal\.studio-im-process-modal,\s*\.modal\.studio-chat-detail-modal\s*\{[^}]*height:\s*22rem/,
    )
    assert.match(
      css,
      /\.modal\.studio-im-process-modal,\s*\.modal\.studio-chat-detail-modal\s*\{[^}]*max-height:\s*min\(22rem,\s*calc\(var\(--vvh,\s*100dvh\)\s*-\s*8rem\)\)/,
    )
    assert.match(
      css,
      /\.modal-backdrop\[data-layer='studio-im-process'\],\s*\.modal-backdrop\[data-layer='studio-chat-detail'\]\s*\{[^}]*z-index:\s*var\(--z-modal-studio-im\)/,
    )
    assert.match(modal, /data-layer=\{layer\}/)
    assert.match(dialog, /studio-im-process-modal/)
    assert.match(dialog, /studio-chat-detail-modal/)
    assert.match(dialog, /layer=\{backdropLayer\}/)
    assert.match(view, /className="studio-chat-detail-modal"/)
    assert.doesNotMatch(
      css,
      /\.modal\.studio-im-process-modal[\s\S]{0,180}88dvh/,
    )
    assert.doesNotMatch(
      css,
      /\.studio-create-sheet-body[\s\S]{0,80}\.modal-backdrop[\s\S]{0,80}z-index/,
    )
  })

  it('keeps a visible gap between messages of the same turn', () => {
    const transcriptRule =
      css.match(/(?:^|\n)\.studio-im-transcript\s*\{[\s\S]*?\}/)?.[0] ?? ''
    assert.match(transcriptRule, /display:\s*flex/)
    assert.match(transcriptRule, /flex-direction:\s*column/)
    assert.match(transcriptRule, /gap:\s*12px/)
    const sideChange =
      css.match(/\.studio-im-row\.is-side-change\s*\{[\s\S]*?\}/)?.[0] ?? ''
    assert.match(sideChange, /margin-top:\s*0/)
    assert.doesNotMatch(sideChange, /margin-top:\s*8px/)
    const inline =
      css.match(/\.studio-im-process\.is-inline\s*\{[\s\S]*?\}/)?.[0] ?? ''
    assert.match(inline, /display:\s*flex/)
    assert.match(inline, /max-height:\s*min\(12rem,\s*36dvh\)/)
    assert.match(inline, /overflow:\s*hidden/)
    assert.match(inline, /padding:\s*var\(--space-2\)/)
    assert.match(inline, /border:\s*0/)
    assert.doesNotMatch(inline, /border:\s*1px solid var\(--color-border-strong\)/)
    // A recessed well, so the scrolling log reads as its own region.
    // 12px is --radius-chrome; the sheet scan forbids a raw radius here.
    assert.match(inline, /border-radius:\s*var\(--radius-chrome\)/)
    assert.doesNotMatch(inline, /border-radius:\s*12px/)
    assert.match(inline, /background:\s*color-mix\(/)
    const assistant =
      chatCss.match(/\.bubble-assistant\s*\{[\s\S]*?\}/)?.[0] ?? ''
    assert.match(assistant, /align-self:\s*flex-start/)
    // 清透玻璃：对方气泡是半透明卡片（玻璃卡底 + 细边 + 轻影），不再是无边灰块。
    assert.match(assistant, /background-color:\s*var\(--glass-card-bg\)/)
    assert.match(assistant, /border:\s*1px solid var\(--glass-card-border\)/)
    assert.doesNotMatch(assistant, /color-mix\(/)
    assert.doesNotMatch(inline, /overflow-y:\s*auto/)
    assert.doesNotMatch(inline, /background:\s*var\(--color-bg-wash\)/)
    assert.doesNotMatch(inline, /linear-gradient/)
    assert.doesNotMatch(inline, /(?:^|\n)\s*height:\s*/)
    const inlineScroll =
      css.match(/\.studio-im-inline-scroll\s*\{[\s\S]*?\}/)?.[0] ?? ''
    assert.match(inlineScroll, /gap:\s*12px/)
    assert.match(inlineScroll, /overflow-y:\s*auto/)
    assert.match(inlineScroll, /overscroll-behavior:\s*contain/)
    assert.match(transcript, /studio-im-inline-scroll/)
    const capped =
      css.match(/(?:^|\n)\.studio-im-process\s*\{[\s\S]*?\}/)?.[0] ?? ''
    assert.doesNotMatch(capped, /max-height/)
  })

  it('pins the AIGC foot notice and per-bubble subtle marks under assistant faces', () => {
    // Create foot line (GB 45438 §5.6) plus Plan A subtle sparkle under each AI face.
    assert.match(transcript, /AiGeneratedBadge/)
    assert.match(transcript, /variant="subtle"/)
    assert.match(transcript, /showAigcMeta/)
    assert.match(transcript, /chat-bubble-meta-leading/)
    assert.doesNotMatch(transcript, /studio-aigc-footer|aigc-footer/)
    assert.doesNotMatch(transcript, /studio\.aigc\.footer/)
    assert.doesNotMatch(
      css,
      /\.studio-im-transcript\s+\.bubble\.has-attached-process\s*>\s*\.ai-generated-badge/,
    )
    assert.match(css, /\.studio-im-expand-block\s*\{/)
    assert.match(
      css,
      /\.studio-im-transcript\s+\.studio-im-expand-block\s*>\s*\.studio-im-row\s*\{[\s\S]*?margin-bottom:\s*0/,
    )
    const sheet = readFileSync(join(here, 'StudioCreateSheet.tsx'), 'utf8')
    const foot = sheet.slice(
      sheet.indexOf('foot={'),
      sheet.indexOf('<div ref={sheetRef}'),
    )
    assert.match(foot, /className="studio-aigc-footer"/)
    assert.match(foot, /tr\('studio\.aigc\.footer'\)/)
    const notice =
      css.match(/(?:^|\n)\.studio-aigc-footer\s*\{[\s\S]*?\}/)?.[0] ?? ''
    assert.ok(notice)
    assert.doesNotMatch(notice, /margin-top/)
    assert.doesNotMatch(notice, /var\(--color-bg-panel\)/)
    assert.match(notice, /font-size:\s*var\(--glass-font-small\)/)
    const tight =
      css.match(
        /(?:^|\n)\.studio-create-sheet-foot\s*>\s*\.studio-aigc-footer\s*\{[\s\S]*?\}/,
      )?.[0] ?? ''
    assert.match(
      tight,
      /margin-top:\s*calc\(\s*-1\s*\*\s*var\(--space-2\)\s*\+\s*2px\s*\)/,
    )
    const footCss = readFileSync(
      join(here, '../../styles/studio/studio-create-sheet-body.part2.css'),
      'utf8',
    )
    const footRule =
      footCss.match(/(?:^|\n)\.studio-create-sheet-foot\s*\{[\s\S]*?\}/)?.[0] ??
      ''
    assert.match(footRule, /gap:\s*var\(--space-2\)/)
    const badge =
      css.match(/(?:^|\n)\.ai-generated-badge\s*\{[\s\S]*?\}/)?.[0] ?? ''
    assert.doesNotMatch(badge, /var\(--color-bg-panel\)/)
    // Home / node chat: subtle mark via ChatBubble aigc prop (not inside-bubble children).
    const voice = readFileSync(
      join(here, '../library/VoiceChatPage.tsx'),
      'utf8',
    )
    const hostRoot = readFileSync(
      join(here, '../library/HostRootVoiceChatPage.tsx'),
      'utf8',
    )
    assert.match(voice, /aigc=\{/)
    assert.doesNotMatch(voice, /<AiGeneratedBadge/)
    assert.match(hostRoot, /aigc=\{m\.role === 'assistant'\}/)
    assert.doesNotMatch(hostRoot, /<AiGeneratedBadge/)
  })

  it('labels the create preview host chrome, outside the light app float', () => {
    const floatWindow = readFileSync(
      join(here, '../../components/PreviewFloatWindow.tsx'),
      'utf8',
    )
    const host = floatWindow.slice(
      floatWindow.indexOf('const hostNode = ('),
      floatWindow.indexOf('return createPane ? createPortal(hostNode'),
    )
    assert.match(host, /\{createIm \? <AiGeneratedBadge className="preview-float-aigc" \/> : null\}/)
    assert.ok(
      host.indexOf('<AiGeneratedBadge') < host.indexOf('createPortal(floatNode'),
      'badge must sit on the host, not inside the portaled float',
    )
    assert.match(css, /\.preview-float-host \.ai-generated-badge\.preview-float-aigc \{[\s\S]*?pointer-events:\s*none/)
  })

  it('keeps the latest assistant chat face full; older faces can fold', () => {
    assert.match(transcript, /latestAssistantChatFaceId/)
    assert.match(transcript, /messageBodyFold/)
    assert.match(transcript, /studio-im-chat-face-fold/)
    assert.match(
      transcript,
      /setExpandedFaceIds\(new Set\(\)\)[\s\S]*?\[latestFaceId\]/,
    )
    const start = transcript.lastIndexOf('const m = row.message')
    const body = transcript.slice(start)
    assert.match(body, /isAssistantChatFace\(m\)/)
    assert.match(body, /latestChatFace/)
    assert.match(body, /ChatBubbleFeedbackRow/)
    assert.match(body, /stamp\.isOpen\(m\.id\)/)
    assert.doesNotMatch(body, /StudioImBubblePageActions/)
    assert.doesNotMatch(body, /lastNonEmptyLine/)
    assert.doesNotMatch(body, /studio-im-process-lead/)
    assert.match(css, /\.bubble \{\n[\s\S]*?white-space:\s*pre-wrap/)
  })

  it('puts reply feedback above finish next-step chips outside the bubble', () => {
    const feedback = transcript.indexOf('<ChatBubbleFeedbackRow')
    const outsideNext = transcript.indexOf("m.kind !== 'idea' && showNext")
    assert.ok(feedback > 0 && outsideNext > 0)
    assert.ok(
      feedback < outsideNext,
      'ChatBubbleFeedbackRow must render before outside-bubble StudioFinishNextStepsRow',
    )
    assert.match(transcript, /chat-bubble-meta-row/)
    assert.match(transcript, /chat-bubble-meta-leading/)
    assert.match(transcript, /chat-bubble-meta-stamp/)
    assert.match(transcript, /AiGeneratedBadge variant="subtle"/)
    assert.match(
      transcript,
      /requestReplyDislikeFeedback\(\{[\s\S]*?appId:\s*historyApp\?\.id/,
    )
    assert.match(
      transcript,
      /requestReplyReportFeedback\(\{[\s\S]*?appId:\s*historyApp\?\.id/,
    )
  })

  it('passes numbered edition labels to bubble view-plan and view-preview links', () => {
    const bubble = readFileSync(join(here, 'StudioBubblePageLinks.tsx'), 'utf8')
    assert.match(transcript, /createPlanEdition\(createPlan\)/)
    assert.match(transcript, /imRowPageActions\(rows,\s*\{\s*currentEdition\s*\}\)/)
    assert.match(transcript, /pageActionsByRow\.get\(row\.id\)/)
    assert.match(bubble, /tr\('studio\.createIm\.viewPlan',\s*\{\s*n:\s*edition\s*\}\)/)
    assert.match(bubble, /tr\('studio\.createIm\.viewPreview',\s*\{\s*n:\s*edition\s*\}\)/)
  })
})
