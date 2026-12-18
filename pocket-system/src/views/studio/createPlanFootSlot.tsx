import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { createPortal } from 'react-dom'
import { Button } from '../../components/Button'
import { Modal } from '../../components/Modal'
import { SettingsChoiceRow } from '../../components/SettingsChoiceRow'
import { useT } from '../../lib/i18n/react'
import {
  loadCreatePlanAutoMakePref,
  saveCreatePlanAutoMakePref,
  type CreatePlanAutoMakeMode,
} from '../../lib/studio/createPlanAutoMake.ts'

export const CreatePlanFootSlotContext = createContext<HTMLElement | null>(null)

export function CreatePlanFootActions({ children }: { children: ReactNode }) {
  const slot = useContext(CreatePlanFootSlotContext)
  if (!slot) return null
  return createPortal(children, slot)
}

export function CreatePlanRunBar({
  busy,
  onRun,
}: {
  busy?: boolean
  onRun: () => void
}) {
  const tr = useT()
  return (
    <CreatePlanFootActions>
      <div className="host-action-bar">
        <Button
          size="sm"
          variant="primary"
          disabled={busy}
          data-testid="create-plan-confirm"
          onClick={onRun}
        >
          {tr('studio.createPlan.start')}
        </Button>
      </div>
    </CreatePlanFootActions>
  )
}

export function CreatePlanAutoMakeAskBar({
  busy,
  rememberChecked,
  onRememberChange,
  onAcceptAuto,
  onDeclineManual,
}: {
  busy?: boolean
  rememberChecked: boolean
  onRememberChange: (next: boolean) => void
  onAcceptAuto: () => void
  onDeclineManual: () => void
}) {
  const tr = useT()
  return (
    <CreatePlanFootActions>
      <div
        className="host-action-bar studio-create-auto-make-ask"
        data-testid="create-plan-auto-make-ask"
      >
        <span className="studio-sr-only">
          {tr('studio.createPlan.autoMakeAsk')}
        </span>
        <label className="settings-check-row studio-create-auto-make-remember">
          <input
            type="checkbox"
            checked={rememberChecked}
            onChange={(e) => onRememberChange(e.target.checked)}
          />
          <span>{tr('studio.createPrefs.remember')}</span>
        </label>
        <Button
          size="sm"
          variant="ghost"
          data-testid="create-plan-auto-make-decline"
          onClick={onDeclineManual}
        >
          {tr('studio.createPlan.autoMakeDecline')}
        </Button>
        <Button
          size="sm"
          variant="primary"
          disabled={busy}
          data-testid="create-plan-auto-make-accept"
          onClick={onAcceptAuto}
        >
          {tr('studio.createPlan.autoMakeAccept')}
        </Button>
      </div>
    </CreatePlanFootActions>
  )
}

/** The banner confirms a one-time event. It floats over the transcript, so it
 * leaves on its own and can be closed; the preference stays in settings. */
export const AUTO_MAKE_BANNER_MS = 6000

export function CreatePlanAutoMakeBanner({
  mode = 'auto',
  keepAliveActive = false,
  onEditPref,
  onDismiss,
}: {
  mode?: 'auto' | 'manual'
  keepAliveActive?: boolean
  onEditPref?: () => void
  onDismiss: () => void
}) {
  const tr = useT()
  const [held, setHeld] = useState(false)
  // The parent re-renders on every streamed token; keep the timer off the
  // callback identity so it is not restarted each time.
  const dismissRef = useRef(onDismiss)
  dismissRef.current = onDismiss
  useEffect(() => {
    if (held) return
    const id = window.setTimeout(() => dismissRef.current(), AUTO_MAKE_BANNER_MS)
    return () => window.clearTimeout(id)
  }, [held])
  const keepForegroundText = tr(
    keepAliveActive
      ? 'studio.hud.wait.keepForegroundShell'
      : 'studio.hud.wait.keepForeground',
  )
  return (
    <div
      className="studio-create-auto-make-status"
      data-testid={
        mode === 'auto'
          ? 'create-plan-auto-make-banner'
          : 'create-plan-keep-foreground-banner'
      }
      role="status"
      aria-live="polite"
      onPointerEnter={() => setHeld(true)}
      onPointerLeave={() => setHeld(false)}
      onFocus={() => setHeld(true)}
      onBlur={() => setHeld(false)}
    >
      <div className="studio-create-auto-make-status-text">
        {mode === 'auto' ? <strong>{tr('studio.createPlan.autoMakeRunning')}</strong> : null}
        <span>{keepForegroundText}</span>
      </div>
      <div className="studio-create-auto-make-status-actions">
        {mode === 'auto' && onEditPref ? (
          <Button
            size="sm"
            variant="ghost"
            data-testid="create-plan-auto-make-edit-pref"
            onClick={onEditPref}
          >
            {tr('studio.createPlan.autoMakeEditPref')}
          </Button>
        ) : null}
        <Button
          size="sm"
          variant="ghost"
          data-testid="create-plan-auto-make-dismiss"
          onClick={onDismiss}
        >
          {tr('studio.hud.wait.backgroundTipDismiss')}
        </Button>
      </div>
    </div>
  )
}

const MODE_KEYS: {
  mode: CreatePlanAutoMakeMode
  titleKey: string
}[] = [
  { mode: 'ask', titleKey: 'settings.createPrefs.autoMake.ask' },
  { mode: 'auto', titleKey: 'settings.createPrefs.autoMake.auto' },
  { mode: 'manual', titleKey: 'settings.createPrefs.autoMake.manual' },
]

export function CreatePlanAutoMakePrefModal({
  open,
  onClose,
}: {
  open: boolean
  onClose: () => void
}) {
  const tr = useT()
  const [mode, setMode] = useState<CreatePlanAutoMakeMode>(
    () => loadCreatePlanAutoMakePref().mode,
  )
  useEffect(() => {
    if (!open) return
    setMode(loadCreatePlanAutoMakePref().mode)
  }, [open])
  if (!open) return null
  return (
    <Modal
      className="studio-create-auto-make-pref-modal"
      title={tr('settings.createPrefs.autoMake.title')}
      showCancel={false}
      confirmLabel={tr('chrome.common.close')}
      onConfirm={onClose}
      onCancel={onClose}
    >
      <div className="settings-groups">
        {MODE_KEYS.map((row) => (
          <SettingsChoiceRow
            key={row.mode}
            title={tr(row.titleKey)}
            selected={mode === row.mode}
            onClick={() => {
              saveCreatePlanAutoMakePref(row.mode)
              setMode(row.mode)
            }}
          />
        ))}
      </div>
    </Modal>
  )
}
