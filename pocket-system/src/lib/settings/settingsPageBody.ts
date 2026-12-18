import type { ReactNode } from 'react'
import type { OnlineSettingsBodyFields } from '../capability/contributions.ts'
import type { SettingsPage } from '../settingsNav.ts'
import type { ToolSettingsPageContext } from '../../views/settings/toolPages.tsx'

/** Full context for contributed settings page bodies. */
export type SettingsPageBodyContext = ToolSettingsPageContext &
  OnlineSettingsBodyFields

/** Props for a contributed settings page body (plugin-owned renderers). */
export type SettingsPageBodyProps = {
  page: SettingsPage
  ctx: SettingsPageBodyContext
}

export type SettingsPageBody = (props: SettingsPageBodyProps) => ReactNode