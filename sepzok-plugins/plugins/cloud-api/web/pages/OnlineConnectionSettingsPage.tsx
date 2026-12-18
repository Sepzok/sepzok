import { OnlineConnectionPage } from '../../../../src/components/online-settings/index.ts'
import type { SettingsPageBodyContext } from '../../../../src/lib/settings/settingsPageBody.ts'

export function renderOnlineConnectionSettingsPage(
  ctx: Pick<SettingsPageBodyContext, 'setMessage' | 'showSettingsError'>,
) {
  const { setMessage, showSettingsError } = ctx
  return (
    <OnlineConnectionPage onMessage={setMessage} onError={showSettingsError} />
  )
}