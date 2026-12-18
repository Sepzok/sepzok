import { usePromptAccountLogin } from './promptAccountLogin.ts'
import { useState } from 'react'
import { Notice } from '../Notice'
import { SettingsGroup } from '../SettingsGroup'
import { SettingsToggleRow } from '../SettingsToggleRow'
import { useT } from '../../lib/i18n/react'
import {
  cloudGrantDiagnosticConsent,
  cloudRevokeDiagnosticConsent,
  formatUnknownError,
  getCloudSessionToken,
  isCloudEnabled,
  loadCachedCloudAccount,
} from '../../lib/cloud/index.ts'
import {
  getServiceProfile,
  isAutoUploadEnabled,
  isExperienceImproveEnabled,
  setAutoUploadEnabled,
  setExperienceImproveEnabled,
} from '../../lib/cloud/serviceProfile.ts'
import { SessionDetailsConsentRow } from './SessionDetailsConsentRow'

export function OnlineExperiencePage({
  onMessage,
  onError,
}: {
  onMessage?: (msg: string) => void
  onError?: (msg: string) => void
}) {
  const t = useT()
  const promptAccountLogin = usePromptAccountLogin()
  const profile = getServiceProfile()
  const [experienceOn, setExperienceOn] = useState(() =>
    isExperienceImproveEnabled(),
  )
  const [autoUpload, setAutoUpload] = useState(() => isAutoUploadEnabled())
  const signedIn = Boolean(loadCachedCloudAccount() || getCloudSessionToken())

  if (profile === 'offline') {
    return (
      <div className="settings-stack">
        <Notice>{t('settings.online.experience.offline')}</Notice>
      </div>
    )
  }

  return (
    <div className="settings-stack">
      <SettingsGroup title={t('settings.online.analytics.group')}>
        <SettingsToggleRow
          title={t('settings.online.experience.toggle')}
          hint={t('settings.online.experience.hint')}
          checked={experienceOn}
          disabled={!signedIn && !isCloudEnabled()}
          onChange={(on) => {
            void (async () => {
              if (on) {
                if (!getCloudSessionToken()) {
                  await promptAccountLogin(t('settings.cloud.diag.needLogin'))
                  return
                }
                try {
                  await cloudGrantDiagnosticConsent()
                  setExperienceImproveEnabled(true)
                  setExperienceOn(true)
                  onMessage?.(t('settings.online.experience.enabled'))
                } catch (err) {
                  onError?.(formatUnknownError(err))
                }
              } else {
                try {
                  await cloudRevokeDiagnosticConsent()
                } catch {
                  /* local clear still */
                }
                setExperienceImproveEnabled(false)
                setExperienceOn(false)
                setAutoUpload(false)
                onMessage?.(t('settings.online.experience.disabled'))
              }
            })()
          }}
        />
        <SettingsToggleRow
          title={t('settings.online.autoUpload.toggle')}
          hint={t('settings.online.autoUpload.hint')}
          checked={autoUpload}
          disabled={!experienceOn}
          onChange={(on) => {
            setAutoUploadEnabled(on)
            setAutoUpload(on)
          }}
        />
        <SessionDetailsConsentRow
          disabled={!experienceOn}
          onMessage={onMessage}
          onError={onError}
        />
      </SettingsGroup>
    </div>
  )
}
