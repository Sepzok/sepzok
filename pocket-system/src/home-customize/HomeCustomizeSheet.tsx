import { useCompanionBootPending } from '../lib/studio/companionBoot.ts'
import { useEffect, useLayoutEffect } from 'react'
import { CompanionFaceSheet } from '../components/CompanionFaceSheet'
import { useT } from '../lib/i18n/react'
import type { HomeCustomizeSurface } from '../lib/homeCustomize/ids.ts'
import {
  bindHomeCustomizeHost,
  closeHomeCustomize,
  consumeHomeCustomizeAsk,
  mountHomeCustomizeSurface,
  type HomeCustomizeHost,
} from '../lib/homeCustomize/session.ts'
import { activateHomeCustomize } from './activate.tsx'
import { useHomeCustomize } from './useHomeCustomize.ts'

/**
 * The home customization conversation, shown as a sheet over the surface that
 * mounts it. Both home surfaces mount one; a request names which one opens.
 */
export function HomeCustomizeSheet({
  surface,
  ...host
}: HomeCustomizeHost & { surface: HomeCustomizeSurface }) {
  const t = useT()
  const snap = useHomeCustomize()
  const pending = useCompanionBootPending()
  const shown = snap.open && snap.surface === surface && !pending

  useEffect(() => mountHomeCustomizeSurface(surface), [surface])

  const { hasKey, apps, onApplied, onGoSettings, onOpenSpeechSettings } = host
  useLayoutEffect(() => {
    if (!shown) return
    bindHomeCustomizeHost({
      hasKey,
      apps,
      onApplied,
      onGoSettings,
      onOpenSpeechSettings,
    })
  }, [shown, hasKey, apps, onApplied, onGoSettings, onOpenSpeechSettings])
  // The port is lent while the sheet is shown, not per prop change.
  useLayoutEffect(() => () => bindHomeCustomizeHost(null), [shown])

  useEffect(() => {
    if (!shown) return
    const deactivate = activateHomeCustomize()
    consumeHomeCustomizeAsk()
    return deactivate
  }, [shown])

  if (!shown) return null
  return (
    <CompanionFaceSheet
      label={t('library.assistant.title')}
      title={t('library.assistant.title')}
      dismissLabel={t('library.assistant.close')}
      onDismiss={closeHomeCustomize}
      panelClassName="library-assistant-panel"
      testId="library-assistant-sheet"
    />
  )
}
