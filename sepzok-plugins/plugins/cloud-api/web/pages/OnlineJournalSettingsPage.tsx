import { OnlineJournalPage } from '../../../../src/components/online-settings/index.ts'
import type { SettingsPageBodyContext } from '../../../../src/lib/settings/settingsPageBody.ts'

export function renderOnlineJournalSettingsPage(
  ctx: Pick<SettingsPageBodyContext, 'setMessage' | 'showSettingsError'>,
) {
  const { setMessage, showSettingsError } = ctx
  return (
    <OnlineJournalPage onMessage={setMessage} onError={showSettingsError} />
  )
}