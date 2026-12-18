import { QuotaTopUpSheet } from './components/QuotaTopUpSheet.tsx'
import type { SettingsPageBodyProps } from '../../../src/lib/settings/settingsPageBody.ts'
import type { SettingsPage } from '../../../src/lib/settingsNav.ts'
import type { ToolSettingsPageContext } from '../../../src/lib/toolSettingsPageContext.ts'

export function renderPointsManageSettingsBody({ ctx }: SettingsPageBodyProps) {
  const tool = ctx as ToolSettingsPageContext
  const { goBack, openSettingsPage } = tool
  return (
    <QuotaTopUpSheet
      presentation="embedded"
      onClose={() => {
        goBack()
      }}
      appId={null}
      lastSpend={null}
      onGoSettings={(section) => openSettingsPage(section as SettingsPage)}
    />
  )
}