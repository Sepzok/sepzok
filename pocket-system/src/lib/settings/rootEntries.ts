export type SettingsRootGroupId =
  | 'general'
  | 'ai'
  | 'devices'
  | 'privacy'
  | 'advanced'
  | 'about'

export type SettingsRootEntryId =
  | 'language'
  | 'personalization'
  | 'ai'
  | 'device-connections'
  | 'privacy'
  | 'data-privacy'
  | 'developer-hub'
  | 'help-feedback'
  | 'about'

export type SettingsRootGroup = {
  id: SettingsRootGroupId
  entries: SettingsRootEntryId[]
}

const GROUP_ENTRIES: Record<SettingsRootGroupId, readonly SettingsRootEntryId[]> = {
  general: ['language', 'personalization'],
  ai: ['ai'],
  devices: ['device-connections'],
  privacy: ['privacy', 'data-privacy'],
  advanced: ['developer-hub'],
  about: ['help-feedback', 'about'],
}

const ROOT_GROUP_ORDER: readonly SettingsRootGroupId[] = [
  'general',
  'ai',
  'devices',
  'privacy',
  'advanced',
  'about',
]

export function settingsRootGroups(input: {
  hasDeviceSection: boolean
  advancedVisible: boolean
}): SettingsRootGroup[] {
  const groups: SettingsRootGroup[] = []
  for (const id of ROOT_GROUP_ORDER) {
    if (id === 'devices' && !input.hasDeviceSection) continue
    if (id === 'advanced' && !input.advancedVisible) continue
    groups.push({ id, entries: [...GROUP_ENTRIES[id]] })
  }
  return groups
}