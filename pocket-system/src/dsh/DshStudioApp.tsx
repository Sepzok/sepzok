import { useCallback, useEffect, useState } from 'react'
import { getApp, putApp } from '../lib/db'
import { t } from '../lib/i18n/runtime'
import { useT } from '../lib/i18n/react'
import { loadSettings } from '../lib/settings'
import type { PocketApp } from '../types'
import { StudioSurfaceView } from '../views/studio/StudioSurfaceView.tsx'
import { recordAndSoftMessage } from '../lib/diagnostics/userFacingError.ts'

type Props = {
  appId: string
}

/**
 * Minimal host surface for the DSH light-app studio dialog iframe:
 * one app, intent edit, no launcher / home chrome.
 */
export function DshStudioApp({ appId }: Props) {
  const tr = useT()
  const [app, setApp] = useState<PocketApp | null>(null)
  const [error, setError] = useState('')
  const [settings] = useState(() => loadSettings())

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
        setError(recordAndSoftMessage(err, { tags: ['DshStudioApp'] }))
      })
    return () => {
      cancelled = true
    }
  }, [appId])

  const onAppChange = useCallback((next: PocketApp) => {
    setApp(next)
    void putApp(next).catch((err) => {
      setError(recordAndSoftMessage(err, { tags: ['DshStudioApp'] }))
    })
  }, [])

  if (error) {
    return (
      <div
        style={{
          padding: 24,
          fontFamily: 'system-ui, sans-serif',
          color: '#b42318',
        }}
        data-testid="dsh-studio-error"
      >
        {error}
      </div>
    )
  }

  if (!app) {
    return (
      <div
        style={{ padding: 24, fontFamily: 'system-ui, sans-serif', opacity: 0.7 }}
        data-testid="dsh-studio-loading"
      >
        {tr('chrome.dsh.opening')}
      </div>
    )
  }

  return (
    <div
      style={{ position: 'fixed', inset: 0, background: 'var(--color-bg, #fff)' }}
      data-testid="dsh-studio-root"
      data-app={app.id}
    >
      <StudioSurfaceView
        app={app}
        settings={settings}
        onAppChange={onAppChange}
        onBack={() => {
          /* DSH dialog owns dismiss — Studio back stays inside the iframe */
        }}
        onGoSettings={() => {
          /* settings stay on the main host window */
        }}
        initialIntent="edit"
        initialOpenChat
      />
    </div>
  )
}
