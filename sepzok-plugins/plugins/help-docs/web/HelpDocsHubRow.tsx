import { SettingsNavRow } from '../../../src/components/SettingsNavRow.tsx'
import { useT } from '../../../src/lib/i18n/react.tsx'
import { openHelpDocs } from './lib/open.ts'
import { isHelpDocsPluginActive } from './active.ts'

export function HelpDocsHubRow() {
  const t = useT()
  if (!isHelpDocsPluginActive()) return null
  return (
    <SettingsNavRow
      title={t('settings.nav.help')}
      preview={t('settings.nav.help.preview')}
      onClick={() => openHelpDocs()}
    />
  )
}