import { SettingsNavRow } from '../SettingsNavRow'
import { settingsRootIcon } from '../SettingsRootIcon'
import { useEffect, useState } from 'react'
import { useT } from '../../lib/i18n/react'
import {
  getCloudSessionToken,
  isCloudBuild,
  loadCachedCloudAccount,
  subscribeCloudSession,
} from '../../lib/cloud/index.ts'
import { getServiceProfile } from '../../lib/cloud/serviceProfile.ts'
import { formatAccountLabel } from '../../lib/cloud/accountLabel.ts'
import {
  onlineIdentityCanSignIn,
  onlineIdentityShowLogin,
  onlineIdentityTitle,
} from '../../lib/settings/onlineIdentity.ts'
import type { SettingsPage } from '../../lib/settingsNav'

export function useOnlineIdentity() {
  const t = useT()
  const [, setSessionTick] = useState(0)
  useEffect(() => subscribeCloudSession(() => setSessionTick((n) => n + 1)), [])
  const cloudBuild = isCloudBuild()
  const profile = getServiceProfile()
  const account = loadCachedCloudAccount()
  const hasToken = Boolean(getCloudSessionToken())
  const signedIn = Boolean(account || hasToken)
  const canSignIn = onlineIdentityCanSignIn({ cloudBuild, profile })
  return {
    title: onlineIdentityTitle(
      formatAccountLabel(account) || undefined,
      hasToken,
      {
        signedIn: t('settings.cloud.account.signedIn'),
        signedOut: t('settings.root.user.signedOut'),
        local: t('settings.root.user.localBuild'),
      },
      canSignIn,
    ),
    showLogin: onlineIdentityShowLogin({ cloudBuild, profile, signedIn }),
  }
}

export function OnlineIdentityCard({
  onNavigate,
}: {
  onNavigate: (page: SettingsPage) => void
}) {
  const t = useT()
  const identity = useOnlineIdentity()

  return (
    <SettingsNavRow
      leading={settingsRootIcon('online-account')}
      title={t('settings.hub.accountCloud')}
      detail={identity.showLogin ? t('settings.cloud.account.login') : identity.title}
      onClick={() => onNavigate('online-account')}
    />
  )
}
