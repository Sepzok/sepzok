import { OnlinePrivacyHub } from '../../../../src/components/online-settings/index.ts'
import type { SettingsPageBodyContext } from '../../../../src/lib/settings/settingsPageBody.ts'

export function renderOnlinePrivacySettingsPage(
  ctx: Pick<
    SettingsPageBodyContext,
    'setMessage' | 'showSettingsError' | 'openSettingsPage'
  >,
) {
  const { setMessage, showSettingsError, openSettingsPage } = ctx
  return (
    <OnlinePrivacyHub
      onMessage={setMessage}
      onError={showSettingsError}
      onNavigate={openSettingsPage}
    />
  )
}