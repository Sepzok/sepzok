import { useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { Button } from '../../components/Button'
import type { CreatePlanWorkStatus } from '../../lib/studio/createSurfaces.ts'
import { useT } from '../../lib/i18n/react'
import type { AppSpec } from '../../lib/studio/appSpec.ts'
import { appSpecHasBody } from '../../lib/studio/appSpec.ts'
import type { CreatePlan } from '../../lib/studio/createPlan.ts'
import type { PlanViewMode } from '../../lib/studio/companionShowcase.ts'
import {
  getCompanionShowcaseState,
  patchCompanionShowcase,
  subscribeCompanionShowcase,
} from '../../lib/studio/companionShowcaseStore.ts'
import { registerCompanionPageHead } from '../../lib/studio/companionPageHeads.ts'
import { LIGHT_APP_PAGE } from '../../lib/studio/lightAppPages.ts'
import { CreatePlanChaptersView } from './CreatePlanChaptersView'
import {
  createPlanEdition,
  createPlanUnread,
  hasUsableCreatePlan,
  isCreateExecuting,
  isCreatePlanConfirmed,
  markCreatePlanSeen,
} from '../../lib/studio/createPlan.ts'
import {
  CREATE_PLAN_AUTO_START_WAIT_MS,
  loadCreatePlanAutoMakePref,
  resolveCreatePlanFootChrome,
  saveCreatePlanAutoMakePref,
  shouldAutoStartCreatePlan,
  shouldSendCreatePlanMakeFollowUp,
  subscribeCreatePlanAutoMake,
  type CreatePlanAutoMakeMode,
  type CreatePlanFootChrome,
} from '../../lib/studio/createPlanAutoMake.ts'
import { isManualCreatePageOpenPending } from '../../lib/studio/createPageOpenSource.ts'
import type { CreatePlanQuote } from '../../lib/studio/createPlanQuote.ts'
import type { VisiblePlanActionScope } from '../../lib/createGuide/ideaAppActions.ts'
import { listCreatePlanArchive } from '../../lib/studio/planArchive.ts'
import { isEmptyStarterApp } from '../../lib/studio/emptyStarter.ts'
import type { AppFileMap } from '../../types.ts'
import { CreatePlanPanel } from './CreatePlanPanel'
import { CreateSpecPanel } from './CreateSpecPanel'

/** Plan start / auto-make choices for the shared foot confirm panel. */
export type CreatePlanFootConfirmBridge = {
  chrome: CreatePlanFootChrome
  busy?: boolean
  rememberChecked: boolean
  onRememberChange: (next: boolean) => void
  onAcceptAuto: () => void
  onDeclineManual: () => void
  onRun: () => void
  autoStartWaitStartedAtMs?: number | null
  onCancelAutoStartWait?: () => void
  /** Reset the countdown so auto-start waits another full interval. */
  onHoldAutoStartWait?: () => void
}

export function CreatePlanPin({
  planCountdownLease,
  plan,
  spec,
  files,
  appName = '',
  onChange,
  onConfirm,
  onAutoMakeStarted,
  onPlanFootConfirm,
  busy,
  paused,
  makeFollowUpSentRevision,
  awaitingPlanThenMake,
  onQuote,
  quote,
  scopeActions,
  workStatus = null,
  onViewApp,
}: {
  planCountdownLease?: import('../../lib/studio/planCountdownLease.ts').PlanCountdownLease
  /** Making / done line for a plan page that stays open while the app is made. */
  workStatus?: CreatePlanWorkStatus | null
  onViewApp?: () => void
  plan: CreatePlan | null | undefined
  spec?: AppSpec | null
  files?: AppFileMap
  appName?: string
  onChange: (update: (current: CreatePlan) => CreatePlan) => void
  onConfirm: () => void
  /** Fired when host auto-starts making from a remembered preference. */
  onAutoMakeStarted?: () => void
  /** Lift plan foot chrome into the shared confirm opener (no inline foot bars). */
  onPlanFootConfirm?: (bridge: CreatePlanFootConfirmBridge | null) => void
  busy?: boolean
  paused?: boolean
  makeFollowUpSentRevision?: number | null
  /** Host already sent write-first for this revision; resume make when plan lands. */
  awaitingPlanThenMake?: boolean
  onQuote?: (next: CreatePlanQuote) => void
  quote?: CreatePlanQuote | null
  scopeActions?: VisiblePlanActionScope | null
}) {
  const tr = useT()
  const showcase = useSyncExternalStore(
    subscribeCompanionShowcase,
    getCompanionShowcaseState,
    getCompanionShowcaseState,
  )
  const viewMode: PlanViewMode = showcase.planViewMode
  const setViewMode = (next: PlanViewMode) => {
    patchCompanionShowcase({ planViewMode: next })
  }
  const planRevealing =
    showcase.activeKind === 'plan' &&
    (showcase.phase === 'revealing' || showcase.phase === 'dwell')
  const [mode, setMode] = useState<CreatePlanAutoMakeMode>(
    () => loadCreatePlanAutoMakePref().mode,
  )
  const [rememberChecked, setRememberChecked] = useState(true)
  const [dismissedRevision, setDismissedRevision] = useState<number | null>(
    null,
  )
  /** Auto start was skipped or already sent while this revision is still ready. */
  /**
   * A plan already waiting when the pin first mounts (reopened app, restored
   * session) was written earlier. Opening the page to look must not start it;
   * the foot offers the manual start for that revision instead.
   */
  const [autoHeldRevision, setAutoHeldRevision] = useState<number | null>(() => {
    if (!isManualCreatePageOpenPending()) return null
    if (
      hasUsableCreatePlan(plan) &&
      !isCreatePlanConfirmed(plan) &&
      !isCreateExecuting(plan)
    ) {
      return plan?.revision ?? 0
    }
    return null
  })
  const [busyHeldRevision, setBusyHeldRevision] = useState<number | null>(null)
  const [autoStartWaitStartedAtMs, setAutoStartWaitStartedAtMs] = useState<
    number | null
  >(null)
  const [waitTick, setWaitTick] = useState(0)
  const autoStartedRevisionRef = useRef<number | null>(null)
  const onConfirmRef = useRef(onConfirm)
  onConfirmRef.current = onConfirm
  const onAutoMakeStartedRef = useRef(onAutoMakeStarted)
  onAutoMakeStartedRef.current = onAutoMakeStarted
  const archive = useMemo(
    () => listCreatePlanArchive(files, plan, spec),
    [files, plan, spec],
  )
  const liveSpec =
    createPlanEdition(plan) <= 1 && appSpecHasBody(spec) ? spec : null
  const usable = hasUsableCreatePlan(plan)
  const confirmed = isCreatePlanConfirmed(plan)
  const executing = isCreateExecuting(plan)
  const revision = plan?.revision ?? 0
  const emptyStarter = isEmptyStarterApp(files ?? {})
  const sendMakeFollowUp = shouldSendCreatePlanMakeFollowUp({
    usable,
    executing,
    emptyStarter,
    confirmed,
    awaitingPlanThenMake: Boolean(awaitingPlanThenMake),
    sentRevision: makeFollowUpSentRevision,
    revision,
    busy: Boolean(busy),
    paused: Boolean(paused),
  })
  const shouldAutoStart = shouldAutoStartCreatePlan({
    usable,
    confirmed,
    executing,
    dismissedRevision,
    revision,
    mode,
  })
  const footChrome = resolveCreatePlanFootChrome({
    usable,
    confirmed,
    executing,
    dismissedRevision,
    revision,
    mode,
    emptyStarter,
    busy: Boolean(busy),
    paused: Boolean(paused),
    workStatus: workStatus ?? null,
    autoStartWaitStartedAtMs,
    autoStartHeld:
      (Boolean(busy || paused) && shouldAutoStart && busyHeldRevision === revision) ||
      (autoHeldRevision === revision && !confirmed && !executing),
  })
  const autoWaitGeneration = useRef(0)
  const waitOwner = planCountdownLease?.key()
  const cancelAutoStartWait = () => {
    autoWaitGeneration.current += 1
    if (waitOwner) planCountdownLease?.cancel(waitOwner)
    setAutoStartWaitStartedAtMs(null)
    setAutoHeldRevision(revision)
  }
  const holdAutoStartWait = () => {
    autoWaitGeneration.current += 1
    if (waitOwner) planCountdownLease?.renew(waitOwner)
    setAutoStartWaitStartedAtMs(Date.now())
  }
  useEffect(() => {
    return subscribeCreatePlanAutoMake(() => {
      const next = loadCreatePlanAutoMakePref().mode
      if (next !== 'auto') {
        autoWaitGeneration.current += 1
        planCountdownLease?.cancel()
      }
      setMode(next)
    })
  }, [])

  useEffect(() => {
    if (!onPlanFootConfirm) return
    if (footChrome === 'none') {
      onPlanFootConfirm(null)
      return () => onPlanFootConfirm(null)
    }
    onPlanFootConfirm({
      chrome: footChrome,
      busy,
      rememberChecked,
      onRememberChange: setRememberChecked,
      onAcceptAuto: () => {
        autoStartedRevisionRef.current = revision
        if (rememberChecked) saveCreatePlanAutoMakePref('auto')
        onAutoMakeStartedRef.current?.()
        onConfirmRef.current()
      },
      onDeclineManual: () => {
        if (rememberChecked) {
          saveCreatePlanAutoMakePref('manual')
        } else {
          setDismissedRevision(revision)
        }
      },
      onRun: () => {
        autoStartedRevisionRef.current = null
        setAutoStartWaitStartedAtMs(null)
        onConfirmRef.current()
      },
      autoStartWaitStartedAtMs,
      onCancelAutoStartWait: cancelAutoStartWait,
      onHoldAutoStartWait: holdAutoStartWait,
    })
    return () => onPlanFootConfirm(null)
  }, [
    onPlanFootConfirm,
    footChrome,
    busy,
    rememberChecked,
    revision,
    autoStartWaitStartedAtMs,
    waitTick,
  ])

  useEffect(() => {
    if (!hasUsableCreatePlan(plan) || !plan) return
    if (!createPlanUnread(plan)) return
    onChange((current) => markCreatePlanSeen(current))
  }, [plan, onChange])

  useLayoutEffect(() => {
    if (!(busy || paused)) {
      setBusyHeldRevision(null)
      return
    }
    if (!shouldAutoStart) return
    setBusyHeldRevision((cur) => (cur === revision ? cur : revision))
  }, [busy, paused, shouldAutoStart, revision])

  useLayoutEffect(() => {
    if (busy || paused) {
      setAutoStartWaitStartedAtMs(null)
      return
    }
    if (mode !== 'auto') {
      setAutoStartWaitStartedAtMs(null)
    }
    if (dismissedRevision === revision) {
      setAutoStartWaitStartedAtMs(null)
    }
  }, [busy, paused, mode, dismissedRevision, revision])

  /**
   * Arm the wait clock and send make-follow-up. Expiry confirm is owned by the
   * setTimeout below — waitTick only refreshes the foot label.
   */
  useLayoutEffect(() => {
    if (busy || paused) return
    if (sendMakeFollowUp) {
      setAutoStartWaitStartedAtMs(null)
      onConfirmRef.current()
      return
    }
    const autoStart = shouldAutoStart
    if (autoHeldRevision === revision && autoStart) return
    if (autoStartedRevisionRef.current === revision) {
      setAutoHeldRevision(revision)
      return
    }
    if (!autoStart) {
      setAutoStartWaitStartedAtMs(null)
      return
    }
    if (autoStartWaitStartedAtMs == null) {
      setAutoStartWaitStartedAtMs(Date.now())
    }
  }, [
    autoHeldRevision,
    autoStartWaitStartedAtMs,
    busy,
    paused,
    sendMakeFollowUp,
    shouldAutoStart,
    revision,
  ])

  /** Sole path that fires host confirm when the auto-start wait expires. */
  useEffect(() => {
    if (busy || paused) return
    if (!shouldAutoStart) return
    if (autoHeldRevision === revision) return
    if (autoStartedRevisionRef.current === revision) return
    if (autoStartWaitStartedAtMs == null) return
    if (sendMakeFollowUp) return
    const generation = ++autoWaitGeneration.current
    const owner = planCountdownLease?.key()
    if (owner) planCountdownLease?.renew(owner)
    const leftMs =
      CREATE_PLAN_AUTO_START_WAIT_MS -
      (Date.now() - autoStartWaitStartedAtMs)
    const id = window.setTimeout(() => {
      if (generation !== autoWaitGeneration.current || (owner && !planCountdownLease?.current(owner))) return
      if (autoStartedRevisionRef.current === revision) return
      autoStartedRevisionRef.current = revision
      setBusyHeldRevision(null)
      setAutoStartWaitStartedAtMs(null)
      onAutoMakeStartedRef.current?.()
      onConfirmRef.current()
    }, Math.max(0, leftMs))
    return () => {
      autoWaitGeneration.current += 1
      window.clearTimeout(id)
    }
  }, [
    autoHeldRevision,
    autoStartWaitStartedAtMs,
    busy,
    paused,
    sendMakeFollowUp,
    shouldAutoStart,
    revision,
  ])

  useEffect(() => {
    if (footChrome !== 'wait' || autoStartWaitStartedAtMs == null) return
    const id = window.setInterval(() => {
      setWaitTick((n) => n + 1)
    }, 250)
    return () => window.clearInterval(id)
  }, [footChrome, autoStartWaitStartedAtMs])

  useEffect(() => {
    return registerCompanionPageHead(LIGHT_APP_PAGE.plan, () => (
      <button
        type="button"
        className="studio-plan-view-toggle"
        data-testid="create-plan-view-toggle"
        data-mode={viewMode}
        onClick={() => setViewMode(viewMode === 'steps' ? 'full' : 'steps')}
      >
        {viewMode === 'steps'
          ? tr('studio.createPlan.viewFull')
          : tr('studio.createPlan.viewSteps')}
      </button>
    ))
  }, [viewMode, tr])

  const editionLabel = tr('studio.createPlan.editionNth', {
    n: archive.currentEdition,
  })
  return (
    <section
      className="studio-create-plan-pin"
      data-testid="create-plan-pin"
    >
      {/*
        One slim row: the brand block and the making / done line on the left,
        the edition on the right. No row of its own for either.
      */}
      <header className="studio-create-plan-masthead">
        {workStatus ? (
          <div
            className={`studio-create-plan-work is-${workStatus}`}
            role="status"
            aria-live="polite"
            data-testid="create-plan-work"
            data-state={workStatus}
          >
            <span
              className="studio-create-plan-brand"
              data-testid="create-plan-brand"
            >
              <img
                className="studio-create-plan-brand-logo"
                src="/favicon.svg"
                width={16}
                height={16}
                alt=""
              />
              <span className="studio-create-plan-brand-name">
                {tr('chrome.brand.mark')}
              </span>
            </span>
            <span className="studio-create-plan-work-text">
              {workStatus === 'making'
                ? tr('studio.createPlan.workMaking')
                : tr('studio.createPlan.workDone')}
            </span>
            {workStatus === 'done' && onViewApp ? (
              <Button
                size="sm"
                variant="primary"
                data-testid="create-plan-view-app"
                onClick={onViewApp}
              >
                {tr('studio.createPlan.workView')}
              </Button>
            ) : null}
          </div>
        ) : null}
        <div
          className="studio-create-plan-pin-meta"
          data-testid="create-plan-version"
        >
          <span className="studio-create-plan-version is-static">
            {editionLabel}
          </span>
        </div>
      </header>
      {liveSpec && viewMode === 'full' ? (
        <CreateSpecPanel
          spec={liveSpec}
          readOnly
          onSelect={onQuote}
          selected={quote?.source === 'spec' ? quote : null}
        />
      ) : null}
      {viewMode === 'steps' ? (
        <CreatePlanChaptersView
          key={showcase.planRevealToken}
          plan={plan}
          reveal={planRevealing}
          thinking={planRevealing && showcase.planThinking}
          busy={busy}
          onQuote={onQuote}
          quote={quote?.source === 'plan' ? quote : null}
        />
      ) : (
        <CreatePlanPanel
          plan={plan}
          appName={appName}
          readOnly
          showRunBar={false}
          onQuote={onQuote}
          quote={quote?.source === 'plan' ? quote : null}
          onChange={onChange}
          onConfirm={onConfirm}
          busy={busy}
          scopeActions={scopeActions}
        />
      )}
    </section>
  )
}
