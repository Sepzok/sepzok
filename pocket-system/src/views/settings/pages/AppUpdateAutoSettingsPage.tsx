import { AppUpdatePanel } from '../../../components/AppUpdatePanel'
import type { ToolSettingsPageContext } from '../toolPages.tsx'

export function renderAppUpdateAutoSettingsPage(
  ctx: Pick<ToolSettingsPageContext, 'setError' | 'setMessage' | 'showSettingsError'>,
) {
  const { setError, setMessage, showSettingsError } = ctx
  return (
    <AppUpdatePanel
      section="auto"
      onMessage={(msg) => {
        setError('')
        setMessage(msg)
      }}
      onError={showSettingsError}
    />
  )
}
