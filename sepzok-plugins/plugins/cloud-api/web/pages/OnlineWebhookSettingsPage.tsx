import { OnlineWebhookPage } from '../../../../src/components/online-settings/index.ts'
import type { SettingsPageBodyContext } from '../../../../src/lib/settings/settingsPageBody.ts'

export function renderOnlineWebhookSettingsPage(
  ctx: Pick<SettingsPageBodyContext, 'setMessage' | 'setError'>,
) {
  const { setMessage, setError } = ctx
  return <OnlineWebhookPage onMessage={setMessage} onError={setError} />
}