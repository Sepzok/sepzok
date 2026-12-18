import { OnlineUploadsPage } from '../../../../src/components/online-settings/index.ts'
import type { SettingsPageBodyContext } from '../../../../src/lib/settings/settingsPageBody.ts'

export function renderOnlineUploadsSettingsPage(
  ctx: Pick<SettingsPageBodyContext, 'setMessage' | 'showSettingsError'>,
) {
  const { setMessage, showSettingsError } = ctx
  return (
    <OnlineUploadsPage onMessage={setMessage} onError={showSettingsError} />
  )
}