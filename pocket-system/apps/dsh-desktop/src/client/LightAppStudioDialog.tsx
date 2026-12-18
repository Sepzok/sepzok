import { useEffect } from 'react'
import { buildStudioUrl } from './bridgeClient.ts'
import { useT } from './i18n.ts'
import {
  closeLightAppStudio,
  useLightAppStudioState,
} from './studioDialogStore.ts'

export const LIGHT_APP_STUDIO_OVERLAY_ID = 'sepzok-dsh-desktop/light-app-studio'

/**
 * shell.overlay entry: large modal with Studio iframe when a light app is selected.
 */
export function LightAppStudioDialog() {
  const t = useT()
  const { open, appId } = useLightAppStudioState()
  const studioUrl = open && appId ? buildStudioUrl(appId) : ''

  useEffect(() => {
    if (!open) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        closeLightAppStudio()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open])

  if (!open || !appId || !studioUrl) return null

  return (
    <div
      className="sepzok-dsh-studio-overlay"
      data-testid="light-app-studio-overlay"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) closeLightAppStudio()
      }}
    >
      <div
        className="sepzok-dsh-studio-dialog"
        role="dialog"
        aria-modal="true"
        aria-label={t('chrome.studio')}
        data-testid="light-app-studio-dialog"
        data-app={appId}
      >
        <header className="sepzok-dsh-studio-dialog-head">
          <h2 className="sepzok-dsh-studio-dialog-title">{t('chrome.studio')}</h2>
          <button
            type="button"
            className="sepzok-dsh-studio-dialog-close"
            aria-label={t('chrome.close')}
            data-testid="light-app-studio-close"
            onClick={() => closeLightAppStudio()}
          >
            {t('chrome.close')}
          </button>
        </header>
        <iframe
          key={studioUrl}
          className="sepzok-dsh-studio-frame"
          title={t('frame.studio')}
          src={studioUrl}
          data-testid="light-app-studio-frame"
        />
      </div>
    </div>
  )
}
