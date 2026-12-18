import { AppUpdatePanel } from '../../../components/AppUpdatePanel'
import type { ToolSettingsPageContext } from '../toolPages.tsx'

export function renderAppUpdateSettingsPage(
  ctx: Pick<
    ToolSettingsPageContext,
    'openSettingsPage' | 'setError' | 'setMessage' | 'showSettingsError'
  >,
) {
  const { openSettingsPage, setError, setMessage, showSettingsError } = ctx
  return (
    <AppUpdatePanel
      section="hub"
      onNavigate={(section) =>
        openSettingsPage(
          section === 'source' ? 'application-update-source' : 'application-update-auto',
        )
      }
      onMessage={(msg) => {
        setError('')
        setMessage(msg)
      }}
      onError={showSettingsError}
    />
  )
}
