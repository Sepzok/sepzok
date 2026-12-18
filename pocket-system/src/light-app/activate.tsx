/**
 * Light-app registration: pages, commands, stages, bodies, icons, session actions.
 */
import './light-app.css'
import {
  activateAttachment,
  deactivateAttachment,
} from '../lib/agent/attachmentStack.ts'
import {
  agentCompanionApi,
  companionPageApi,
  quickCommandsApi,
} from '../lib/studio/agentCompanion.ts'
import { isHostSpaceActive } from '../lib/capability/context.ts'
import { HOST_SPACES } from '../lib/capability/hostPlugins.ts'
import { LOCALE_CHANGE_EVENT, getLocale, t } from '../lib/i18n/runtime.ts'
import { hasCreateConversationProgress } from '../lib/studio/createImTurns.ts'
import { createMakePhase, hasUsableCreatePlan } from '../lib/studio/createPlan.ts'
import {
  createPageFromLightAppStage,
  isCreateContextSheetPeerStage,
} from '../lib/studio/createContextSheetSegments.ts'
import {
  shouldBounceDismissedIdeaPage,
  shouldShowCreateIdeaStep,
} from '../lib/studio/createSurfaces.ts'
import { registerCompanionPageBody } from '../lib/studio/companionPageBodies.ts'
import {
  registerCommandChrome,
  touchCommandChrome,
  type CommandProgress,
} from '../lib/studio/commandChrome.tsx'
import {
  getCreateFloors,
  subscribeCreateFloors,
} from '../lib/studio/createSurfaceBridge.tsx'
import { LIGHT_APP_PAGE } from '../lib/studio/lightAppPages.ts'
import { setCreatePageOpenSource } from '../lib/studio/createPageOpenSource.ts'
import { getCreateSessionRuntime } from '../lib/studio/createSessionRuntime.ts'
import { bindSessionActions } from '../lib/studio/sessionActions.ts'
import { registerStudioFoot } from '../lib/studio/studioSlots.tsx'
import {
  buildLightAppAttachment,
  LIGHT_APP_ATTACHMENT_ID,
} from '../lib/studio/lightAppAttachment.ts'
import {
  createPreviewMode,
  subscribeCreatePreviewMode,
} from '../lib/studio/createPreviewStack.ts'
import type { StudioPluginHost } from '../lib/studio/studioPluginHost.ts'
import {
  abortCreateIdea,
  confirmCreatePlan,
  confirmHostMake,
  startCreateIdea,
} from './createSession.ts'
import {
  ChatPageIcon,
  HistoryPageIcon,
  IdeaPageIcon,
  MakePageIcon,
  PlanPageIcon,
  PreviewPageIcon,
  RunPageIcon,
} from './icons.tsx'
import {
  LightAppHistoryPage,
  LightAppIdeaPage,
  LightAppPlanPage,
  LightAppPreviewPage,
} from './pages.tsx'

export const LIGHT_APP_OWNER = 'light-app'

const PAGE = LIGHT_APP_PAGE

const STAGE = PAGE

/** Index of the step the work is in: idea, plan, preview, run. */
function currentStepIndex(host: StudioPluginHost): number {
  if (createPreviewMode() === 'fullscreen') return 3
  const app = host.getApp()
  const phase = createMakePhase({ files: app.files, plan: app.createPlan })
  if (phase === 'draft') return 0
  if (phase === 'ready') return 1
  return 2
}

function ideaStepVisible(host: StudioPluginHost): boolean {
  const idea = getCreateFloors(host).idea
  if (!idea) return true
  return shouldShowCreateIdeaStep({
    iterateScope: idea.iterateScope,
    ideaSurfaceActive: idea.ideaSurfaceActive,
  })
}

/** Command ids for the make face; omit idea when that page would be blank. */
function makeFaceCommandIds(host: StudioPluginHost): string[] {
  if (ideaStepVisible(host)) return [...LIGHT_APP_COMMAND_IDS]
  return LIGHT_APP_COMMAND_IDS.filter((id) => id !== 'light-app-open-idea')
}

/** The face that shows where the work stands right now. */
function faceForStep(host: StudioPluginHost, step: number): MakeFace {
  if (step <= 0) return ideaStepVisible(host) ? 'idea' : 'plan'
  if (step >= 2 && host.canRun()) return 'preview'
  return 'plan'
}

/**
 * Where the make tab opens: the face the user last stood on, unless the work
 * moved on since then — then the face that shows the new state.
 */
function makeFaceToOpen(host: StudioPluginHost, latch: ForegroundLatch): MakeFace {
  const step = currentStepIndex(host)
  const last = latch.lastMake
  if (
    last &&
    step <= last.step &&
    (last.face !== 'preview' || host.canRun()) &&
    (last.face !== 'idea' || ideaStepVisible(host))
  ) {
    return last.face
  }
  return faceForStep(host, step)
}

function stepProgress(host: StudioPluginHost, step: number): CommandProgress {
  const at = currentStepIndex(host)
  if (step < at) return 'done'
  return step === at ? 'current' : 'todo'
}

/** Two places: the chat is the base, make holds the steps of the work. */
export const LIGHT_APP_TAB_IDS = [
  'light-app-open-chat',
  'light-app-open-make',
] as const

/** Sections inside the make place, in the order the work goes. */
export const LIGHT_APP_STEP_IDS = [
  'light-app-open-idea',
  'light-app-open-plan',
  'light-app-open-preview',
  'light-app-open-history',
] as const

/** Actions on the sheet head: run is an action on the work, not a step of it. */
export const LIGHT_APP_HEAD_ACTION_IDS = ['light-app-open-run'] as const

export const LIGHT_APP_COMMAND_IDS = [
  ...LIGHT_APP_TAB_IDS,
  ...LIGHT_APP_STEP_IDS,
  ...LIGHT_APP_HEAD_ACTION_IDS,
] as const

type MakeFace = 'idea' | 'plan' | 'preview' | 'history'

let labelsLocale: string | null = null
let localeListenerAttached = false

type ForegroundLatch = {
  /** Make face the user last stood on, and how far the work was then. */
  lastMake: { face: MakeFace; step: number } | null
  ideaDismissed: boolean
  sawCompanionOpen: boolean
  commandsLatched: boolean
  commandsLatchedForApp: string | null
}

function assertAgentCompanionAvailable(): void {
  if (!isHostSpaceActive(HOST_SPACES.uiAgentCompanion)) {
    throw new Error('轻应用需要阶段组合插件')
  }
}

function registerLabels(): void {
  const locale = getLocale()
  if (labelsLocale === locale) return
  labelsLocale = locale
  companionPageApi.register({
    id: PAGE.idea,
    title: t('studio.createIm.ideaPage'),
    presentation: 'modal',
  })
  companionPageApi.register({
    id: PAGE.plan,
    title: t('studio.createIm.plan'),
    presentation: 'modal',
  })
  companionPageApi.register({
    id: PAGE.preview,
    title: t('studio.createPlan.openPreview'),
    presentation: 'modal',
  })
  companionPageApi.register({
    id: PAGE.history,
    title: t('studio.createIm.historyPage'),
    presentation: 'modal',
  })
  companionPageApi.register({
    id: PAGE.chat,
    title: t('studio.createIm.chatPage'),
    presentation: 'modal',
  })
  const commands = [
    {
      id: 'light-app-open-chat',
      label: t('studio.createIm.chatPage'),
      testId: 'create-open-chat',
      opensStage: STAGE.chat,
      tier: 'tab',
    },
    {
      id: 'light-app-open-make',
      label: t('studio.createIm.makeTab'),
      testId: 'create-open-make',
      tier: 'tab',
    },
    {
      id: 'light-app-open-idea',
      label: t('studio.createIm.ideaPage'),
      testId: 'create-open-idea',
      opensStage: STAGE.idea,
      tier: 'step',
    },
    {
      id: 'light-app-open-plan',
      label: t('studio.createIm.plan'),
      testId: 'create-open-plan',
      opensStage: STAGE.plan,
      tier: 'step',
    },
    {
      id: 'light-app-open-preview',
      label: t('studio.createPlan.openPreview'),
      testId: 'create-open-preview',
      opensStage: STAGE.preview,
      tier: 'step',
    },
    {
      id: 'light-app-open-history',
      label: t('studio.createIm.historyPage'),
      testId: 'create-open-history',
      opensStage: STAGE.history,
      tier: 'step',
    },
    {
      id: 'light-app-open-run',
      label: t('studio.createIm.pageRun'),
      testId: 'create-open-run',
      tier: 'head-action',
    },
  ] as const
  for (const cmd of commands) {
    quickCommandsApi.register({ ...cmd, placement: 'foot' })
  }
  // The chat face carries the two tabs. Each make face also carries the steps.
  const stageCommands: Record<string, string[]> = {
    [STAGE.chat]: [...LIGHT_APP_TAB_IDS],
    [STAGE.idea]: [...LIGHT_APP_COMMAND_IDS],
    [STAGE.plan]: [...LIGHT_APP_COMMAND_IDS],
    [STAGE.preview]: [...LIGHT_APP_COMMAND_IDS],
    [STAGE.history]: [...LIGHT_APP_COMMAND_IDS],
  }
  for (const id of [
    STAGE.chat,
    STAGE.idea,
    STAGE.plan,
    STAGE.preview,
    STAGE.history,
  ]) {
    agentCompanionApi.registerStage({
      id,
      pageId: id,
      commandIds: stageCommands[id],
      ownerId: LIGHT_APP_OWNER,
      face: 'peer',
    })
  }
}

function ensureLabels(): void {
  registerLabels()
  if (!localeListenerAttached && typeof window !== 'undefined') {
    localeListenerAttached = true
    window.addEventListener(LOCALE_CHANGE_EVENT, registerLabels)
  }
}

function commandsVisible(host: StudioPluginHost, latch: ForegroundLatch): boolean {
  const app = host.getApp()
  if (latch.commandsLatchedForApp !== app.id) {
    latch.commandsLatchedForApp = app.id
    latch.commandsLatched = false
  }
  const floors = getCreateFloors(host)
  const show =
    hasCreateConversationProgress(app.messages ?? []) ||
    hasUsableCreatePlan(app.createPlan) ||
    floors.previewReady ||
    floors.requestedPage !== 'process' ||
    Boolean(app.conversation?.preview?.trim()) ||
    agentCompanionApi.getActiveStageId()?.startsWith('light-app-') === true
  if (show) latch.commandsLatched = true
  return show || latch.commandsLatched
}

function syncFromHost(host: StudioPluginHost, latch: ForegroundLatch): void {
  ensureLabels()
  const floors = getCreateFloors(host)
  const requested = floors.requestedPage
  if (
    requested === 'idea' ||
    requested === 'plan' ||
    requested === 'preview' ||
    requested === 'history'
  ) {
    latch.lastMake = { face: requested, step: currentStepIndex(host) }
    if (requested === 'idea' && !ideaStepVisible(host)) {
      // The idea face has nothing to show and its step is off the row. Move to
      // the face the work stands on; onDismissPage would collapse the whole sheet.
      floors.onRequestPage('plan')
    } else if (
      shouldBounceDismissedIdeaPage({
        page: requested,
        ideaDismissed: latch.ideaDismissed,
        companionOpen: false,
      })
    ) {
      floors.onDismissPage()
    } else {
      latch.ideaDismissed = false
      const stageId = PAGE[requested]
      if (isCreateContextSheetPeerStage(stageId)) {
        if (agentCompanionApi.getActiveStageId() !== stageId) {
          agentCompanionApi.enter(stageId)
        }
        const open = companionPageApi.getOpen()
        if (open && isCreateContextSheetPeerStage(open.id)) {
          companionPageApi.close()
        }
      }
    }
  } else {
    const stageId = STAGE.chat
    if (agentCompanionApi.getActiveStageId() !== stageId) {
      agentCompanionApi.enter(stageId)
    }
    const open = companionPageApi.getOpen()
    if (open && isCreateContextSheetPeerStage(open.id)) {
      companionPageApi.close()
    }
  }
  if (commandsVisible(host, latch)) {
    // The steps belong to the make tab; the chat tab shows only the two tabs.
    quickCommandsApi.contribute(
      LIGHT_APP_OWNER,
      requested === 'process'
        ? [...LIGHT_APP_TAB_IDS]
        : makeFaceCommandIds(host),
    )
  } else {
    quickCommandsApi.withdraw(LIGHT_APP_OWNER)
  }
}

export function attachLightApp(host: StudioPluginHost): () => void {
  bindSessionActions(host, {
    startIdea: (label, typed, opts) => {
      void startCreateIdea(getCreateSessionRuntime(host), label, typed, opts)
    },
    abortIdea: () => abortCreateIdea(getCreateSessionRuntime(host)),
    confirmPlan: (opts) => confirmCreatePlan(getCreateSessionRuntime(host), opts),
    confirmHostMake: () => confirmHostMake(getCreateSessionRuntime(host)),
  })
  const unregFoot = registerStudioFoot(host, {
    id: LIGHT_APP_OWNER,
    order: 10,
    render: () => getCreateFloors(host).foot,
  })
  return () => {
    unregFoot()
    bindSessionActions(host, null)
  }
}

export function activateLightApp(host: StudioPluginHost, rootLabel?: string): void {
  assertAgentCompanionAvailable()
  ensureLabels()
  const latch: ForegroundLatch = {
    lastMake: null,
    ideaDismissed: false,
    sawCompanionOpen: false,
    commandsLatched: false,
    commandsLatchedForApp: null,
  }
  const unregChrome = [
    registerCommandChrome('light-app-open-chat', {
      icon: <ChatPageIcon />,
      pressed: () => getCreateFloors(host).requestedPage === 'process',
    }),
    registerCommandChrome('light-app-open-make', {
      icon: <MakePageIcon />,
      pressed: () => getCreateFloors(host).requestedPage !== 'process',
      onActivate: () => {
        if (getCreateFloors(host).requestedPage !== 'process') return
        setCreatePageOpenSource('manual')
        agentCompanionApi.enter(PAGE[makeFaceToOpen(host, latch)])
      },
    }),
    registerCommandChrome('light-app-open-idea', {
      icon: <IdeaPageIcon />,
      progress: () => stepProgress(host, 0),
      pressed: () => getCreateFloors(host).requestedPage === 'idea',
    }),
    registerCommandChrome('light-app-open-plan', {
      icon: <PlanPageIcon />,
      progress: () => stepProgress(host, 1),
      pressed: () => getCreateFloors(host).requestedPage === 'plan',
    }),
    registerCommandChrome('light-app-open-preview', {
      icon: <PreviewPageIcon />,
      enabled: () => host.canRun(),
      progress: () => stepProgress(host, 2),
      pressed: () => getCreateFloors(host).requestedPage === 'preview',
    }),
    registerCommandChrome('light-app-open-history', {
      icon: <HistoryPageIcon />,
      pressed: () => getCreateFloors(host).requestedPage === 'history',
    }),
    registerCommandChrome('light-app-open-run', {
      icon: <RunPageIcon />,
      enabled: () => getStudioHostCanRun(host),
      progress: () => stepProgress(host, 3),
      onActivate: () => host.openRun(),
    }),
  ]
  const unregBodies = [
    registerCompanionPageBody(PAGE.idea, () => <LightAppIdeaPage />),
    registerCompanionPageBody(PAGE.plan, () => <LightAppPlanPage />),
    registerCompanionPageBody(PAGE.preview, () => <LightAppPreviewPage />),
    registerCompanionPageBody(PAGE.history, () => <LightAppHistoryPage />),
  ]
  activateAttachment(buildLightAppAttachment(rootLabel))
  let lastStep = currentStepIndex(host)
  const unsubHost = host.subscribe(() => {
    const id = host.getApp().id
    if (latch.commandsLatchedForApp !== id) latch.ideaDismissed = false
    const step = currentStepIndex(host)
    if (step !== lastStep) {
      lastStep = step
      touchCommandChrome()
    }
    syncFromHost(host, latch)
  })
  const unsubRunMode = subscribeCreatePreviewMode(() => {
    lastStep = currentStepIndex(host)
    touchCommandChrome()
  })
  const unsubFloors = subscribeCreateFloors(host, () => syncFromHost(host, latch))
  let lastCompanionStageId: string | null = null
  const unsubStage = agentCompanionApi.subscribe(() => {
    const id = agentCompanionApi.getActiveStageId()
    const page = id ? createPageFromLightAppStage(id) : null
    const left = lastCompanionStageId
    if (left === PAGE.idea && id == null) {
      latch.ideaDismissed = true
    }
    lastCompanionStageId = id
    const floors = getCreateFloors(host)
    // The stage ended (back gesture, host leave) while a peer face was up: the
    // sheet returns to the chat face instead of showing a face with no stage.
    const leftPage = left ? createPageFromLightAppStage(left) : null
    if (id == null && leftPage != null && leftPage !== 'process') {
      if (floors.requestedPage !== 'process') floors.onDismissPage()
      return
    }
    if (!page) return
    // Picking a face on purpose (foot key) clears the empty-idea dismissal.
    if (page === 'idea') latch.ideaDismissed = false
    if (floors.requestedPage !== page) {
      setCreatePageOpenSource('manual')
      floors.onRequestPage(page)
    }
  })
  const unsubPage = companionPageApi.subscribe(() => {
    const open = companionPageApi.getOpen()
    if (open) {
      latch.sawCompanionOpen = true
      return
    }
    if (!latch.sawCompanionOpen) return
    latch.sawCompanionOpen = false
  })
  syncFromHost(host, latch)
  activateLightApp.cleanup = () => {
    unsubHost()
    unsubFloors()
    unsubRunMode()
    unsubPage()
    unsubStage()
    for (const undo of unregBodies) undo()
    for (const undo of unregChrome) undo()
    quickCommandsApi.withdraw(LIGHT_APP_OWNER)
    deactivateAttachment(LIGHT_APP_ATTACHMENT_ID)
    try {
      agentCompanionApi.leave()
    } catch {
      /* already idle */
    }
  }
}

function getStudioHostCanRun(host: StudioPluginHost): boolean {
  return host.canRun()
}

activateLightApp.cleanup = (): void => {}

export function deactivateLightApp(): void {
  activateLightApp.cleanup()
  activateLightApp.cleanup = () => {}
}

export function resetLightAppCompanionForTests(): void {
  labelsLocale = null
  deactivateLightApp()
}