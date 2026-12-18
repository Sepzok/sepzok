import { useEffect, useState } from 'react'
import { HostStartPanel } from '../../../shared/HostStartPanel.tsx'
import { isHostDown } from '../../../shared/sepzokHostGate.mjs'
import { getHostBase } from './bridgeClient.ts'
import { useT } from './i18n.ts'
import { openLightAppRunTab } from './runTab.ts'

type Props = {
  /** Action id from Session Views when opening a menu leaf. */
  actionId?: string | null
  action?: { id?: string } | null
}

function appIdFromAction(actionId: string): string {
  const raw = String(actionId || '').trim()
  if (raw.startsWith('sepzok.app.')) return raw.slice('sepzok.app.'.length)
  if (raw.startsWith('sepzok.quick:')) {
    const parts = raw.split(':')
    return parts[1] || ''
  }
  return ''
}

/**
 * Leaf view for light-app top-level menus: open the run tab then idle.
 */
export function SepzokAppRunView({ actionId, action }: Props) {
  const t = useT()
  const [error, setError] = useState('')
  const [hostDown, setHostDown] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const id = appIdFromAction(
    String(actionId || action?.id || '').trim(),
  )

  useEffect(() => {
    if (!id) {
      setError(t('error.needAppId'))
      return
    }
    void openLightAppRunTab(id).catch((e) => {
      if (isHostDown(e)) {
        setHostDown(true)
        setError('')
        return
      }
      setHostDown(false)
      setError(e instanceof Error ? e.message : String(e))
    })
  }, [id, t, attempt])

  return (
    <div
      className="sepzok-app-run"
      data-testid="sepzok-app-run"
      data-app={id || undefined}
      style={{ padding: 16 }}
    >
      {hostDown ? (
        <HostStartPanel
          status={t('error.hostDown')}
          startLabel={t('chrome.startHost')}
          failLabel={t('chrome.startHostFailed')}
          hostBase={getHostBase()}
          onStarted={() => {
            setHostDown(false)
            setAttempt((n) => n + 1)
          }}
        />
      ) : error ? (
        <p role="alert">{error}</p>
      ) : (
        <p>{t('chrome.createAppBusy')}</p>
      )}
    </div>
  )
}
