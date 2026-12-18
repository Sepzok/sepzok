import type { ReactNode, Ref, RefObject } from 'react'
import type { StudioComposerProps } from '../../components/StudioComposer'
import type { AskChipId, AskPurpose } from '../../lib/agent/askResume'
import type { HudPlainPhase, HudWorkerKind } from '../../lib/studioHudPlain'
import type { StudioSessionAsk } from '../../lib/studio/session'
import type { ApiSettings, ChatMessage, PocketApp } from '../../types'
import type { BusyBargeKind } from '../../lib/llm/classifyBusyBarge.ts'

export type { StudioSessionAsk as StudioHudAsk } from '../../lib/studio/session'

export type StudioCreateGuidePhase =
  | 'pickExample'
  | 'awaitSend'
  | 'awaitBuild'
  | 'suggestModify'
  | null

export type StudioComposerShared = Omit<
  StudioComposerProps,
  'variant' | 'showStop' | 'compact' | 'onClose' | 'closeLabel'
>

export type StudioCreateGuideCardProps = {
  busy: boolean
  draft: string
  draftImageCount: number
  modifyCardRef: RefObject<HTMLDivElement | null>
  onSend: () => void
  onCreateGuideModifyNext?: () => void
  onCreateGuideSkip?: () => void
}

export type StudioAskActions = {
  busy: boolean
  awaitingUser: boolean
  hasLiveAsk?: boolean
  onAnswerAsk: (answer: string, chipId?: AskChipId) => void
  /**
   * Send text as a user message (same path as composer send).
   * directionOffer rewrites the current idea instead of sending.
   */
  onSendUserText?: (text: string, directionOffer?: string) => void
  onReport?: () => void
  onSendErrorDetail?: (input: { soft: string; detail: string }) => void
  onDismissAsk: () => void
  onPromptAction?: (message: ChatMessage, actionId: string) => void
  pinBusy?: boolean
  remember?: {
    checked: boolean
    label: string
    onChange: (next: boolean) => void
  }
}

export type StudioModifyChrome = {
  panelRef: Ref<HTMLElement>
  chatOpen: boolean
  simpleMode: boolean
  showCompact: boolean
  busy: boolean
  /** Create「过程」must show the transcript, not a collapsed HUD. */
  forceSheet?: boolean
  onLeaveStudio?: () => void
}

export type StudioModifyHudModel = {
  app: PocketApp
  settings: ApiSettings
  workerKind?: HudWorkerKind
  awaitingUser: boolean
  hudAsk?: StudioSessionAsk | null
  remember?: StudioAskActions['remember']
  technicalChat: boolean
  hudPhase: HudPlainPhase | null
  softProgress: number
  waitElapsedMs: number
  liveTokPerSec?: number | null
  waitEtaLabel: string
  keepAliveActive: boolean
  bgTipVisible: boolean
}

export type StudioModifyChatModel = {
  autofixNote: string
  emptyCreatePicker: ReactNode
  createGuidePhase: StudioCreateGuidePhase
  promptFilledHint: boolean
  draft: string
  draftImageCount: number
  showSessionUsage: boolean
  composerShared: StudioComposerShared
  actionBar?: ReactNode
  composerInputRef: RefObject<HTMLTextAreaElement | null>
  modifyCardRef: RefObject<HTMLDivElement | null>
  chatEndRef: RefObject<HTMLDivElement | null>
}

export type StudioModifyActions = {
  onNewChat: () => void
  onShrink: () => void
  onStow: () => void
  onExpandChat: () => void
  onCloseHud: () => void
  onSend: () => void
  onAnswerAsk: (answer: string, chipId?: AskChipId) => void
  /**
   * Send text as a user message (same path as composer send).
   * directionOffer rewrites the current idea instead of sending.
   */
  onSendUserText?: (text: string, directionOffer?: string) => void
  onReport?: () => void
  onSendErrorDetail?: (input: { soft: string; detail: string }) => void
  onDismissAsk: () => void
  onPromptAction?: (message: ChatMessage, actionId: string) => void
  pinBusy?: boolean
  onContinue: () => void
  onDismissContinue: () => void
  onDismissAutofixNote?: () => void
  onCreateGuideModifyNext?: () => void
  onCreateGuideSkip?: () => void
  onOpenMessageDetail: (title: string, content: string) => void
  onDismissBgTip: () => void
  homeActions?: import('./StudioAskHud').StudioAskHomeActions
}

export function resolveSessionHudAsk(input: {
  liveAsk?: {
    question: string
    options?: string[]
    rows?: import('../../lib/agent/askRows.ts').AskTableRow[]
  } | null
  awaitingUser: boolean
  app: PocketApp
}): StudioSessionAsk | null {
  if (input.liveAsk?.question) {
    return {
      question: input.liveAsk.question,
      options: input.liveAsk.options,
      purpose: 'plan',
      ...(input.liveAsk.rows?.length ? { rows: input.liveAsk.rows } : {}),
    }
  }
  return input.awaitingUser ? latestHudAsk(input.app) : null
}

export function hasVisibleLiveAsk(
  liveAsk?: { question?: string } | null,
  hudAsk?: { purpose?: string; question?: string } | null,
): boolean {
  return Boolean(
    liveAsk?.question || (hudAsk?.purpose === 'plan' && hudAsk.question),
  )
}

/** Preview-complete ask: actions sit on a bar, not the speech bubble. */
export function isPreviewFeedbackAsk(purpose?: AskPurpose | string): boolean {
  return purpose === 'feedback'
}

export type CreateSheetAskPlacement = 'body' | 'foot'

/** Where the live create-sheet ask HUD goes. Preview covers the body. */
export function createSheetAskPlacement(input: {
  previewCoversList: boolean
  prefsAsk: boolean
  purpose?: AskPurpose | string
  hasTranscriptAskId: boolean
  planFloor?: boolean
}): CreateSheetAskPlacement | null {
  if (!input.prefsAsk && !input.purpose) return null
  if (input.planFloor) return 'foot'
  if (input.previewCoversList) return 'foot'
  if (
    input.prefsAsk ||
    input.purpose === 'feedback' ||
    input.purpose === 'choice'
  ) {
    return 'body'
  }
  if (input.purpose === 'plan' && !input.hasTranscriptAskId) return 'foot'
  return null
}

/** Report is for a working preview, not the first layout confirm. */
export function studioAskShowsReport(
  ask: { purpose?: AskPurpose | string; layoutAsk?: boolean },
  onReport?: () => void,
): boolean {
  return ask.purpose === 'feedback' && !ask.layoutAsk && Boolean(onReport)
}

export function studioAskChipsDisabled(
  busy: boolean,
  purpose?: AskPurpose,
  extraDisabled?: boolean,
  opts?: { layoutGate?: boolean },
): boolean {
  if (opts?.layoutGate && purpose === 'feedback') {
    return Boolean(extraDisabled)
  }
  return (busy && purpose !== 'plan') || Boolean(extraDisabled)
}

export function shouldEnqueueLivePlanAnswer<T extends { question?: string }>(
  busy: boolean,
  live?: T | null,
): live is T & { question: string } {
  return Boolean(busy && live?.question)
}

export type BusyComposerAction =
  | 'send'
  | 'stop'
  | 'redirect'
  | 'live-answer'
  | 'classify'
  | 'supplement'
  | 'hard_fork'

export {
  BUSY_BARGE_KINDS,
  type BusyBargeKind,
} from '../../lib/llm/classifyBusyBarge.ts'

export function resolveBusyBargeAction(kind: BusyBargeKind): {
  abort: boolean
  injectLive: boolean
  pendingAsk: boolean
} {
  if (kind === 'supplement') return { abort: false, injectLive: true, pendingAsk: false }
  if (kind === 'hard_fork') return { abort: true, injectLive: false, pendingAsk: true }
  return { abort: true, injectLive: false, pendingAsk: false }
}

/** Prefix for mid-run redirect: Agent user message only, never on the UI. */
export const STUDIO_REDIRECT_AGENT_PREFIX =
  '用户改口，按这个继续，不要当全新需求'
export const STUDIO_REDIRECT_AGENT_PREFIX_EN =
  'The user changed direction. Continue from this, not as a brand-new request.'

export function studioRedirectAgentPrefix(locale: 'zh-CN' | 'en'): string {
  return locale === 'en'
    ? STUDIO_REDIRECT_AGENT_PREFIX_EN
    : STUDIO_REDIRECT_AGENT_PREFIX
}

export function planBusyComposerAction(opts: {
  busy: boolean
  draft: string
  hasLiveAsk: boolean
  bargeKind?: BusyBargeKind
  bargeEnabled?: boolean
}): BusyComposerAction {
  if (!opts.busy) return 'send'
  const hasDraft = Boolean(opts.draft.trim())
  if (!hasDraft) return 'stop'
  if (opts.hasLiveAsk) return 'live-answer'
  if (opts.bargeKind === 'supplement') return 'supplement'
  if (opts.bargeKind === 'hard_fork') return 'hard_fork'
  if (opts.bargeKind === 'redirect') return 'redirect'
  if (opts.bargeEnabled) return 'classify'
  return 'redirect'
}

/** Latest ask bubble while awaiting or a live plan ask is up. */
export function activeAskMessageId(
  messages: { id: string; kind?: string }[],
  awaitingUser: boolean,
  hasLiveAsk = false,
): string | null {
  if (!awaitingUser && !hasLiveAsk) return null
  for (let i = messages.length - 1; i >= 0; i--) {
    if (messages[i]?.kind === 'ask') return messages[i]!.id
  }
  return null
}

export function latestHudAsk(app: PocketApp): StudioSessionAsk | null {
  if (app.pendingAsk?.question) {
    return {
      question: app.pendingAsk.question,
      options: app.pendingAsk.options,
      ...(app.pendingAsk.purpose ? { purpose: app.pendingAsk.purpose } : {}),
      ...(app.pendingAsk.acceptLabel
        ? { acceptLabel: app.pendingAsk.acceptLabel }
        : {}),
      ...(app.pendingAsk.layoutAsk ? { layoutAsk: true } : {}),
      ...(app.pendingAsk.rows?.length ? { rows: app.pendingAsk.rows } : {}),
    }
  }
  if (app.liveAsk?.question) {
    return {
      question: app.liveAsk.question,
      options: app.liveAsk.options,
      purpose: 'plan',
      ...(app.liveAsk.rows?.length ? { rows: app.liveAsk.rows } : {}),
    }
  }
  for (let i = app.messages.length - 1; i >= 0; i--) {
    const m = app.messages[i]
    if (m.kind === 'ask' && m.content.trim()) {
      return {
        question: m.content,
        options: m.askOptions,
        ...(m.askPurpose ? { purpose: m.askPurpose } : {}),
      }
    }
  }
  return null
}
