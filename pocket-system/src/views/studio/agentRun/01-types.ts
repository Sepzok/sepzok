import { offersOfficialLogin, aiGuidance } from '../../../lib/firstRun/aiGuidance.ts'
import type { Dispatch, MutableRefObject, SetStateAction } from 'react'
import type { CreateSessionRuntime } from '../../../lib/studio/createSessionRuntime.ts'
import type { StudioPluginHost } from '../../../lib/studio/studioPluginHost.ts'
import type { AskChipId } from '../../../lib/agent/askResume'
import type { AgentEffortPreference, AgentEffortTier } from '../../../lib/agent/effortTier'
import { hasOpenPrompt, studioLoginPromptFields } from '../../../lib/studio/transcriptPrompts'
import { newMsg } from '../studioChatHelpers'
import type { PickedImage } from '../../../lib/pickImageFiles'
import type { CreatePrefId } from '../../../lib/studio/createPrefs.ts'
import type { CreateDraftSnapshot } from '../../../lib/studio/createBrief.ts'
import { collectPriorIdeaExclusions, ideaTopicIdsFromDraft } from '../../../lib/studio/createImTurns.ts'
import { ideaPriorCount } from '../../../lib/createGuide/generateIdea.ts'
import type { BrainstormMix } from '../../../lib/createGuide/brainstormKeywords.ts'
import { resolveAllowHeavyProjects } from '../../../lib/studio/heavyProjects.ts'
import type { StudioSurfaceAllow } from '../../../lib/studio/surfaceAllowance.ts'
import type { StudioHarnessSurface } from '../../../lib/agent/harnessPacks/types.ts'
import type { StudioPanelState } from '../../../lib/studioPanel'
import type { HudPlainPhase } from '../../../lib/studioHudPlain'
import type { EtaResult } from '../../../lib/studioWaitProgress'
import type { ApiSettings, AppFileMap, ChatMessage, PocketApp, RuntimeErrorPayload } from '../../../types'
import type { MessageParams } from '../../../lib/i18n/types.ts'

/** After a successful in-loop check_preview, skip host autofix briefly. */
export const AUTOFIX_SUPPRESS_MS = 8000

export type StudioTranslate = (key: string, params?: MessageParams) => string

/** Persist / panel / draft ports the run loop does not own. */
export type StudioAgentHost = {
  app: PocketApp
  settings: ApiSettings
  tr: StudioTranslate
  persist: (
    next: PocketApp,
    opts?: { preserveDiskFiles?: boolean },
  ) => Promise<PocketApp>
  commitPendingIfNeeded: (next: PocketApp) => Promise<PocketApp>
  appendTranscript: (msg: ChatMessage) => Promise<void>
  replaceTranscript: (
    messageId: string,
    patch: Pick<ChatMessage, 'content'> & Partial<Pick<ChatMessage, 'detail'>>,
  ) => Promise<void>
  applyToolEndTranscript: (msg: ChatMessage) => Promise<void>
  persistNameViaChain: (name: string) => Promise<void>
  persistIconViaChain: (icon: PocketApp['icon'] | null) => Promise<void>
  persistThemeViaChain: (
    themeColor?: string,
    colorScheme?: 'light' | 'dark',
  ) => Promise<void>
  persistChain: MutableRefObject<Promise<void>>
  appRef: MutableRefObject<PocketApp>
  shrinkPanelToHud: () => void
  openAskPanel: () => void
  focusAskComposer: () => void
  stowCurrentPanel: (animate?: boolean) => void
  setPanelState: Dispatch<SetStateAction<StudioPanelState>>
  panelStateRef: MutableRefObject<StudioPanelState>
  userPinnedChatRef: MutableRefObject<boolean>
  chatOpenRef: MutableRefObject<boolean>
  onAppChange: (app: PocketApp) => void
  draft: string
  setDraft: Dispatch<SetStateAction<string>>
  draftImages: PickedImage[]
  setDraftImages: Dispatch<SetStateAction<PickedImage[]>>
  setComposerError: Dispatch<SetStateAction<string>>
  pickerCustomActive: boolean
  allowHeavyProjects: boolean
  surfaceAllow?: StudioSurfaceAllow
  createGuidePhase:
    | 'pickExample'
    | 'awaitSend'
    | 'awaitBuild'
    | 'suggestModify'
    | null
  onCreateGuideSent?: () => void
  onCreateGuideBuildDone?: () => void
  onCreateGuideModifyNext?: () => void
  setPromptFilledHint: Dispatch<SetStateAction<boolean>>
  setNameDraft: Dispatch<SetStateAction<string>>
  setError: (message: string, detail?: string) => void
  setAppAccessPrompt: Dispatch<
    SetStateAction<{
      targetAppId: string
      targetName: string
      scope?: 'invoke' | 'summarize_code'
    } | null>
  >
  setDismissBusyNote: Dispatch<SetStateAction<string>>
  surface: StudioHarnessSurface
  resolveAgentSettings: (settings: ApiSettings) => ApiSettings
  /** Official light-app example picker + create-pref interview. */
  allowCreateOnboarding: boolean
  getCreateDraft?: () => CreateDraftSnapshot
  getIdeaLuckyResetAt?: () => number
  patchCreateDraft?: (partial: Partial<CreateDraftSnapshot>) => void
  /** Inspire-stage idea list (append on each 想一个; not in session until adopt). */
  getInspireIdeaPreview?: () => string | null
  /** Append a finished inspire idea (null is a no-op; list is not cleared). */
  setInspireIdeaPreview?: (content: string | null) => void
  /** Current brainstorm mix cards (to strip mix labels from spark keywords). */
  getInspireMixes?: () => BrainstormMix[]
  /** Titles/goals already on the inspire board (preview + mix cards). */
  getInspireBoardExclusions?: () => { titles: string[]; goals: string[] }
  getCreatePrefHints?: () => string
  getCreateActionHints?: () => string
  effortPreferenceRef: MutableRefObject<AgentEffortPreference>
  activeEffortTier: AgentEffortTier | null
  setActiveEffortTier: Dispatch<SetStateAction<AgentEffortTier | null>>
  onGoSettings?: (page: 'online-account' | 'ai' | 'ai-ondevice') => void
  sessionActive: boolean
  pluginHost: StudioPluginHost
}

/** Login CTA prompt — not a soft error with Copy / Send to official. */
export function appendNeedLoginPrompt(
  h: Pick<StudioAgentHost, 'tr' | 'app' | 'appRef' | 'appendTranscript'>,
): ChatMessage | null {
  const messages = h.appRef?.current?.messages ?? h.app.messages
  if (hasOpenPrompt(messages, 'setup')) return null
  const guide = offersOfficialLogin() ? null : aiGuidance()
  const fields = studioLoginPromptFields(
    h.tr(guide ? guide.body : 'studio.prompt.needLogin.body'),
    h.tr(guide ? guide.action : 'settings.online.preferCloud.officialLogin'),
  )
  return newMsg('assistant', fields.content, fields)
}

export function resolveHostAllowHeavy(
  h: Pick<
    StudioAgentHost,
    'allowHeavyProjects' | 'appRef' | 'getCreatePrefHints' | 'draft'
  >,
  extraPrompt?: string,
): boolean {
  return resolveAllowHeavyProjects({
    optedIn: h.allowHeavyProjects === true,
    userPrompt: [extraPrompt, h.draft, h.getCreatePrefHints?.()]
      .filter((part): part is string => typeof part === 'string' && Boolean(part.trim()))
      .join('\n'),
    history: h.appRef.current.messages,
    files: h.appRef.current.files,
  })
}

export function ideaExclusionsForHost(
  h: Pick<StudioAgentHost, 'getIdeaLuckyResetAt'>,
  messages: ChatMessage[],
) {
  const all = collectPriorIdeaExclusions(messages)
  const fresh = collectPriorIdeaExclusions(
    messages,
    h.getIdeaLuckyResetAt?.() ?? 0,
  )
  return {
    titles: all.titles,
    goals: all.goals,
    freshnessPriorCount: ideaPriorCount(fresh.titles, fresh.goals),
  }
}

export function liveHarnessTopicOpts(
  h: Pick<StudioAgentHost, 'getCreateDraft' | 'surfaceAllow'>,
): {
  topicIds: string[]
  topicId: string | null
} & Partial<StudioSurfaceAllow> {
  const draft = h.getCreateDraft?.()
  return {
    topicIds: ideaTopicIdsFromDraft(draft ?? {}),
    topicId: draft?.topicId ?? null,
    ...(h.surfaceAllow ?? {}),
  }
}

export type StudioAgentRun = {
  busy: boolean
  setBusy: Dispatch<SetStateAction<boolean>>
  awaitingUser: boolean
  setAwaitingUser: Dispatch<SetStateAction<boolean>>
  awaitingUserRef: MutableRefObject<boolean>
  busyRef: MutableRefObject<boolean>
  keepAliveActive: boolean
  agentTurn: number
  setAgentTurn: Dispatch<SetStateAction<number>>
  hudPhase: HudPlainPhase | null
  softProgress: number
  waitElapsedMs: number
  liveTokPerSec?: number | null
  waitEta: EtaResult | null
  bgTipVisible: boolean
  setBgTipVisible: Dispatch<SetStateAction<boolean>>
  autofixPass: number
  autofixNote: string
  setAutofixNote: Dispatch<SetStateAction<string>>
  runtimeErrors: RuntimeErrorPayload[]
  setRuntimeErrors: Dispatch<SetStateAction<RuntimeErrorPayload[]>>
  previewFiles: AppFileMap | null
  nativeIsolatePreview: boolean
  studioBackend: import('../../../lib/studio/studioRunBackend.ts').StudioRunBackend
  previewEntry: string | null
  reloadToken: number
  setReloadToken: Dispatch<SetStateAction<number>>
  previewReload: import('../../../lib/studio/previewReloadSchedule.ts').StudioPreviewReloadScheduler
  activeEstTurns: number | null
  setActiveEstTurns: Dispatch<SetStateAction<number | null>>
  waitEtaLabel: string
  runAgent: (
    userContent: string,
    baseApp: PocketApp,
    attachments?: ChatMessage['attachments'],
    opts?: {
      agentUserPrompt?: string
      skipUserMessage?: boolean
      userMessageDetail?: string
    },
  ) => Promise<{ ok: boolean }>
  send: (override?: {
    text?: string
    images?: PickedImage[]
    skipCustomWrap?: boolean
    asModify?: boolean
    skipBrief?: boolean
    skipUserMessage?: boolean
    asIdea?: boolean
  }) => Promise<void>
  stop: () => void
  /** Close autofix Notice; marks the error cluster dismissed so the banner does not pop back. */
  dismissAutofixNote: () => void
  manualFix: () => Promise<void>
  answerAsk: (answer: string, chipId?: AskChipId) => Promise<void>
  continueRun: (extra?: string) => Promise<void>
  dismissPendingAsk: () => Promise<void>
  dismissPendingContinue: () => Promise<void>
  liveAsk: PocketApp['liveAsk']
  createPrefsAsk: {
    questionKey: string
    options: { id: string; labelKey: string }[]
    remember: boolean
    setRemember: (next: boolean) => void
    answer: (raw: string) => void
    dismiss: () => void
  } | null
  createBriefActive: boolean
  createBrief: {
    recap: string
    followUps: CreatePrefId[]
    loading: boolean
    minutesMin: number
    minutesMax: number
  } | null
  confirmCreateBrief: () => void
  ideaBusy: boolean
  sendPending: boolean
  onErrors: (errors: RuntimeErrorPayload[]) => void
  enqueueCreateNote: (text: string) => void
  createNoteNoted: boolean
  submitCreatePlan: () => boolean
  createSessionRuntime: CreateSessionRuntime
  planCountdownLease?: import('../../../lib/studio/planCountdownLease.ts').PlanCountdownLease
  makeFollowUpSentRevision: number | null
  writeFirstAwaitingRevision: number | null
}
