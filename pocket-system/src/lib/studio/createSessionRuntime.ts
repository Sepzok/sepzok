/**
 * Runtime the light-app create session reads while a studio session is open.
 * The host publishes it. Packages do not receive the whole StudioAgentHost.
 */
import type { BrainstormMix } from '../createGuide/brainstormKeywords.ts'
import type { PointsGateSnapshot } from '../cloud/pointsGate.ts'
import type { CreateDraftSnapshot } from './createBrief.ts'
import type { StudioSurfaceAllow } from './surfaceAllowance.ts'
import type { ChatMessage, PocketApp } from '../../types'
import type { StudioPluginHost } from './studioPluginHost.ts'

export type CreateSessionHost = {
  app: PocketApp
  appRef: { current: PocketApp }
  tr: (key: string, params?: Record<string, string | number>) => string
  persist: (
    next: PocketApp,
    opts?: { preserveDiskFiles?: boolean },
  ) => Promise<PocketApp>
  persistChain: { current: Promise<void> }
  onAppChange: (app: PocketApp) => void
  appendTranscript: (msg: ChatMessage) => Promise<void>
  replaceTranscript: (
    messageId: string,
    patch: Pick<ChatMessage, 'content'> & Partial<Pick<ChatMessage, 'detail'>>,
  ) => Promise<void>
  setComposerError: (message: string) => void
  draft: string
  allowHeavyProjects: boolean
  surfaceAllow?: StudioSurfaceAllow
  getCreateDraft?: () => CreateDraftSnapshot | undefined
  getCreatePrefHints?: () => string
  getCreateActionHints?: () => string
  getIdeaLuckyResetAt?: () => number
  getInspireBoardExclusions?: () => { titles: string[]; goals: string[] }
  getInspireMixes?: () => BrainstormMix[]
  setInspireIdeaPreview?: (content: string | null) => void
  patchCreateDraft?: (partial: Partial<CreateDraftSnapshot>) => void
  setSparkPointsBlock?: (snapshot: PointsGateSnapshot | null) => void
}

export type CreateSessionSend = (override?: {
  text?: string
  images?: { dataUrl: string; name?: string }[]
  skipCustomWrap?: boolean
  asModify?: boolean
  skipBrief?: boolean
  skipUserMessage?: boolean
  asIdea?: boolean
}) => Promise<void>

export type CreateSessionRuntime = {
  hostRef: { current: CreateSessionHost }
  ideaAbortRef: { current: AbortController | null }
  ideaBusyRef: { current: boolean }
  setIdeaBusy: (busy: boolean) => void
  persist: (app: PocketApp) => Promise<PocketApp>
  liveAskRef: { current: PocketApp['liveAsk'] }
  setAwaitingUser: (waiting: boolean) => void
  setLiveAsk: (ask: PocketApp['liveAsk']) => void
  busyRef: { current: boolean }
  awaitingUserRef: { current: boolean }
  writeFirstAwaitingRevisionRef: { current: number | null }
  makeFollowUpSentRevisionRef: { current: number | null }
  pendingContinueMakingRef: { current: string | null }
  pendingCreatePlanSubmitRef: { current: string | null }
  lastBriefRecapRef: { current: string }
  lockMakeFollowUp: (revision: number) => void
  markWriteFirstAwaiting: (revision: number) => void
  send: CreateSessionSend
  /** Live preview files the host is showing. Packages read; they do not own a second copy. */
  previewFilesRef?: { current: PocketApp['files'] | null }
  previewEntryRef?: { current: string | null }
}

const runtimes = new WeakMap<StudioPluginHost, CreateSessionRuntime>()

export function bindCreateSessionRuntime(
  host: StudioPluginHost,
  next: CreateSessionRuntime | null,
): void {
  if (next) runtimes.set(host, next)
  else runtimes.delete(host)
}

export function getCreateSessionRuntime(host: StudioPluginHost): CreateSessionRuntime {
  const runtime = runtimes.get(host)
  if (!runtime) throw new Error('创作会话尚未就绪')
  return runtime
}
