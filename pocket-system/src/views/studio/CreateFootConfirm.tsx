import { observeOverlayLayout, overlayViewport } from '../../lib/ui/observeHostLayout.ts'
import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { Button } from '../../components/Button'
import { pushOverlayBack } from '../../lib/overlayBack.ts'
import { useT } from '../../lib/i18n/react'
import type {
  CreateFootConfirmActionId,
  CreateFootConfirmSurface,
} from '../../lib/studio/createFootConfirm.ts'
import {
  createFootConfirmAskKey,
  createFootConfirmPinnedAutoStartWait,
  createFootConfirmPinnedStart,
  createFootConfirmShowsOpener,
  dismissCreateFootConfirm,
  placeCreateFootConfirmPanel,
} from '../../lib/studio/createFootConfirm.ts'
import {
  CREATE_PLAN_AUTO_START_WAIT_MS,
  createPlanAutoStartWaitSecondsRemaining,
} from '../../lib/studio/createPlanAutoMake.ts'
import {
  StudioAskOptions,
  StudioAskTable,
  type StudioAskHomeActions,
} from './StudioAskHud'
import { StudioAskRemember } from './StudioAskRemember'
import type { StudioAskActions, StudioHudAsk } from './studioModifyTypes'

export type CreateFootConfirmPlanHandlers = {
  busy?: boolean
  rememberChecked: boolean
  onRememberChange: (next: boolean) => void
  onAcceptAuto: () => void
  onDeclineManual: () => void
  onRun: () => void
  autoStartWaitStartedAtMs?: number | null
  onCancelAutoStartWait?: () => void
  onHoldAutoStartWait?: () => void
  onOpenInput: () => void
  onCancelInput: () => void
  onIdeaScope: () => void
  onExtraNotes: () => void
}

type Props = {
  surface: CreateFootConfirmSurface
  plan?: CreateFootConfirmPlanHandlers
  hudAsk?: StudioHudAsk | null
  askActions?: StudioAskActions
  askRemember?: {
    checked: boolean
    label: string
    onChange: (next: boolean) => void
  }
  homeActions?: StudioAskHomeActions
}

function actionLabel(
  id: CreateFootConfirmActionId,
  tr: (key: string) => string,
): string {
  switch (id) {
    case 'auto_make_accept':
      return tr('studio.createPlan.autoMakeAccept')
    case 'auto_make_decline':
      return tr('studio.createPlan.autoMakeDecline')
    case 'auto_make_wait_cancel':
      return tr('studio.createPlan.autoMakeWaitCancel')
    case 'auto_make_wait_hold':
      return tr('studio.createPlan.autoMakeWaitHold')
    case 'auto_make_wait':
      return tr('studio.createPlan.autoMakeStartingSoon')
    case 'plan_start':
      return tr('studio.createPlan.start')
    case 'open_input':
    case 'extra_notes':
      return tr('studio.createIm.extraNotes')
    case 'cancel_input':
      return tr('studio.createIm.cancelInput')
    case 'idea_scope':
      return tr('studio.createIm.iterateScope')
  }
}

function actionTestId(id: CreateFootConfirmActionId): string {
  switch (id) {
    case 'auto_make_accept':
      return 'create-plan-auto-make-accept'
    case 'auto_make_decline':
      return 'create-plan-auto-make-decline'
    case 'auto_make_wait_cancel':
      return 'create-plan-auto-make-wait-cancel'
    case 'auto_make_wait_hold':
      return 'create-plan-auto-make-wait-hold'
    case 'auto_make_wait':
      return 'create-plan-auto-make-wait'
    case 'plan_start':
      return 'create-plan-confirm'
    case 'open_input':
    case 'extra_notes':
      return 'create-composer-reveal'
    case 'cancel_input':
      return 'create-foot-cancel-input'
    case 'idea_scope':
      return 'create-foot-idea-scope'
  }
}

function actionVariant(
  id: CreateFootConfirmActionId,
): 'primary' | 'ghost' {
  if (
    id === 'auto_make_accept' ||
    id === 'plan_start' ||
    id === 'auto_make_wait'
  ) {
    return 'primary'
  }
  return 'ghost'
}

function runPlanAction(
  id: CreateFootConfirmActionId,
  plan: CreateFootConfirmPlanHandlers,
): void {
  switch (id) {
    case 'auto_make_accept':
      plan.onAcceptAuto()
      break
    case 'auto_make_decline':
      plan.onDeclineManual()
      break
    case 'auto_make_wait_cancel':
      plan.onCancelAutoStartWait?.()
      break
    case 'auto_make_wait_hold':
      plan.onHoldAutoStartWait?.()
      break
    case 'auto_make_wait':
      break
    case 'plan_start':
      plan.onRun()
      break
    case 'open_input':
      plan.onOpenInput()
      break
    case 'cancel_input':
      plan.onCancelInput()
      break
    case 'idea_scope':
      plan.onIdeaScope()
      break
    case 'extra_notes':
      plan.onExtraNotes()
      break
  }
}

export function CreateFootConfirm({
  surface,
  plan,
  hudAsk,
  askActions,
  askRemember,
  homeActions,
}: Props) {
  const tr = useT()
  const titleId = useId()
  const [open, setOpen] = useState(false)
  const lastAutoOpenedAskKeyRef = useRef<string | null>(null)
  const wrapRef = useRef<HTMLDivElement>(null)
  const openerRef = useRef<HTMLButtonElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)

  const show = createFootConfirmShowsOpener(surface)
  const askKey = createFootConfirmAskKey(surface, hudAsk)
  const pinnedStart = createFootConfirmPinnedStart(surface)
  const pinnedAutoStartWait = createFootConfirmPinnedAutoStartWait(surface)
  const waitSeconds =
    pinnedAutoStartWait && plan?.autoStartWaitStartedAtMs != null
      ? createPlanAutoStartWaitSecondsRemaining(plan.autoStartWaitStartedAtMs)
      : null
  const waitProgress =
    pinnedAutoStartWait && plan?.autoStartWaitStartedAtMs != null
      ? Math.min(
          1,
          Math.max(
            0,
            (Date.now() - plan.autoStartWaitStartedAtMs) /
              CREATE_PLAN_AUTO_START_WAIT_MS,
          ),
        )
      : null
  const panelActionCount =
    surface.kind === 'plan-actions'
      ? surface.actions.filter(
          (id) =>
            id !== 'plan_start' &&
            id !== 'auto_make_wait' &&
            id !== 'auto_make_wait_cancel' &&
            id !== 'auto_make_wait_hold',
        ).length
      : surface.kind === 'llm-ask'
        ? 1
        : 0
  const showOpener = show && panelActionCount > 0 && !pinnedAutoStartWait
  const dismissPanel = () => {
    if (
      plan &&
      dismissCreateFootConfirm({ surface }) === 'declined-to-manual'
    ) {
      plan.onDeclineManual()
    }
    setOpen(false)
  }

  useEffect(() => {
    if (!show) {
      setOpen(false)
      lastAutoOpenedAskKeyRef.current = null
      return
    }
    if (!askKey) {
      lastAutoOpenedAskKeyRef.current = null
      return
    }
    if (lastAutoOpenedAskKeyRef.current !== askKey) {
      lastAutoOpenedAskKeyRef.current = askKey
      setOpen(true)
    }
  }, [show, surface.kind, askKey])

  useEffect(() => {
    if (!open) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        dismissPanel()
      }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [open, surface, plan])

  useEffect(() => {
    if (!open) return
    const onPointer = (event: PointerEvent) => {
      const wrap = wrapRef.current
      if (!wrap) return
      const target = event.target
      if (target instanceof Node && wrap.contains(target)) return
      dismissPanel()
    }
    document.addEventListener('pointerdown', onPointer, true)
    const unback = pushOverlayBack(
      () => {
        dismissPanel()
        return true
      },
      'studio-create-foot-confirm',
      { occludeNativePreview: false },
    )
    return () => {
      document.removeEventListener('pointerdown', onPointer, true)
      unback()
    }
  }, [open, surface, plan])

  useLayoutEffect(() => {
    if (!open) return
    const panel = panelRef.current
    const opener = openerRef.current
    if (!panel || !opener) return

    const place = () => {
      const rect = opener.getBoundingClientRect()
      const anchorEl = opener.closest(
        '.studio-create-sheet-actions, .studio-create-sheet-foot, .studio-create-sheet',
      )
      const anchorRect = anchorEl ? anchorEl.getBoundingClientRect() : rect
      const viewport = overlayViewport()
      panel.style.width = `${Math.min(
        Math.max(rect.width, 280),
        Math.min(360, window.innerWidth - 16),
      )}px`
      const pos = placeCreateFootConfirmPanel({
        trigger: {
          left: rect.left,
          top: rect.top,
          right: rect.right,
          bottom: rect.bottom,
        },
        anchor: {
          left: anchorRect.left,
          top: anchorRect.top,
          right: anchorRect.right,
          bottom: anchorRect.bottom,
        },
        panel: { width: panel.offsetWidth, height: panel.offsetHeight },
        viewport,
        gap: 8,
      })
      panel.style.top = `${viewport.top + pos.top}px`
      panel.style.left = `${pos.left}px`
    }

    place()
    const ro =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => place())
        : null
    ro?.observe(panel)
    const stopLayout = observeOverlayLayout(place)
    window.addEventListener('scroll', place, true)
    return () => {
      ro?.disconnect()
      stopLayout()
      window.removeEventListener('scroll', place, true)
    }
  }, [open, surface, hudAsk?.question, plan?.rememberChecked])

  if (!show) return null

  const panelTitle =
    surface.kind === 'llm-ask'
      ? tr('studio.msg.role.ask')
      : surface.kind === 'plan-actions' &&
          surface.actions.includes('auto_make_accept')
        ? tr('studio.createPlan.autoMakeAsk')
        : tr('studio.createFoot.confirmTitle')

  const closeAfter = (fn: () => void) => {
    fn()
    setOpen(false)
  }

  let body: ReactNode = null
  if (surface.kind === 'llm-ask' && hudAsk && askActions) {
    body = (
      <div
        className="studio-create-foot-confirm-ask"
        data-testid="create-foot-confirm-ask"
      >
        <div className="studio-create-foot-confirm-question">
          {hudAsk.question}
        </div>
        {hudAsk.rows?.length ? <StudioAskTable rows={hudAsk.rows} /> : null}
        <StudioAskOptions
          ask={hudAsk}
          busy={askActions.busy}
          disabled={!askActions.awaitingUser && hudAsk.purpose !== 'plan'}
          onAnswerAsk={(answer, chipId) => {
            closeAfter(() => void askActions.onAnswerAsk(answer, chipId))
          }}
          onReport={
            askActions.onReport
              ? () => closeAfter(() => askActions.onReport?.())
              : undefined
          }
          homeActions={homeActions}
        />
        {askRemember ? (
          <StudioAskRemember
            checked={askRemember.checked}
            label={askRemember.label}
            onChange={askRemember.onChange}
          />
        ) : null}
        <button
          type="button"
          className="studio-ask-dismiss"
          onClick={() =>
            closeAfter(() => void askActions.onDismissAsk())
          }
        >
          {tr('studio.ask.dismiss')}
        </button>
      </div>
    )
  } else if (surface.kind === 'plan-actions' && plan) {
    const isAsk = surface.actions.includes('auto_make_accept')
    body = (
      <div
        className={
          isAsk
            ? 'studio-create-foot-confirm-actions studio-create-auto-make-ask'
            : 'studio-create-foot-confirm-actions'
        }
        data-testid={isAsk ? 'create-plan-auto-make-ask' : undefined}
      >
        {isAsk ? (
          <label className="settings-check-row studio-create-auto-make-remember">
            <input
              type="checkbox"
              checked={plan.rememberChecked}
              onChange={(e) => plan.onRememberChange(e.target.checked)}
            />
            <span>{tr('studio.createPrefs.remember')}</span>
          </label>
        ) : null}
        {surface.actions
          .filter(
            (id) =>
              id !== 'plan_start' &&
              id !== 'auto_make_wait' &&
              id !== 'auto_make_wait_cancel' &&
              id !== 'auto_make_wait_hold',
          )
          .map((id) => (
          <Button
            key={id}
            size="sm"
            variant={actionVariant(id)}
            disabled={
              plan.busy === true && id === 'auto_make_accept'
            }
            data-testid={actionTestId(id)}
            onClick={() => closeAfter(() => runPlanAction(id, plan))}
          >
            {actionLabel(id, tr)}
          </Button>
        ))}
      </div>
    )
  }

  return (
    <div
      ref={wrapRef}
      className="studio-create-foot-confirm"
      data-testid="create-foot-confirm"
    >
      {showOpener ? (
        <Button
          ref={openerRef}
          size="sm"
          variant="primary"
          data-testid="create-foot-confirm-open"
          aria-expanded={open}
          aria-controls={open ? titleId : undefined}
          onClick={() => setOpen((v) => !v)}
        >
          {tr('studio.createFoot.confirm')}
        </Button>
      ) : null}
      {pinnedStart && plan ? (
        <Button
          size="sm"
          variant="primary"
          data-testid="create-plan-confirm"
          disabled={plan.busy === true}
          onClick={() => plan.onRun()}
        >
          {actionLabel('plan_start', tr)}
        </Button>
      ) : null}
      {pinnedAutoStartWait && plan ? (
        <>
          <Button
            size="sm"
            variant="primary"
            className="create-plan-auto-make-wait-btn"
            data-testid="create-plan-auto-make-wait"
            style={
              waitProgress != null
                ? ({
                    '--wait-progress': waitProgress,
                  } as React.CSSProperties)
                : undefined
            }
            disabled
            aria-live="polite"
          >
            {waitSeconds != null && waitSeconds > 0
              ? tr('studio.createPlan.autoMakeStartingIn', {
                  seconds: waitSeconds,
                })
              : tr('studio.createPlan.autoMakeStartingSoon')}
          </Button>
          {surface.kind === 'plan-actions' &&
          surface.actions.includes('auto_make_wait_hold') ? (
            <Button
              size="sm"
              variant="ghost"
              data-testid="create-plan-auto-make-wait-hold"
              onClick={() => plan.onHoldAutoStartWait?.()}
            >
              {actionLabel('auto_make_wait_hold', tr)}
            </Button>
          ) : null}
          {surface.kind === 'plan-actions' &&
          surface.actions.includes('auto_make_wait_cancel') ? (
            <Button
              size="sm"
              variant="ghost"
              data-testid="create-plan-auto-make-wait-cancel"
              onClick={() => plan.onCancelAutoStartWait?.()}
            >
              {actionLabel('auto_make_wait_cancel', tr)}
            </Button>
          ) : null}
        </>
      ) : null}
      {open ? (
        <div
          ref={panelRef}
          className="studio-create-foot-confirm-panel"
          data-testid="create-foot-confirm-panel"
          role="dialog"
          aria-labelledby={titleId}
        >
          <div className="studio-create-foot-confirm-header">
            <h2 id={titleId} className="studio-create-foot-confirm-title">
              {panelTitle}
            </h2>
            <button
              type="button"
              className="studio-create-foot-confirm-close"
              aria-label={tr('chrome.common.close')}
              onClick={() => dismissPanel()}
            >
              {tr('chrome.common.close')}
            </button>
          </div>
          <div className="studio-create-foot-confirm-body">{body}</div>
        </div>
      ) : null}
    </div>
  )
}
