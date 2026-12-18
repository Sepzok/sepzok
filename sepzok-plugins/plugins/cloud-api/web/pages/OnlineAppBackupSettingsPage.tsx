import { OnlineAppBackupPage } from '../../../../src/components/online-settings/index.ts'
import type { SettingsPageBodyContext } from '../../../../src/lib/settings/settingsPageBody.ts'

export function renderOnlineAppBackupSettingsPage(
  ctx: Pick<
    SettingsPageBodyContext,
    'openSettingsPage' | 'setMessage' | 'showSettingsError'
  >,
) {
  const { openSettingsPage, setMessage, showSettingsError } = ctx
  return (
    <OnlineAppBackupPage
      onNavigate={openSettingsPage}
      onMessage={setMessage}
      onError={showSettingsError}
    />
  )
}