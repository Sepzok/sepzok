import { HelpFeedbackPanel } from '../../../../src/components/online-settings/index.ts'
import type { SettingsPageBodyContext } from '../../../../src/lib/settings/settingsPageBody.ts'

export function renderOnlineDataSettingsPage(
  ctx: Pick<
    SettingsPageBodyContext,
    'openSettingsPage' | 'setMessage' | 'onOpenApp'
  >,
) {
  const { openSettingsPage, setMessage, onOpenApp } = ctx
  return (
    <HelpFeedbackPanel
      onNavigate={openSettingsPage}
      onMessage={setMessage}
      onOpenApp={onOpenApp}
    />
  )
}