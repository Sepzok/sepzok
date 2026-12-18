import { useT } from '../lib/i18n/react'

type Mode = 'conversation' | 'surface'

type Props = {
  mode: Mode
  runEnabled: boolean
  onChange: (mode: Mode) => void
}

/**
 * Floating 运行 | 对话 on the Session Views conversation seat.
 * Run is full screen and does not mount this control.
 */
export function SessionViewsModeSwitch({
  mode,
  runEnabled,
  onChange,
}: Props) {
  const t = useT()
  return (
    <div
      className="sv-mode-switch"
      data-testid="session-views-mode-switch"
      role="group"
      aria-label={t('sv.seat.modeSwitch')}
    >
      <button
        type="button"
        className={
          mode === 'surface'
            ? 'sv-mode-switch-btn is-active'
            : 'sv-mode-switch-btn'
        }
        data-testid="session-views-mode-surface"
        aria-pressed={mode === 'surface'}
        disabled={!runEnabled}
        onClick={() => onChange('surface')}
      >
        {t('sv.seat.surface')}
      </button>
      <button
        type="button"
        className={
          mode === 'conversation'
            ? 'sv-mode-switch-btn is-active'
            : 'sv-mode-switch-btn'
        }
        data-testid="session-views-mode-conversation"
        aria-pressed={mode === 'conversation'}
        onClick={() => onChange('conversation')}
      >
        {t('sv.seat.conversation')}
      </button>
    </div>
  )
}
