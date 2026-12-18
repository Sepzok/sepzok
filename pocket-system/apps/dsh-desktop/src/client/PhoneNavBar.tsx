import type { RefObject } from 'react'
import {
  postDshPhoneNav,
  type DshPhoneNavAction,
} from './bridgeClient.ts'
import { useT } from './i18n.ts'

type NavButton = {
  action: DshPhoneNavAction
  labelKey: 'nav.back' | 'nav.home' | 'nav.recent' | 'nav.reload'
  testId: string
}

const HOME_NAV: NavButton[] = [
  { action: 'back', labelKey: 'nav.back', testId: 'light-app-phone-nav-back' },
  { action: 'home', labelKey: 'nav.home', testId: 'light-app-phone-nav-home' },
  {
    action: 'recent',
    labelKey: 'nav.recent',
    testId: 'light-app-phone-nav-recent',
  },
  {
    action: 'reload',
    labelKey: 'nav.reload',
    testId: 'light-app-phone-nav-reload',
  },
]

const RUN_NAV: NavButton[] = [
  { action: 'back', labelKey: 'nav.back', testId: 'light-app-run-nav-back' },
  { action: 'home', labelKey: 'nav.home', testId: 'light-app-run-nav-home' },
  {
    action: 'recent',
    labelKey: 'nav.recent',
    testId: 'light-app-run-nav-recent',
  },
  {
    action: 'reload',
    labelKey: 'nav.reload',
    testId: 'light-app-run-nav-reload',
  },
]

type Props = {
  iframeRef: RefObject<HTMLIFrameElement | null>
  /** home = main phone; run = rightbar run tab. */
  surface?: 'home' | 'run'
}

/**
 * Android-style soft keys under the phone frame: Back / Home / Recents / Reload.
 * Posts into the host iframe (cannot simulate hardware back on the web alone).
 */
export function PhoneNavBar({ iframeRef, surface = 'home' }: Props) {
  const t = useT()
  const buttons = surface === 'run' ? RUN_NAV : HOME_NAV
  const rootTestId =
    surface === 'run' ? 'light-app-run-nav' : 'light-app-phone-nav'

  function send(action: DshPhoneNavAction) {
    postDshPhoneNav(action, iframeRef.current?.contentWindow ?? null)
  }

  return (
    <div
      className="sepzok-dsh-phone-nav"
      role="toolbar"
      aria-label={t('nav.aria')}
      data-testid={rootTestId}
    >
      {buttons.map((row) => (
        <button
          key={row.action}
          type="button"
          className="sepzok-dsh-phone-nav-btn"
          data-testid={row.testId}
          onClick={() => send(row.action)}
        >
          {t(row.labelKey)}
        </button>
      ))}
    </div>
  )
}
