import { useT } from '../lib/i18n/react'
import { isHomeCustomizeAvailable } from '../lib/homeCustomize/available.ts'
import { requestHomeCustomize } from '../lib/homeCustomize/session.ts'
import type { HomeCustomizeHost } from '../lib/homeCustomize/session.ts'
import { HomeCustomizeSheet } from './HomeCustomizeSheet.tsx'
import { useHomeCustomizeOpen } from './useHomeCustomize.ts'

/**
 * The library surface's customization layer: the corner key that opens the
 * conversation while the surface is in select mode, and the sheet itself.
 */
export function HomeCustomizeLayer({
  fabShown,
  ...host
}: HomeCustomizeHost & { fabShown: boolean }) {
  const t = useT()
  const open = useHomeCustomizeOpen('library')
  return (
    <>
      {fabShown && !open && isHomeCustomizeAvailable() ? (
        <button
          type="button"
          className="apps-organize-fab"
          onClick={() => requestHomeCustomize({ surface: 'library' })}
        >
          {t('library.toolbar.assistant')}
        </button>
      ) : null}
      <HomeCustomizeSheet surface="library" {...host} />
    </>
  )
}
