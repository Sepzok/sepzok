import { OnlineLegalDocPage } from '../../../../src/components/online-settings/index.ts'
import type { SettingsPageBodyContext } from '../../../../src/lib/settings/settingsPageBody.ts'

export function renderLegalDocSettingsPage(
  ctx: Pick<SettingsPageBodyContext, 'legalDocId'>,
) {
  return <OnlineLegalDocPage legalDocId={ctx.legalDocId} />
}