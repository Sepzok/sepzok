import { useRef, type ReactNode } from 'react'
import { SettingsGroup } from '../../../components/SettingsGroup'
import { useT } from '../../../lib/i18n/react'
import {
  developerModeOn,
  setDeveloperMode,
} from '../../../lib/settings/developerMode.ts'
import {
  INITIAL_DEV_MODE_TAP,
  nextDevModeTap,
  type DevModeTapState,
} from '../../../lib/settings/developerModeTap.ts'
import type { ToolSettingsPageContext } from '../toolPages.tsx'

/** Seven taps on the version text turn developer mode on (taps >3s apart reset). */
function VersionTapTarget({
  children,
  onMessage,
}: {
  children: ReactNode
  onMessage: (msg: string) => void
}) {
  const t = useT()
  const tapRef = useRef<DevModeTapState>(INITIAL_DEV_MODE_TAP)
  return (
    <span
      data-testid="settings-app-version-tap"
      onClick={() => {
        const { state, action } = nextDevModeTap(
          tapRef.current,
          Date.now(),
          developerModeOn(),
        )
        tapRef.current = state
        if (action.kind === 'enabled') {
          setDeveloperMode(true)
          onMessage(t('settings.devMode.enabled'))
        } else if (action.kind === 'countdown') {
          onMessage(t('settings.devMode.countdown', { n: action.remaining }))
        } else if (action.kind === 'already') {
          onMessage(t('settings.devMode.already'))
        }
      }}
    >
      {children}
    </span>
  )
}

export function renderAppVersionSettingsPage(
  ctx: Pick<
    ToolSettingsPageContext,
    | 't'
    | 'setMessage'
    | 'shellVersionFailed'
    | 'shellVersionError'
    | 'shellVersionName'
    | 'adsOmitted'
  >,
) {
  const {
    t,
    setMessage,
    shellVersionFailed,
    shellVersionError,
    shellVersionName,
    adsOmitted,
  } = ctx
  return (
    <div className="settings-stack" data-testid="settings-app-version">
      <SettingsGroup
        footer={
          <span className="settings-stable-footer">
            {adsOmitted ? t('settings.update.adsOmitted') : '\u00a0'}
          </span>
        }
      >
        <p className="settings-pref-label">
          <VersionTapTarget onMessage={setMessage}>
            {shellVersionFailed
              ? t('settings.update.err.readVersionDetail', {
                  reason: shellVersionError,
                })
              : t('settings.update.currentVersion', {
                  version: shellVersionName || t('settings.common.loading'),
                })}
          </VersionTapTarget>
        </p>
      </SettingsGroup>
    </div>
  )
}
