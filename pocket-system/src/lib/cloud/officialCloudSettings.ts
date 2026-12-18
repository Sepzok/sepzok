import type { SettingsPage } from '../settingsNav.ts'

export type OfficialCloudSettingLink = {
  page: SettingsPage
  titleKey: string
  previewKey?: string
}

/** Open channels contribute no official-cloud settings links. */
export const OFFICIAL_CLOUD_SETTING_LINKS: readonly OfficialCloudSettingLink[] = []
