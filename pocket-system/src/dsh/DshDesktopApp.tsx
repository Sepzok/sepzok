import { useCallback, useEffect, useState } from 'react'
import { DesktopCompositor } from '../desktop/DesktopCompositor.tsx'
import type { DesktopSlotView } from '../desktop/desktopSlots.ts'
import { listApps } from '../lib/db'
import { useT } from '../lib/i18n/react'
import type { PocketApp } from '../types'
import { InUseHomeView } from '../views/InUseHomeView'
import { postDshHomeOpen, postDshHomeSelectMineApp } from './dshHomeBridge.ts'
import { recordAndSoftMessage } from '../lib/diagnostics/userFacingError.ts'

/**
 * Slim DSH desktop embed (`?pocket-dsh-desktop=1&pocket-desktop-grid=1`).
 * Mounts DesktopCompositor + home grid only — not the full host App boot ladder.
 */
export function DshDesktopApp() {
  const tr = useT()
  const [apps, setApps] = useState<PocketApp[] | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    let cancelled = false
    void listApps()
      .then((rows) => {
        if (!cancelled) setApps(rows)
      })
      .catch((err) => {
        if (!cancelled) {
          setError(recordAndSoftMessage(err, { tags: ['DshDesktopApp'] }))
        }
      })
    return () => {
      cancelled = true
    }
  }, [])

  /** Dock / slot focus stays on home; run opens in the DSH parent chrome. */
  const onFocusView = useCallback((_view: DesktopSlotView) => {
    /* no-op: slim embed has no in-frame RunView pool */
  }, [])

  if (error) {
    return (
      <div
        className="page apps-page"
        style={{ padding: 24, color: '#b42318' }}
        data-testid="dsh-desktop-error"
      >
        {error}
      </div>
    )
  }

  if (!apps) {
    return (
      <div
        className="page apps-page"
        style={{ padding: 24, opacity: 0.7 }}
        data-testid="dsh-desktop-loading"
      >
        {tr('chrome.dsh.opening')}
      </div>
    )
  }

  return (
    <div
      data-testid="dsh-desktop-root"
      style={{
        position: 'fixed',
        inset: 0,
        display: 'flex',
        flexDirection: 'column',
        minHeight: 0,
        height: '100%',
        overflow: 'hidden',
      }}
    >
      <DesktopCompositor
        hostView="home"
        activeAppId={null}
        onFocusView={onFocusView}
        onEditRun={(appId) => {
          postDshHomeSelectMineApp(appId)
        }}
        resolveRunApp={(appId) => {
          const app = apps.find((row) => row.id === appId)
          if (!app) return { name: appId, icon: null }
          return { name: app.name, icon: app.icon ?? null }
        }}
      >
        <InUseHomeView
          apps={apps}
          paneActive
          onOpenApp={(id) => {
            postDshHomeOpen(id)
            postDshHomeSelectMineApp(id)
          }}
        />
      </DesktopCompositor>
    </div>
  )
}
