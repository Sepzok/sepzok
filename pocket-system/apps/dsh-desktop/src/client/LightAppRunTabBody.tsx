import { useEffect, useRef, useState } from 'react'
import { HostDownNotice } from './HostDownNotice.tsx'
import { useT } from './i18n.ts'
import { PhoneNavBar } from './PhoneNavBar.tsx'
import {
  appIdFromRunParams,
  runUrlForAppId,
  titleFromRunParams,
} from './runTab.ts'

type TabNavigation = {
  params?: Record<string, unknown> | undefined
  revision: number
}

type RunTab = {
  id?: string
  kind?: string
  navigation: TabNavigation
}

type UseTabInfo = () => {
  tab: RunTab
}

type LightAppRunTabBodyProps = {
  useTabInfo: UseTabInfo
}

/**
 * Official rightbar tab: phone-ratio run iframe + soft keys.
 */
export function LightAppRunTabBody({ useTabInfo }: LightAppRunTabBodyProps) {
  const t = useT()
  const { tab } = useTabInfo()
  const appId = appIdFromRunParams(tab.navigation?.params)
  const title = titleFromRunParams(tab.navigation?.params) || t('tab.run')
  const runUrl = appId ? runUrlForAppId(appId) : ''
  const [frameError, setFrameError] = useState('')
  const iframeRef = useRef<HTMLIFrameElement | null>(null)

  useEffect(() => {
    setFrameError('')
  }, [runUrl])

  if (!appId || !runUrl) {
    return (
      <div className="sepzok-dsh-run-tab" data-testid="light-app-run-tab">
        <p className="sepzok-dsh-empty" data-testid="light-app-run-empty">
          {t('empty.runHint')}
        </p>
      </div>
    )
  }

  return (
    <div className="sepzok-dsh-run-tab" data-testid="light-app-run-tab">
      <HostDownNotice />
      <div className="sepzok-dsh-run-tab-head">
        <h2 className="sepzok-dsh-runtime-title">{title}</h2>
        <a
          className="sepzok-dsh-open-link"
          href={runUrl}
          target="_blank"
          rel="noopener noreferrer"
          data-testid="light-app-open-external"
        >
          {t('chrome.newWindow')}
        </a>
      </div>
      {frameError ? (
        <p className="sepzok-dsh-error" data-testid="light-app-runtime-error">
          {frameError}
        </p>
      ) : null}
      <div
        className="sepzok-dsh-run-tab-phone"
        data-testid="light-app-run-phone"
      >
        <div className="sepzok-dsh-phone-stack">
          <div className="sepzok-dsh-phone-frame">
            <iframe
              ref={iframeRef}
              key={`${runUrl}:${tab.navigation?.revision || 0}`}
              className="sepzok-dsh-runtime-frame"
              title={appId}
              src={runUrl}
              data-testid="light-app-runtime-frame"
              onError={() => setFrameError(t('error.runLoad'))}
            />
          </div>
          <PhoneNavBar iframeRef={iframeRef} surface="run" />
        </div>
      </div>
    </div>
  )
}
