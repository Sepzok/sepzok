import type { ReactNode } from 'react'
import type { SettingsPage } from '../../../src/lib/settingsNav.ts'
import type {
  SettingsPageBodyContext,
  SettingsPageBodyProps,
} from '../../../src/lib/settings/settingsPageBody.ts'
import { renderLegalDocSettingsPage } from './pages/LegalDocSettingsPage.tsx'
import { renderOnlineAccountSettingsPage } from './pages/OnlineAccountSettingsPage.tsx'
import { renderOnlineAppBackupSettingsPage } from './pages/OnlineAppBackupSettingsPage.tsx'
import { renderOnlineConnectionSettingsPage } from './pages/OnlineConnectionSettingsPage.tsx'
import { renderOnlineDataSettingsPage } from './pages/OnlineDataSettingsPage.tsx'
import { renderOnlineJournalSettingsPage } from './pages/OnlineJournalSettingsPage.tsx'
import { renderOnlineLegalSettingsPage } from './pages/OnlineLegalSettingsPage.tsx'
import { renderOnlinePrivacySettingsPage } from './pages/OnlinePrivacySettingsPage.tsx'
import { renderOnlineUploadsSettingsPage } from './pages/OnlineUploadsSettingsPage.tsx'
import { renderOnlineWebhookSettingsPage } from './pages/OnlineWebhookSettingsPage.tsx'

export const ONLINE_SETTINGS_PAGE_IDS = [
  'online-privacy',
  'online-uploads',
  'online-legal',
  'online-account',
  'online-data',
  'online-journal',
  'online-webhook',
  'online-app-backup',
  'online-connection',
  'legal-doc',
] as const satisfies readonly SettingsPage[]

export type OnlineSettingsPageId = (typeof ONLINE_SETTINGS_PAGE_IDS)[number]

function isOnlineSettingsPage(page: SettingsPage): page is OnlineSettingsPageId {
  return (ONLINE_SETTINGS_PAGE_IDS as readonly string[]).includes(page)
}

function renderOnlinePage(
  page: OnlineSettingsPageId,
  ctx: SettingsPageBodyContext,
): ReactNode {
  switch (page) {
    case 'online-privacy':
      return renderOnlinePrivacySettingsPage(ctx)
    case 'online-uploads':
      return renderOnlineUploadsSettingsPage(ctx)
    case 'online-legal':
      return renderOnlineLegalSettingsPage(ctx)
    case 'online-account':
      return renderOnlineAccountSettingsPage(ctx)
    case 'online-data':
      return renderOnlineDataSettingsPage(ctx)
    case 'online-journal':
      return renderOnlineJournalSettingsPage(ctx)
    case 'online-webhook':
      return renderOnlineWebhookSettingsPage(ctx)
    case 'online-app-backup':
      return renderOnlineAppBackupSettingsPage(ctx)
    case 'online-connection':
      return renderOnlineConnectionSettingsPage(ctx)
    case 'legal-doc':
      return renderLegalDocSettingsPage(ctx)
    default: {
      const _exhaustive: never = page
      return _exhaustive
    }
  }
}

export function renderCloudOnlineSettingsBody({
  page,
  ctx,
}: SettingsPageBodyProps): ReactNode | null {
  if (!isOnlineSettingsPage(page)) return null
  return renderOnlinePage(page, ctx)
}