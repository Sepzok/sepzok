import { OnlineLegalPage } from '../../../../src/components/online-settings/index.ts'
import type { SettingsPageBodyContext } from '../../../../src/lib/settings/settingsPageBody.ts'

export function renderOnlineLegalSettingsPage(
  ctx: Pick<SettingsPageBodyContext, 'openSettingsPage'>,
) {
  return <OnlineLegalPage onNavigate={ctx.openSettingsPage} />
}