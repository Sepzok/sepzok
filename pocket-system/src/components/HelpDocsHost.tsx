import type { SettingsPage } from '../lib/settingsNav.ts'

/**
 * Help overlay UI lives in `plugins/help-docs/` and mounts through `HostOverlays`.
 */
export type HelpDocsHostProps = {
  settingsOpen: boolean
  onOpenSettingsAway: (page: SettingsPage) => void
}

export function HelpDocsHost(): null {
  return null
}