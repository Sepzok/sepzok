import {
  useState,
  useRef,
  type SetStateAction,
} from 'react'
import { isHomeApp } from '../../../lib/homes'
import { resolveHostUiKind } from '../../../lib/hostUiKind.ts'
import {
  resolveCreateLookButton,
} from '../../../lib/studio/createLook.ts'
import {
  collapseCreateWindowToRunningApp,
  resolveCreateModeRunTarget,
  resolveCreateModeOccupancyPreview,
  isCreateModeRunEnabled,
  createPreviewBackMode,
} from '../../../lib/studio/createMobileMode.ts'
import { isCreateRunUnderlayReady } from '../../../lib/studio/createUnderlayRun.ts'
import {
  writeCreatePlanQuoteRef,
  type CreatePlanQuote,
} from '../../../lib/studio/createPlanQuote.ts'
import {
  setCreatePreviewMode,
  createPreviewMode as readCreatePreviewMode,
} from '../../../lib/studio/createPreviewStack.ts'
import {
  createPageForOpen,
  type CreatePageId,
  type CreateStageOccupancy,
  coerceCreatePage,
} from '../../../lib/studio/createSurfaces.ts'
import { isEmptyStarterApp } from '../../../lib/studio/emptyStarter'
import { patchAppName } from '../../../lib/studioPersist'
import type { CreatePlanFootConfirmBridge } from '../CreatePlanPin'

export function useStudioCreatePageState(studioBag: Record<string, any>) {
  const { app } = studioBag
  const [createPage, setCreatePage] = useState<CreatePageId>(() =>
    createPageForOpen(app, { autoSubmit: studioBag.autoSubmit === true }),
  )
  /** Set right before the system reveals the plan page; cleared when it leaves. */
  const planAutoOpenRef = useRef(false)
  const [ideaLuckyResetAt, setIdeaLuckyResetAt] = useState(0)
  const ideaLuckyResetAtRef = useRef(0)
  const [previewUsableLatch, setPreviewUsableLatch] = useState(false)
  const occupancyRef = useRef<CreateStageOccupancy>('process')
  const sawBusyForPreviewRef = useRef(false)
  const prevUsableCreatePlanRef = useRef<boolean | null>(null)
  const createPlanQuoteRef = useRef<CreatePlanQuote | null>(null)
  const [createPlanQuote, setCreatePlanQuoteState] = useState<CreatePlanQuote | null>(
    null,
  )
  const setCreatePlanQuote = (
    next: SetStateAction<CreatePlanQuote | null>,
  ) => {
    setCreatePlanQuoteState(writeCreatePlanQuoteRef(createPlanQuoteRef, next))
  }
  const [autoMakeBanner, setAutoMakeBanner] = useState(false)
  const [keepForegroundBanner, setKeepForegroundBanner] = useState(false)
  const [planFootBridge, setPlanFootBridge] =
    useState<CreatePlanFootConfirmBridge | null>(null)
  const [autoMakePrefOpen, setAutoMakePrefOpen] = useState(false)
  return {
    createPage,
    setCreatePage,
    ideaLuckyResetAt,
    setIdeaLuckyResetAt,
    ideaLuckyResetAtRef,
    previewUsableLatch,
    setPreviewUsableLatch,
    occupancyRef,
    sawBusyForPreviewRef,
    planAutoOpenRef,
    prevUsableCreatePlanRef,
    createPlanQuoteRef,
    createPlanQuote,
    setCreatePlanQuoteState,
    setCreatePlanQuote,
    autoMakeBanner,
    setAutoMakeBanner,
    keepForegroundBanner,
    setKeepForegroundBanner,
    planFootBridge,
    setPlanFootBridge,
    autoMakePrefOpen,
    setAutoMakePrefOpen,
  }
}

export function useStudioCreateNav(studioBag: Record<string, any>) {
  const {
    app,
    appRef,
    createPage,
    ideaScopeOpenRef,
    lookKind,
    nameDraftRef,
    occupancy,
    onAppChange,
    onUseApp,
    panelOpen,
    pendingCreate,
    persistLauncherReveal,
    previewCoversList,
    livePreviewFiles,
    previewUsableLatch,
    setCreateComposerMode,
    setCreateComposerOpen,
    setCreatePage,
    setIdeaBenchOverlay,
    setIdeaScopeOpen,
    setScopeSupplementOpen,
    showCreateSheet,
  } = studioBag
  const dockOpen = panelOpen && !showCreateSheet
  const lookButton = resolveCreateLookButton({
    plan: app.createPlan,
    hasPreview: !isEmptyStarterApp(livePreviewFiles),
    overlayOpen: previewCoversList,
    look: lookKind,
  })
  const persistCreateReveal = () => {
    // Apply name draft into the app ref before reveal. Do not enqueue a
    // separate discussion save on persistChain ahead of reveal (that could
    // sit behind other work).
    const named = patchAppName(appRef.current, nameDraftRef.current)
    appRef.current = named
    onAppChange(named)
    void persistLauncherReveal()
  }
  const createModeRunPending =
    pendingCreate || app.createPending === true
  const createModeRunTarget = resolveCreateModeRunTarget({
    isHomeApp: isHomeApp(app),
  })
  const underlayReady = isCreateRunUnderlayReady({
    files: app.files,
    previewUsableLatch: Boolean(previewUsableLatch),
  })
  const createModeRunEnabled = isCreateModeRunEnabled({
    target: createModeRunTarget,
    occupancyPreview: resolveCreateModeOccupancyPreview({
      occupancyIsPreview: occupancy === 'preview',
      underlayReady,
    }),
    canOpenRun: Boolean(onUseApp),
  })
  const openCreateRun = () => {
    collapseCreateWindowToRunningApp({
      target: createModeRunTarget,
      createPage,
      setCreatePage,
      setCreatePreviewMode,
      persistCreateReveal,
      pendingCreate: createModeRunPending,
      onUseApp: () => {
        if (!onUseApp) return
        onUseApp(app.id)
      },
      persistLauncherReveal,
    })
  }
  const applyCreatePage = (next: CreatePageId) => {
    const id = coerceCreatePage(next)
    // Preview is a context-sheet peer; run stays on the fullscreen companion stage.
    setCreatePage(id)
    // Quiet brief on idea — inspire / supplement only via explicit chips.
    if (id !== 'idea') {
      if (ideaScopeOpenRef.current) {
        setIdeaScopeOpen(false)
        ideaScopeOpenRef.current = false
      }
      setScopeSupplementOpen(false)
    }
    // Always leave notes mode when leaving the idea brief surface; process
    // must not inherit notes or send would only close without posting.
    setCreateComposerMode('chat')
    if (id !== 'process') {
      setCreateComposerOpen(false)
    }
    if (id !== 'idea') {
      setIdeaBenchOverlay('none')
    }
  }
  const leaveCreatePreview = () => {
    const mode = readCreatePreviewMode()
    if (mode === 'fullscreen' || mode === 'framed') {
      setCreatePreviewMode(createPreviewBackMode(mode, resolveHostUiKind()))
      return
    }
    setCreatePage('process')
  }
  return {
    dockOpen,
    lookButton,
    persistCreateReveal,
    createModeRunPending,
    createModeRunTarget,
    createModeRunEnabled,
    openCreateRun,
    applyCreatePage,
    leaveCreatePreview,
  }
}
