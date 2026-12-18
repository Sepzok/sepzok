import { useEffect, useState } from 'react'
import { HostDownNotice } from './HostDownNotice.tsx'
import { useT } from './i18n.ts'
import { linkedAdminUrl } from './scopeAdminTabs.ts'

type TabNavigation = {
  params?: Record<string, unknown> | undefined
  revision: number
}

type AdminTab = {
  id?: string
  kind?: string
  navigation: TabNavigation
}

type UseTabInfo = () => {
  tab: AdminTab
}

type LinkedAdminTabBodyProps = {
  useTabInfo: UseTabInfo
}

/** Official rightbar tab: other-peer linking (互联). */
export function LinkedAdminTabBody({ useTabInfo }: LinkedAdminTabBodyProps) {
  const t = useT()
  const { tab } = useTabInfo()
  const adminUrl = linkedAdminUrl()
  const [frameError, setFrameError] = useState('')

  useEffect(() => {
    setFrameError('')
  }, [adminUrl, tab.navigation?.revision])

  return (
    <div className="sepzok-dsh-mine-admin-tab" data-testid="linked-admin-tab">
      <HostDownNotice />
      <div className="sepzok-dsh-mine-admin-tab-head">
        <h2 className="sepzok-dsh-runtime-title">{t('chrome.linkedHeading')}</h2>
        <a
          className="sepzok-dsh-open-link"
          href={adminUrl}
          target="_blank"
          rel="noopener noreferrer"
          data-testid="linked-admin-external"
        >
          {t('chrome.newWindow')}
        </a>
      </div>
      {frameError ? (
        <p className="sepzok-dsh-error" data-testid="linked-admin-error">
          {frameError}
        </p>
      ) : null}
      <iframe
        key={`${adminUrl}:${tab.navigation?.revision || 0}`}
        className="sepzok-dsh-mine-admin-frame"
        title={t('frame.linkedAdmin')}
        src={adminUrl}
        data-testid="linked-admin-frame"
        onError={() => setFrameError(t('error.adminLoad'))}
      />
    </div>
  )
}
