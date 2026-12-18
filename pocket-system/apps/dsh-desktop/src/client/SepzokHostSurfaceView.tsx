import { useEffect, useState } from 'react'
import { HostStartPanel } from '../../../shared/HostStartPanel.tsx'
import { isHostDown } from '../../../shared/sepzokHostGate.mjs'
import { fetchActiveLightApp, getHostBase } from './bridgeClient.ts'
import { enterCreateStudio } from './enterCreateStudio.ts'
import { t, useT } from './i18n.ts'
import type { SEPZOK_VIEW } from './spaceHome/menuIds.ts'

export type HostSurfaceKind = 'studio' | 'discover' | 'settings'

type Props = {
  kind: HostSurfaceKind
  /** Optional light-app id when opening studio from an app leaf. */
  appId?: string | null
}

/** Dispatch host chrome (discover / settings / studio) the same way Space Home does. */
export function openSepzokHostSurface(
  kind: HostSurfaceKind,
  appId?: string | null,
): void {
  if (kind === 'studio') {
    const id = String(appId || '').trim()
    if (!id) {
      throw new Error(t('error.needAppForCreate'))
    }
    enterCreateStudio(id)
    return
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent('sepzok-dsh-host-surface', { detail: { kind } }),
    )
  }
}

/**
 * Rail-opened client views for enter-studio / discover / settings menus.
 * Opens the host surface on mount so left-rail clicks match Space Home.
 * Studio resolves the active light app when appId is omitted.
 */
export function SepzokHostSurfaceView({ kind, appId }: Props) {
  const translate = useT()
  const [error, setError] = useState('')
  const [hostDown, setHostDown] = useState(false)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let cancelled = false
    if (kind !== 'studio') {
      try {
        openSepzokHostSurface(kind, appId)
      } catch (e) {
        setError(e instanceof Error ? e.message : String(e))
      }
      return () => {
        cancelled = true
      }
    }

    setError('')
    const explicit = String(appId || '').trim()
    const run = async () => {
      try {
        let id = explicit
        if (!id) {
          const active = await fetchActiveLightApp()
          id = String(active?.appId || '').trim()
        }
        if (!id) throw new Error(t('error.needAppForCreate'))
        enterCreateStudio(id)
      } catch (e) {
        if (cancelled) return
        if (isHostDown(e)) {
          setHostDown(true)
          setError('')
          return
        }
        setHostDown(false)
        setError(e instanceof Error ? e.message : String(e))
      }
    }
    void run()
    return () => {
      cancelled = true
    }
  }, [kind, appId, attempt])

  const labelKey =
    kind === 'studio'
      ? 'menu.enterStudio'
      : kind === 'discover'
        ? 'menu.discover'
        : 'menu.settings'

  return (
    <div
      className="sepzok-host-surface"
      data-testid={`sepzok-host-surface-${kind}`}
      data-kind={kind}
      style={{ padding: 16 }}
    >
      {hostDown ? (
        <HostStartPanel
          status={translate('error.hostDown')}
          startLabel={translate('chrome.startHost')}
          failLabel={translate('chrome.startHostFailed')}
          hostBase={getHostBase()}
          onStarted={() => {
            setHostDown(false)
            setAttempt((n) => n + 1)
          }}
        />
      ) : error ? (
        <p role="alert" data-testid="sepzok-host-surface-error">
          {error}
        </p>
      ) : (
        <p>{translate(labelKey)}</p>
      )}
    </div>
  )
}

export type SepzokHostViewId =
  | (typeof SEPZOK_VIEW)['studio']
  | (typeof SEPZOK_VIEW)['discover']
  | (typeof SEPZOK_VIEW)['settings']
