import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type Dispatch,
  type MutableRefObject,
  type SetStateAction,
} from 'react'
import { createEmptyApp, getApp, hydrateListedApp } from '../lib/db'
import { armStudioRequest, loadStudioRequest, takeStudioLogin } from '../lib/firstRun/studioLogin.ts'
import { armShareAutoSubmit } from '../lib/shareCompose.ts'
import { requestStudioLiveLimitConfirm } from '../components/StudioLiveLimitHost'
import { getCloudSessionToken, isCloudEnabled } from '../lib/cloud/index.ts'
import { aiGuidance, offersOfficialLogin } from '../lib/firstRun/aiGuidance.ts'
import {
  ensureGatewayFiber,
  ensureHostPluginFetch,
} from '../lib/capability/index.ts'
import {
  canOpenStudioWithoutHydrate,
  pickStudioOpenApp,
  shouldDiscardPendingCreate,
  shouldKeepCreateDiscussion,
} from '../lib/lazyCreate'
import { isEmptyStarterApp } from '../lib/studio/emptyStarter.ts'
import {
  adoptStudioHydrateSnapshot,
  shouldAdoptAppSnapshot,
} from '../lib/studioPersist.ts'
import {
  clearStudioSessionIf,
  isStudioSessionLive,
  listStudioSessions,
  publishStudioSession,
  readStudioSession,
  reconcileForegroundSwitchRow,
  resolveStudioLiveLimitGate,
  shouldDropStudioSessionOnParkCancel,
  shouldHoldPendingCreate,
} from '../lib/studio/session.ts'
import { readStudioRunLease } from '../lib/studioRunLease.ts'
import { clearOpenViaHome } from '../lib/studio/openViaHome.ts'
import {
  homeStudioSnapshotFromLease,
  shouldHydrateHomeStudioFromLease,
} from '../lib/studioRunResume.ts'
import {
  isStudioAgentNativeAvailable,
  studioAgentStatus,
} from '../lib/studioAgentNative.ts'
import {
  hasSavedOwnAiKey,
  hasStudioGenerationPath,
  readDefaultOnDeviceStackReady,
  studioCreateConnectTarget,
} from '../lib/firstRun/connect.ts'
import { requestHostConfirm } from '../lib/hostDialog.ts'
import { requestMissingAiNavigateConfirm } from '../lib/firstRun/missingAiNavigateConfirm.ts'
import { hasLocalAppStudioModel } from '../lib/studio/createOffline.ts'
import { isByokUiEnabled } from '../lib/cloud/byokUi.ts'
import { welcomePrefersOfficialCloud } from '../lib/cloud/preferOfficialCloud.ts'
import {
  readIntlDevSetup,
  settingsPageForIntlDevSetup,
} from '../lib/intlSetup/devSetup.ts'
import type { CreateReplayFixture } from '../lib/studio/createReplayTypes.ts'
import {
  createReplayBoundAppId,
  isCreateReplayActive,
} from '../lib/studio/replayChatRegistry.ts'
import { mergePreservedCreatePlan } from '../lib/studio/createPlan.ts'
import {
  bindParkedOverlayReplayInstaller,
  loadParkedOverlayReplays,
  publishParkedOverlayReplays,
  startParkedOverlayReplayFromQuery,
  type ParkedOverlayReplayId,
} from '../lib/studio/parkedOverlayReplay.ts'
import { loadSettings, markOnboardingDone } from '../lib/settings'
import { recordAndSoftMessage } from '../lib/diagnostics/userFacingError'
import { reportShellDebug } from '../lib/diagnostics/shellDebug'
import {
  commitHostOrientationSafe,
  resolveStudioOrientationCommand,
} from '../lib/preferredOrientation'
import type { PickedImage } from '../lib/pickImageFiles'
import {
  resolveStudioAutoSubmit,
  resolveStudioOpenChat,
  type StudioIntent,
} from '../lib/studioPanel'
import { writeHomeSnapshot } from '../lib/homeSnapshot.ts'
import { appendVoiceChatHandoff, homeHandoffSeed } from '../lib/voiceChat/store.ts'
import type { AppPresentation } from '../lib/appSurface'
import type { AppView, HostShellView, PocketApp } from '../types'
import type {
  PocketHistoryExtras,
  StudioLeaveRevealHost,
} from '../lib/navHistory'
import type { useT } from '../lib/i18n/react'

type Translate = ReturnType<typeof useT>

export type StudioSessionRecord = {
  app: PocketApp
  launchId: number
  parked: boolean
  openedFromRun: boolean
  intent: StudioIntent
  openChat: boolean
  seedDraft: string
  seedImages: PickedImage[]
  autoSubmit: boolean
  /** Home handoff: show an idea card from the seed, without a direction menu. */
  ideaHandoff?: boolean
}

let nextStudioLaunchSerial = 1

function allocLaunchId(): number {
  nextStudioLaunchSerial += 1
  return nextStudioLaunchSerial
}

export function useStudioLauncher(opts: {
  navigateView: (
    next: AppView,
    mode?: 'push' | 'replace',
    extras?: PocketHistoryExtras,
  ) => void
  view: HostShellView
  viewRef: MutableRefObject<HostShellView>
  activeIdRef: MutableRefObject<string | null>
  clearShellTab: () => void
  setActiveId: Dispatch<SetStateAction<string | null>>
  setActiveApp: Dispatch<SetStateAction<PocketApp | null>>
  setAppPresentation: (next: AppPresentation) => void
  setApps: Dispatch<SetStateAction<PocketApp[]>>
  setShellNavError: Dispatch<SetStateAction<string>>
  t: Translate
  /** Capture host under Studio for sync leave paint (catalog-scale). */
  readLeaveReveal?: () => StudioLeaveRevealHost | null
}) {
  const {
    navigateView,
    view,
    viewRef,
    activeIdRef,
    clearShellTab,
    setActiveId,
    setActiveApp,
    setAppPresentation,
    setApps,
    setShellNavError,
    t,
    readLeaveReveal,
  } = opts

  const [studioSessions, setStudioSessions] = useState<
    Record<string, StudioSessionRecord>
  >({})
  const studioSessionsRef = useRef(studioSessions)
  studioSessionsRef.current = studioSessions
  const openingStudioRef = useRef(false)

  const [pendingDraftApp, setPendingDraftApp] = useState<PocketApp | null>(null)
  const [quickCreateBusy, setQuickCreateBusy] = useState(false)
  const [pendingCreateId, setPendingCreateId] = useState<string | null>(null)
  const pendingCreateIdRef = useRef<string | null>(null)
  pendingCreateIdRef.current = pendingCreateId
  const committingCreateIdRef = useRef<string | null>(null)
  const studioOpenedFromRunRef = useRef(false)
  const [studioOpenedFromRun, setStudioOpenedFromRun] = useState(false)
  const studioLeaveRevealRef = useRef<StudioLeaveRevealHost | null>(null)
  const listSessionParkRows = useCallback(
    () =>
      Object.entries(studioSessionsRef.current).map(([appId, row]) => ({
        appId,
        parked: row.parked,
      })),
    [],
  )

  const applyParkSessionState = useCallback((appId: string) => {
    setStudioSessions((prev) => {
      const row = prev[appId]
      if (!row || row.parked) return prev
      return { ...prev, [appId]: { ...row, parked: true } }
    })
  }, [])

  const dropSession = useCallback((appId: string) => {
    setStudioSessions((prev) => {
      if (!prev[appId]) return prev
      const next = { ...prev }
      delete next[appId]
      return next
    })
    clearStudioSessionIf(appId)
    // Cassette is bound to one create session — only that drop clears it.
    if (isCreateReplayActive()) {
      const bound = createReplayBoundAppId()
      if (bound === appId) {
        void import('../lib/studio/createReplay.ts').then((m) => {
          m.uninstallCreateReplay()
        })
      }
    }
  }, [])

  /** Live-limit dialog only — does not set `parked` (leave navigates first). */
  const confirmParkIfNeeded = useCallback(
    (appId: string): boolean | Promise<boolean> => {
      const gate = resolveStudioLiveLimitGate({
        reason: 'park',
        appId,
        sessions: listSessionParkRows(),
      })
      // Sync true: leaveStudioForeground must navigate in the same turn.
      if (!gate.needed) return true
      return requestStudioLiveLimitConfirm({
        projected: gate.projected,
        limit: gate.limit,
        reason: gate.reason,
      })
    },
    [listSessionParkRows],
  )

  const confirmAndApplyPark = useCallback(
    async (appId: string): Promise<boolean> => {
      const ok = await confirmParkIfNeeded(appId)
      if (!ok) return false
      applyParkSessionState(appId)
      return true
    },
    [applyParkSessionState, confirmParkIfNeeded],
  )

  /** Product A — cancel: stay in Studio, caller must not navigate. */
  const parkStudioSessionExplicit = useCallback(
    async (appId: string): Promise<boolean> => confirmAndApplyPark(appId),
    [confirmAndApplyPark],
  )

  /** Product B1 — cancel: drop session (user already left Studio view). */
  const parkStudioSessionReconcile = useCallback(
    async (appId: string): Promise<boolean> => {
      const ok = await confirmAndApplyPark(appId)
      if (!ok && shouldDropStudioSessionOnParkCancel('reconcile')) {
        dropSession(appId)
      }
      return ok
    },
    [confirmAndApplyPark, dropSession],
  )

  const parkSession = parkStudioSessionExplicit

  const parkIfLiveElseDropSessionExplicit = useCallback(
    async (appId: string): Promise<boolean> => {
      if (isStudioSessionLive(readStudioSession(appId))) {
        return parkStudioSessionExplicit(appId)
      }
      dropSession(appId)
      return true
    },
    [dropSession, parkStudioSessionExplicit],
  )

  const parkIfLiveElseDropSession = parkIfLiveElseDropSessionExplicit

  const handleStudioAppChange = useCallback((next: PocketApp) => {
    const withPreservedPlan = (prevPlan: PocketApp['createPlan'] | undefined) => {
      const createPlan = mergePreservedCreatePlan(prevPlan, next.createPlan)
      return createPlan !== next.createPlan ? { ...next, createPlan } : next
    }
    setStudioSessions((prev) => {
      const row = prev[next.id]
      if (!row) return prev
      if (row.app === next) return prev
      const app = withPreservedPlan(row.app.createPlan)
      return { ...prev, [next.id]: { ...row, app } }
    })
    setActiveApp((cur) =>
      cur && cur.id === next.id ? withPreservedPlan(cur.createPlan) : cur,
    )
    if (pendingCreateIdRef.current === next.id) {
      setPendingDraftApp((cur) =>
        withPreservedPlan(cur?.id === next.id ? cur.createPlan : undefined),
      )
      if (next.createPending !== true) {
        setPendingCreateId((cur) => (cur === next.id ? null : cur))
      }
      setApps((prev) => {
        const i = prev.findIndex((a) => a.id === next.id)
        if (i < 0) {
          const added = [...prev, withPreservedPlan(undefined)]
          writeHomeSnapshot(added)
          return added
        }
        const app = withPreservedPlan(prev[i].createPlan)
        if (prev[i] === app) return prev
        const copy = prev.slice()
        copy[i] = app
        // Snapshot when the create first becomes a home icon (createPending cleared).
        if (prev[i]!.createPending === true && app.createPending !== true) {
          writeHomeSnapshot(copy)
        }
        return copy
      })
      return
    }
    setApps((prev) => {
      const i = prev.findIndex((a) => a.id === next.id)
      if (i < 0) {
        const added = [...prev, next]
        writeHomeSnapshot(added)
        return added
      }
      const app = withPreservedPlan(prev[i].createPlan)
      if (prev[i] === app) return prev
      const copy = prev.slice()
      copy[i] = app
      if (prev[i]!.createPending === true && app.createPending !== true) {
        writeHomeSnapshot(copy)
      }
      return copy
    })
  }, [setActiveApp, setApps])

  const handlePendingCreateCommitStart = useCallback((app: PocketApp) => {
    committingCreateIdRef.current = app.id
  }, [])

  const installParkedOverlayReplay = useCallback(
    (id: ParkedOverlayReplayId = 'edge') => {
      if (import.meta.env.DEV !== true) return false
      const fixtures = loadParkedOverlayReplays(id)
      setApps((prev) => {
        const ids = new Set(prev.map((app) => app.id))
        const extra = fixtures.map((fixture) => fixture.app).filter((app) => !ids.has(app.id))
        return extra.length > 0 ? [...prev, ...extra] : prev
      })
      setStudioSessions((prev) => {
        let next = prev
        let changed = false
        for (const fixture of fixtures) {
          const existing = next[fixture.app.id]
          if (existing?.parked) continue
          if (!changed) {
            next = { ...next }
            changed = true
          }
          next[fixture.app.id] = {
            app: fixture.app,
            launchId: existing?.launchId ?? allocLaunchId(),
            parked: true,
            openedFromRun: false,
            intent: 'edit',
            openChat: false,
            seedDraft: '',
            seedImages: [],
            autoSubmit: false,
          }
        }
        return changed ? next : prev
      })
      publishParkedOverlayReplays(fixtures)
      if (viewRef.current !== 'home') {
        navigateView('home', 'replace')
      }
      return true
    },
    [navigateView, setApps, viewRef],
  )

  useEffect(() => {
    if (import.meta.env.DEV !== true) return
    bindParkedOverlayReplayInstaller(() => installParkedOverlayReplay('edge'))
    return () => bindParkedOverlayReplayInstaller(null)
  }, [installParkedOverlayReplay])

  useEffect(() => {
    const id = startParkedOverlayReplayFromQuery()
    if (!id) return
    installParkedOverlayReplay(id)
  }, [installParkedOverlayReplay])

  const handlePendingCreateCommitted = useCallback((app: PocketApp) => {
    // 从首页对话来的创作：应用第一次真正落盘后，才在首页留一行「已开始创作」，
    // 避免首页上的链接指向一个还没存下来的应用。
    if (app.conversationOrigin?.source === 'home') appendVoiceChatHandoff(app.id)
    committingCreateIdRef.current = app.id
    setPendingCreateId((cur) => (cur === app.id ? null : cur))
    setApps((prev) => {
      const i = prev.findIndex((a) => a.id === app.id)
      const next = i < 0 ? [...prev, app] : (() => {
        const copy = prev.slice()
        copy[i] = app
        return copy
      })()
      // Snapshot now so goHome / cold paint already include the new icon.
      writeHomeSnapshot(next)
      return next
    })
  }, [setApps])

  useEffect(() => {
    if (
      view === 'studio' ||
      view === 'scene' ||
      view === 'home' ||
      view === 'library' ||
      view === 'chat' ||
      view === 'discover'
    ) {
      return
    }
    const parkedIds = Object.values(studioSessionsRef.current)
      .filter((row) => row.parked)
      .map((row) => row.app.id)
    if (
      shouldHoldPendingCreate({
        parkedAppIds: parkedIds,
        snapshots: listStudioSessions(),
      })
    ) {
      return
    }
    const pending = pendingCreateIdRef.current
    const draft = pendingDraftApp
    const keepDiscussion =
      draft != null &&
      draft.id === pending &&
      shouldKeepCreateDiscussion(draft)
    if (
      !shouldDiscardPendingCreate({
        pendingId: pending,
        committingId: committingCreateIdRef.current,
        keep: keepDiscussion,
      })
    ) {
      return
    }
    setPendingCreateId(null)
    setPendingDraftApp(null)
    setActiveId((id) => (id === pending ? null : id))
  }, [view, setActiveId, studioSessions, pendingDraftApp])

  useEffect(() => {
    const hydrateFromLease = async () => {
      if (typeof document !== 'undefined' && document.hidden) return
      const lease = readStudioRunLease()
      if (!lease?.appId || !lease.nativeRunId) return
      if (studioSessionsRef.current[lease.appId]) return
      if (!isStudioAgentNativeAvailable()) return
      const st = studioAgentStatus(lease.nativeRunId)
      if (
        !shouldHydrateHomeStudioFromLease({
          hasSession: false,
          nativePhase: st?.phase,
          leaseAppId: lease.appId,
        })
      ) {
        return
      }
      if (st?.phase !== 'running' && st?.phase !== 'awaiting_user') return
      const app = await getApp(lease.appId)
      if (!app) return
      if (studioSessionsRef.current[app.id]) return
      setStudioSessions((prev) => {
        if (prev[app.id]) return prev
        return {
          ...prev,
          [app.id]: {
            app,
            launchId: allocLaunchId(),
            parked: true,
            openedFromRun: false,
            intent: 'edit',
            openChat: false,
            seedDraft: '',
            seedImages: [],
            autoSubmit: false,
          },
        }
      })
      const speechAsk = app.pendingAsk?.question
        ? {
            question: app.pendingAsk.question,
            options: app.pendingAsk.options,
            purpose: app.pendingAsk.purpose,
            acceptLabel: app.pendingAsk.acceptLabel,
            ...(app.pendingAsk.rows?.length ? { rows: app.pendingAsk.rows } : {}),
          }
        : app.liveAsk?.question
          ? {
              question: app.liveAsk.question,
              options: app.liveAsk.options,
              purpose: app.liveAsk.purpose,
              ...(app.liveAsk.rows?.length ? { rows: app.liveAsk.rows } : {}),
            }
          : st.pendingAsk?.question
            ? {
                question: st.pendingAsk.question,
                options: st.pendingAsk.options,
                purpose: st.pendingAsk.purpose,
                ...(st.pendingAsk.rows?.length
                  ? { rows: st.pendingAsk.rows }
                  : {}),
              }
            : st.liveAsk?.question
              ? {
                  question: st.liveAsk.question,
                  options: st.liveAsk.options,
                  purpose: st.liveAsk.purpose,
                  ...(st.liveAsk.rows?.length ? { rows: st.liveAsk.rows } : {}),
                }
              : null
      publishStudioSession(
        app.id,
        homeStudioSnapshotFromLease({
          appId: app.id,
          appName: app.name,
          nativePhase: st.phase,
          pendingContinue: Boolean(app.pendingContinue),
          speechAsk,
        }),
      )
    }
    void hydrateFromLease()
    const onVis = () => {
      if (!document.hidden) void hydrateFromLease()
    }
    document.addEventListener('visibilitychange', onVis)
    return () => document.removeEventListener('visibilitychange', onVis)
  }, [])

  const openStudio = (
    app: PocketApp,
    openOpts?: {
      openChat?: boolean
      seedDraft?: string
      seedImages?: PickedImage[]
      intent?: StudioIntent
      autoSubmit?: boolean
      ideaHandoff?: boolean
    },
  ) => {
    void openStudioInner(app, openOpts)
  }

  useEffect(() => {
    if (view !== 'scene' && view !== 'home') return
    void (async () => {
      const ticket = takeStudioLogin(Boolean(getCloudSessionToken()))
      if (!ticket) return
      const request = await loadStudioRequest(ticket)
      if (!request) return
      const app = await getApp(request.appId)
      if (!app || app.createdAt !== request.createdAt) {
        setShellNavError(t('errors.home.appNotFound'))
        return
      }
      if (viewRef.current !== view || openingStudioRef.current) return
      armStudioRequest(ticket, request)
      openStudio(app, { intent: 'edit', openChat: true, seedDraft: request.text, seedImages: request.images, autoSubmit: false })
    })().catch((err) => {
      console.error('Studio login return', err)
      setShellNavError(t('studio.login.restoreFailed'))
    })
  }, [view])

  const openStudioInner = async (
    app: PocketApp,
    openOpts?: {
      openChat?: boolean
      seedDraft?: string
      seedImages?: PickedImage[]
      intent?: StudioIntent
      autoSubmit?: boolean
      ideaHandoff?: boolean
    },
  ) => {
    if (openingStudioRef.current) return
    openingStudioRef.current = true
    try {
      // Cancel Home「使用」pulse — otherwise a delayed openRun covers this Studio.
      clearOpenViaHome()
      markOnboardingDone()
      const fromView = viewRef.current
      const sessionAppIds = Object.keys(studioSessionsRef.current)
      const liveLimit = resolveStudioLiveLimitGate({
        reason: 'open',
        sessionAppIds,
        activeId: activeIdRef.current,
        fromViewIsStudio: fromView === 'studio',
        targetAppId: app.id,
      })
      if (liveLimit.needed) {
        const ok = await requestStudioLiveLimitConfirm({
          projected: liveLimit.projected,
          limit: liveLimit.limit,
          reason: liveLimit.reason,
        })
        if (!ok) return
      }
      const intent = openOpts?.intent ?? (openOpts?.openChat ? 'draft' : 'edit')
      const memory =
        studioSessionsRef.current[app.id]?.app ??
        (pendingCreateIdRef.current === app.id ? pendingDraftApp : null)
      const picked = pickStudioOpenApp(app, memory)
      // Navigate on the listed/memory row first — awaiting disk hydrate here
      // blocked chats→studio for seconds at catalog scale.
      const sessionApp = picked
      const needsHydrate = !canOpenStudioWithoutHydrate(sessionApp) || isEmptyStarterApp(sessionApp.files)
      // Register pending only after the live-limit gate, in the same turn as
      // navigate — otherwise chats list flashes「未命名应用」while awaiting.
      if (intent === 'new') {
        committingCreateIdRef.current = null
        pendingCreateIdRef.current = sessionApp.id
        setPendingCreateId(sessionApp.id)
        setPendingDraftApp(sessionApp)
      }
      const fromRun = fromView === 'run'
      studioOpenedFromRunRef.current = fromRun
      setStudioOpenedFromRun(fromRun)
      studioLeaveRevealRef.current = readLeaveReveal?.() ?? null
      const openChat = resolveStudioOpenChat(intent, openOpts?.openChat)
      const seedDraft = openOpts?.seedDraft ?? ''
      const seedImages = openOpts?.seedImages ?? []
      const autoSubmit = resolveStudioAutoSubmit({
        seedDraft,
        autoSubmit: openOpts?.autoSubmit,
        ideaHandoff: openOpts?.ideaHandoff,
      })
      setStudioSessions((prev) => {
        const next = { ...prev }
        if (fromView === 'studio') {
          const curId = activeIdRef.current
          if (curId) {
            reconcileForegroundSwitchRow(next, curId, sessionApp.id)
          }
        }
        const existing = next[sessionApp.id]
        const bumpLaunch = Boolean(
          seedDraft || seedImages.length > 0 || !existing,
        )
        next[sessionApp.id] = {
          app: sessionApp,
          launchId: bumpLaunch
            ? allocLaunchId()
            : (existing?.launchId ?? allocLaunchId()),
          parked: false,
          openedFromRun: fromRun,
          intent,
          openChat,
          seedDraft,
          seedImages,
          autoSubmit,
          ideaHandoff: openOpts?.ideaHandoff === true,
        }
        if (autoSubmit) {
          armShareAutoSubmit(sessionApp.id, seedDraft)
        }
        return next
      })

      setAppPresentation('workbench')
      commitHostOrientationSafe(resolveStudioOrientationCommand(), (err) => {
        console.error('[pocket] preferredOrientation', err)
      })
      clearShellTab()
      setActiveId(sessionApp.id)
      setActiveApp(sessionApp)
      // Dynamic: createReplay must stay out of cold-start (direction catalog).
      void import('../lib/studio/createReplay.ts').then((m) => {
        m.reconcileCreateReplayForStudioOpen(sessionApp)
      })
      navigateView('studio')
      reportShellDebug({
        phase: 'open_studio',
        appId: sessionApp.id,
        tags: [openChat ? 'open-chat' : 'no-chat'],
        data: {
          preferredOrientation: sessionApp.preferredOrientation ?? 'any',
          fromView,
          deferredHydrate: needsHydrate,
          parkedCount: Object.values(studioSessionsRef.current).filter(
            (row) => row.parked,
          ).length,
        },
      })
      const hydrateId = sessionApp.id
      // After the process page paints the catalog tail — then disk + host fibers.
      const afterFirstPaint = () => {
        ensureGatewayFiber()
        void ensureHostPluginFetch()
        if (needsHydrate) {
        void hydrateListedApp(sessionApp).then((full) => {
            if (!full) {
              if (activeIdRef.current === hydrateId) {
                setShellNavError(t('errors.home.appNotFound'))
              }
              return
            }
            if (activeIdRef.current !== hydrateId) return
            const listedNow = studioSessionsRef.current[hydrateId]?.app
            if (!listedNow) return
            const thinListed = Object.keys(listedNow.files || {}).length === 0
            if (!thinListed && !shouldAdoptAppSnapshot(listedNow, full)) return
            const adopted = adoptStudioHydrateSnapshot(listedNow, full)
            setActiveApp(adopted)
            setStudioSessions((prev) => {
              const row = prev[hydrateId]
              if (!row) return prev
              const rowThin = Object.keys(row.app.files || {}).length === 0
              if (!rowThin && !shouldAdoptAppSnapshot(row.app, full)) return prev
              const app = adoptStudioHydrateSnapshot(row.app, full)
              if (app === row.app) return prev
              return {
                ...prev,
                [hydrateId]: { ...row, app },
              }
            })
            if (pendingCreateIdRef.current === hydrateId) {
              setPendingDraftApp(full)
            }
          })
        }
      }
      if (typeof requestAnimationFrame === 'function') {
        requestAnimationFrame(() => {
          window.setTimeout(afterFirstPaint, 0)
        })
      } else {
        window.setTimeout(afterFirstPaint, 0)
      }
    } finally {
      openingStudioRef.current = false
    }
  }

  const beginNewAppStudio = (opts?: {
    seedDraft?: string
    autoSubmit?: boolean
    /** 首页想点子：创作台按 seedDraft 直接出想法卡。具体制作不要传。 */
    ideaHandoff?: boolean
    name?: string
    /** 从首页对话点「创建」：新应用带上首页的时间区间与续接要点。 */
    fromHomeChat?: boolean
    /** Official 做同款 card id; the app keeps it until the recording finishes. */
    productRemixReplayId?: string
    /** Loaded promo fixture; installed sync for the new app before Studio opens. */
    productRemixFixture?: CreateReplayFixture
  }) => {
    const remixId = opts?.productRemixReplayId?.trim()
    const hasRemixFixture = Boolean(remixId && opts?.productRemixFixture)
    // Official 做同款 installs its own scripted LLM — do not require cloud/BYOK first.
    if (
      !hasRemixFixture &&
      !isCreateReplayActive() &&
      !hasStudioGenerationPath({
        hasSession: Boolean(getCloudSessionToken()),
        hasOwnKey: hasSavedOwnAiKey(loadSettings()),
        onDeviceReady:
          readDefaultOnDeviceStackReady() || hasLocalAppStudioModel(),
      })
    ) {
      setShellNavError('')
      void (async () => {
        const devMode = readIntlDevSetup()
        const canSignIn = offersOfficialLogin()
        const guide = aiGuidance()
        const target = studioCreateConnectTarget({
          hasGenerationPath: false,
          byokUiEnabled: isByokUiEnabled(),
          cloudEnabled: canSignIn && isCloudEnabled(),
          hasSession: Boolean(getCloudSessionToken()),
          preferOfficialCloudBuild: welcomePrefersOfficialCloud(),
          officialProfile: canSignIn,
        })
        const login = target === 'account' && devMode !== 'computer'
        const go = login ? await requestHostConfirm({
          title: t('studio.login.title'),
          body: t('studio.login.create'),
          confirmLabel: t('studio.login.confirm'),
        }) : devMode === 'computer' ? await requestMissingAiNavigateConfirm(t) : await requestHostConfirm({
          title: t('studio.connectGate.title'),
          body: t(guide.body),
          confirmLabel: t(guide.action),
        })
        if (!go) return
        if (devMode === 'computer') {
          navigateView('settings', 'push', {
            settingsPage: settingsPageForIntlDevSetup(devMode),
          })
          return
        }
        if (target === 'invite') {
          navigateView('invite', 'push')
        } else if (target === 'account') {
          navigateView('settings', 'push', { settingsPage: 'online-account' })
        } else {
          navigateView('settings', 'push', { settingsPage: guide.page })
        }
      })()
      return
    }
    void (async () => {
      const requestedName = opts?.name?.trim()
      const created = createEmptyApp(requestedName || t('library.apps.defaultName'))
      created.nameIsAutomatic = !requestedName
      const replay = await import('../lib/studio/createReplay.ts')
      if (hasRemixFixture && remixId && opts?.productRemixFixture) {
        replay.installProductRemixReplayForApp(
          opts.productRemixFixture,
          created.id,
          remixId,
        )
      } else {
        replay.uninstallLingeringProductCassetteUnlessApp(created.id)
      }
      const empty: PocketApp = remixId
        ? { ...created, productRemixReplayId: remixId }
        : created
      const app: PocketApp = opts?.fromHomeChat
        ? (() => {
            const handoff = homeHandoffSeed()
            return {
              ...empty,
              conversationOrigin: handoff.origin,
              ...(handoff.seed ? { pendingSegmentSeed: handoff.seed } : {}),
            }
          })()
        : empty
      openStudio(app, {
        intent: 'new',
        openChat: true,
        seedDraft: opts?.seedDraft,
        autoSubmit: opts?.autoSubmit,
        ideaHandoff: opts?.ideaHandoff === true,
      })
    })()
  }

  /** 首页对话里「打开创作」：按应用 id 打开已有创作。应用不存在时显示错误。 */
  const openHomeHandoffApp = async (appId: string) => {
    try {
      const app = await getApp(appId)
      if (!app) {
        setShellNavError(t('errors.home.appNotFound'))
        return
      }
      openStudio(app, { openChat: true })
    } catch (err) {
      setShellNavError(
        recordAndSoftMessage(err, {
          kind: 'host',
          tags: ['library', 'home-handoff'],
        }),
      )
    }
  }

  const quickCreate = () => {
    if (quickCreateBusy) return
    setQuickCreateBusy(true)
    setShellNavError('')
    try {
      beginNewAppStudio()
    } catch (err) {
      setShellNavError(
        recordAndSoftMessage(err, {
          kind: 'host',
          tags: ['library', 'quick-create'],
        }),
      )
    } finally {
      setQuickCreateBusy(false)
    }
  }

  return {
    studioSessions,
    setStudioSessions,
    parkSession,
    parkStudioSessionExplicit,
    parkStudioSessionReconcile,
    confirmParkIfNeeded,
    applyParkSessionState,
    dropSession,
    parkIfLiveElseDropSession,
    parkIfLiveElseDropSessionExplicit,
    pendingDraftApp,
    quickCreateBusy,
    pendingCreateId,
    setPendingCreateId,
    pendingCreateIdRef,
    committingCreateIdRef,
    handleStudioAppChange,
    handlePendingCreateCommitStart,
    handlePendingCreateCommitted,
    openStudio,
    studioOpenedFromRun,
    studioOpenedFromRunRef,
    studioLeaveRevealRef,
    beginNewAppStudio,
    openHomeHandoffApp,
    quickCreate,
  }
}
