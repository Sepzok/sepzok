import { useCallback, useEffect, useRef, useState } from 'react'
import { listApps } from '../lib/db'
import { useT } from '../lib/i18n/react'
import type { PocketApp } from '../types'
import { InUseHomeView } from '../views/InUseHomeView'
import { postDshHomeOpen } from './dshHomeBridge.ts'
import {
  isDshPhoneNavMessage,
  type DshPhoneNavApi,
} from './dshPhoneNav.ts'
import { recordAndSoftMessage } from '../lib/diagnostics/userFacingError.ts'

/**
 * Embed the real Sepzok web home (InUseHomeView) inside the DSH phone frame.
 * Not a letter-stub recreation — same icons, pager, chrome as the local host.
 * Parent chrome posts phone-nav (back / home / recent / reload).
 */
export function DshHomeApp() {
  const tr = useT()
  const [apps, setApps] = useState<PocketApp[] | null>(null)
  const [error, setError] = useState('')
  const navApiRef = useRef<DshPhoneNavApi | null>(null)

  const bindPhoneNav = useCallback((api: DshPhoneNavApi | null) => {
    navApiRef.current = api
  }, [])

  useEffect(() => {
    let cancelled = false
    void listApps()
      .then((rows) => {
        if (!cancelled) setApps(rows)
      })
      .catch((err) => {
        if (!cancelled) {
          setError(recordAndSoftMessage(err, { tags: ['DshHomeApp'] }))
        }
      })
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    function onMessage(event: MessageEvent) {
      if (!isDshPhoneNavMessage(event.data)) return
      const action = event.data.action
      if (action === 'reload') {
        window.location.reload()
        return
      }
      const api = navApiRef.current
      if (!api) return
      if (action === 'back') api.back()
      else if (action === 'home') api.home()
      else if (action === 'recent') api.recent()
    }
    window.addEventListener('message', onMessage)
    return () => window.removeEventListener('message', onMessage)
  }, [])

  if (error) {
    return (
      <div
        className="page apps-page"
        style={{ padding: 24, color: '#b42318' }}
        data-testid="dsh-home-error"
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
        data-testid="dsh-home-loading"
      >
        {tr('chrome.dsh.opening')}
      </div>
    )
  }

  return (
    <div
      className="page apps-page"
      data-testid="dsh-home-root"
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
      <div
        style={{
          flex: '1 1 auto',
          minHeight: 0,
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
        }}
      >
        <InUseHomeView
          apps={apps}
          paneActive
          bindPhoneNav={bindPhoneNav}
          onOpenApp={(id) => {
            postDshHomeOpen(id)
          }}
        />
      </div>
    </div>
  )
}
