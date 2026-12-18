import { useEffect, useState } from 'react'
import { RunView } from '../views/RunView'
import { getApp } from '../lib/db'
import { t } from '../lib/i18n/runtime'
import { useT } from '../lib/i18n/react'
import type { PocketApp } from '../types'
import { isDshPhoneNavMessage } from './dshPhoneNav.ts'
import { recordAndSoftMessage } from '../lib/diagnostics/userFacingError.ts'

type Props = {
  appId: string
}

type BackWindow = Window & {
  __sepzokHandleBack?: () => boolean | 'home'
}

/**
 * Minimal host surface for the DSH desktop runtime pane:
 * load one light app and run it full-bleed (no launcher chrome).
 * Parent chrome posts phone-nav (back / home / recent / reload).
 */
export function DshRunApp({ appId }: Props) {
  const tr = useT()
  const [app, setApp] = useState<PocketApp | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    let cancelled = false
    setError('')
    void getApp(appId)
      .then((row) => {
        if (cancelled) return
        if (!row) {
          setApp(null)
          setError(t('chrome.dsh.appMissing', { appId }))
          return
        }
        setApp(row)
      })
      .catch((err) => {
        if (cancelled) return
        setApp(null)
        setError(recordAndSoftMessage(err, { tags: ['DshRunApp'] }))
      })
    return () => {
      cancelled = true
    }
  }, [appId])

  useEffect(() => {
    function onMessage(event: MessageEvent) {
      if (!isDshPhoneNavMessage(event.data)) return
      const action = event.data.action
      if (action === 'reload') {
        window.location.reload()
        return
      }
      if (action === 'home') {
        // Soft reset to this run entry (no launcher in this iframe).
        window.location.reload()
        return
      }
      if (action === 'recent') {
        // Recent apps live on the home iframe; no-op in the run pane.
        return
      }
      if (action === 'back') {
        const w = window as BackWindow
        if (typeof w.__sepzokHandleBack === 'function') {
          const result = w.__sepzokHandleBack()
          if (result === true || result === 'home') return
        }
        if (window.history.length > 1) {
          window.history.back()
        }
      }
    }
    window.addEventListener('message', onMessage)
    return () => window.removeEventListener('message', onMessage)
  }, [])

  if (error) {
    return (
      <div
        style={{
          padding: 24,
          fontFamily: 'system-ui, sans-serif',
          color: '#b42318',
        }}
        data-testid="dsh-run-error"
      >
        {error}
      </div>
    )
  }

  if (!app) {
    return (
      <div
        style={{ padding: 24, fontFamily: 'system-ui, sans-serif', opacity: 0.7 }}
        data-testid="dsh-run-loading"
      >
        {tr('chrome.dsh.opening')}
      </div>
    )
  }

  return (
    <div
      style={{ position: 'fixed', inset: 0, background: '#000' }}
      data-testid="dsh-run-root"
      data-app={app.id}
    >
      <RunView
        appId={app.id}
        presentation="standalone"
        hideHostExit
        onBack={() => {
          /* phone soft-key back; no host chrome to return to */
        }}
        onGoSettings={() => {
          /* settings stay on the main host window */
        }}
      />
    </div>
  )
}
