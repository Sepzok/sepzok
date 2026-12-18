import { OnlineAccountPage } from '../../../../src/components/online-settings/index.ts'
import { SettingsGroup } from '../../../../src/components/SettingsGroup'
import type { SettingsPageBodyContext } from '../../../../src/lib/settings/settingsPageBody.ts'

export function renderOnlineAccountSettingsPage(
  ctx: Pick<
    SettingsPageBodyContext,
    | 'openSettingsPage'
    | 'setMessage'
    | 'showSettingsError'
    | 'onSaved'
    | 'accountExtraRows'
  >,
) {
  const {
    openSettingsPage,
    setMessage,
    showSettingsError,
    onSaved,
    accountExtraRows,
  } = ctx
  const extraRows = accountExtraRows()
  return (
    <div className="settings-stack settings-account-body">
      {extraRows.length > 0 ? <SettingsGroup>{extraRows}</SettingsGroup> : null}
      <OnlineAccountPage
        onNavigate={openSettingsPage}
        onMessage={setMessage}
        onError={showSettingsError}
        onSettingsSaved={onSaved}
      />
    </div>
  )
}