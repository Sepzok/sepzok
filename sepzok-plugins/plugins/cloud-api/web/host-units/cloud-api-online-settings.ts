import type { HostContribution } from '../../../../src/lib/capability/contributions.ts'
import { isCloudBuild } from '../../../../src/lib/cloud/index.ts'
import { officialSettingsPageBlocked } from '../../../../src/lib/cloud/officialNetwork.ts'
import { onlineConnectionSettingsVisible } from '../../../../src/lib/cloud/shippingServiceUi.ts'
import { getServiceProfile } from '../../../../src/lib/cloud/serviceProfile.ts'
import type { HostRuntimeInput } from '../../../../src/lib/capability/context.ts'
import {
  ONLINE_SETTINGS_PAGE_IDS,
  type OnlineSettingsPageId,
  renderCloudOnlineSettingsBody,
} from '../onlineSettingsPages.tsx'

const ONLINE_PAGE_TITLE_KEYS: Partial<Record<OnlineSettingsPageId, string>> = {
  'online-privacy': 'settings.page.online.privacy',
  'online-uploads': 'settings.page.online.uploads',
  'online-legal': 'settings.page.online.legal',
  'online-account': 'settings.page.online.account',
  'online-data': 'settings.userFeedback.sentTitle',
  'online-journal': 'settings.page.diagnostics.journal',
  'online-webhook': 'settings.page.diagnostics.webhook',
  'online-app-backup': 'settings.page.online.appBackup',
  'online-connection': 'settings.page.online.connection',
  'legal-doc': 'settings.page.online.legalDoc',
}

function onlineSettingsPageVisible(pageId: OnlineSettingsPageId): boolean {
  if (officialSettingsPageBlocked(pageId)) return false
  if (pageId === 'online-connection') return onlineConnectionSettingsVisible()
  if (pageId === 'online-app-backup' || pageId === 'online-legal') {
    return isCloudBuild() && getServiceProfile() === 'official'
  }
  return true
}

export const cloudApiOnlineSettingsContributions = [
  ...ONLINE_SETTINGS_PAGE_IDS.map((pageId, index) => ({
    point: 'settings.page' as const,
    id: `settings-page:${pageId}`,
    pluginId: 'cloud-api-facade',
    order: 200 + index,
    when: (_input: HostRuntimeInput) => onlineSettingsPageVisible(pageId),
    settingsPage: {
      pageId,
      titleKey: ONLINE_PAGE_TITLE_KEYS[pageId],
      render: renderCloudOnlineSettingsBody,
    },
  })),
] satisfies HostContribution[]