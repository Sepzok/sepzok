import { useEffect, useRef, useSyncExternalStore } from 'react'
import { Button } from '../../../src/components/Button.tsx'
import { HelpDocsSettingsPage } from './HelpDocsSettingsPage.tsx'
import { PageBackButton } from '../../../src/components/PageBackButton.tsx'
import {
  helpOverlayTitleKey,
  resolveHelpView,
  type HelpArticleId,
  type HelpSectionId,
} from '../../../src/lib/help/catalog.ts'
import {
  backHelpDocs,
  closeHelpDocs,
  getHelpDocsState,
  openHelpDocs,
  openHelpLinkedSettings,
  setHelpDocsView,
  subscribeHelpDocs,
} from './lib/open.ts'
import { useT } from '../../../src/lib/i18n/react.tsx'
import { pushOverlayBack } from '../../../src/lib/overlayBack.ts'
import type { SettingsPage } from '../../../src/lib/settingsNav.ts'
import { isHelpDocsPluginActive } from './active.ts'

type HelpWindow = Window & { __sepzokOpenHelpDocs?: typeof openHelpDocs }

export type HelpDocsHostProps = {
  settingsOpen: boolean
  onOpenSettingsAway: (page: SettingsPage) => void
}

export function HelpDocsHost({ settingsOpen, onOpenSettingsAway }: HelpDocsHostProps) {
  const t = useT()
  const state = useSyncExternalStore(subscribeHelpDocs, getHelpDocsState)
  const settingsOpenRef = useRef(settingsOpen)
  settingsOpenRef.current = settingsOpen
  const awayRef = useRef(onOpenSettingsAway)
  awayRef.current = onOpenSettingsAway

  useEffect(() => {
    if (!isHelpDocsPluginActive()) return
    const w = window as HelpWindow
    w.__sepzokOpenHelpDocs = openHelpDocs
    return () => {
      if (w.__sepzokOpenHelpDocs === openHelpDocs) delete w.__sepzokOpenHelpDocs
    }
  }, [])

  useEffect(() => {
    if (!state.open) return
    return pushOverlayBack(() => {
      if (backHelpDocs()) return true
      closeHelpDocs()
      return true
    }, 'help-docs')
  }, [state.open])

  if (!isHelpDocsPluginActive() || !state.open) return null
  const title = t(helpOverlayTitleKey(state.view))
  const canBack = state.view.page !== 'help'

  return (
    <div className="help-docs-layer">
      <button
        type="button"
        className="help-docs-scrim"
        aria-label={t('chrome.common.close')}
        onClick={() => closeHelpDocs()}
      />
      <div className="help-docs-panel" role="dialog" aria-modal="true" aria-label={title}>
        <header className="help-docs-head">
          {canBack ? (
            <PageBackButton onClick={() => backHelpDocs()} />
          ) : (
            <span className="help-docs-head-spacer" aria-hidden />
          )}
          <h2 className="help-docs-title">{title}</h2>
          <Button variant="ghost" size="sm" onClick={() => closeHelpDocs()}>
            {t('chrome.common.close')}
          </Button>
        </header>
        <div className="help-docs-body">
          <HelpDocsSettingsPage
            view={state.view}
            onOpenSection={(sectionId: HelpSectionId) =>
              setHelpDocsView({ page: 'help-section', sectionId })
            }
            onOpenArticle={(articleId: HelpArticleId) =>
              setHelpDocsView(resolveHelpView({ page: 'help-article', articleId }))
            }
            onOpenSettings={(page) => {
              openHelpLinkedSettings(page, {
                settingsOpen: settingsOpenRef.current,
                openAway: awayRef.current,
              })
              closeHelpDocs()
            }}
          />
        </div>
      </div>
    </div>
  )
}