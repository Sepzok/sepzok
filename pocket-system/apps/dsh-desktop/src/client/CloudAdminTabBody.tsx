import { useEffect, useState } from 'react'
import { HostDownNotice } from './HostDownNotice.tsx'
import { useT } from './i18n.ts'
import { cloudAdminUrl } from './scopeAdminTabs.ts'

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

type CloudAdminTabBodyProps = {
  useTabInfo: UseTabInfo
}

/** Official rightbar tab: 我的 — devices + hub service. */
export function CloudAdminTabBody({ useTabInfo }: CloudAdminTabBodyProps) {
  const t = useT()
  const { tab } = useTabInfo()
  const adminUrl = cloudAdminUrl()
  const [frameError, setFrameError] = useState('')

  useEffect(() => {
    setFrameError('')
  }, [adminUrl, tab.navigation?.revision])

  return (
    <div className="sepzok-dsh-mine-admin-tab" data-testid="cloud-admin-tab">
      <HostDownNotice />
      <div className="sepzok-dsh-mine-admin-tab-head">
        <h2 className="sepzok-dsh-runtime-title">{t('chrome.mineHeading')}</h2>
        <a
          className="sepzok-dsh-open-link"
          href={adminUrl}
          target="_blank"
          rel="noopener noreferrer"
          data-testid="cloud-admin-external"
        >
          {t('chrome.newWindow')}
        </a>
      </div>
      {frameError ? (
        <p className="sepzok-dsh-error" data-testid="cloud-admin-error">
          {frameError}
        </p>
      ) : null}
      <iframe
        key={`${adminUrl}:${tab.navigation?.revision || 0}`}
        className="sepzok-dsh-mine-admin-frame"
        title={t('frame.mineAdmin')}
        src={adminUrl}
        data-testid="cloud-admin-frame"
        onError={() => setFrameError(t('error.adminLoad'))}
      />
    </div>
  )
}

/** @deprecated */
export const MineAdminTabBody = CloudAdminTabBody
