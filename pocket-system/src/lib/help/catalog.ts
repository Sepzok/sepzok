import { CLOUD_BACKUP_AVAILABLE } from '../cloud/backupAvailability.ts'
/** In-app help tree: section → article. Copy lives in i18n `help.*`. */

import { appUpdateEnabled, onDevicePluginsAllowed } from '../distribution/mode.ts'
import { PERSONAL_WEB } from '../personalWeb.ts'
import type { SettingsPage } from '../settingsNav.ts'

export const HELP_SECTION_IDS = [
  'start',
  'home',
  'library',
  'discover',
  'make',
  'ask',
  'create',
  'ai',
  'connect',
  'account',
  'support',
  'more',
] as const

export type HelpSectionId = (typeof HELP_SECTION_IDS)[number]

export const HELP_ARTICLE_IDS = [
  'start-what',
  'start-tabs',
  'start-first',
  'home-inuse',
  'home-dictate',
  'home-scan',
  'home-theme',
  'home-cloud',
  'library-shelves',
  'library-open',
  'library-transfer',
  'library-pin',
  'library-restore',
  'discover-try',
  'open-app-replica',
  'make-describe',
  'make-preview',
  'make-plan-history',
  'make-prefs',
  'make-repair',
  'ask-how',
  'ask-invoke',
  'ask-remind',
  'ask-share',
  'ask-home',
  'ask-list',
  'ask-device',
  'ask-look',
  'ask-ai',
  'ask-keyboard',
  'ask-connect',
  'ask-search',
  'ask-connections',
  'ask-weixin',
  'ask-game',
  'ask-studio',
  'create-play',
  'create-p3d',
  'create-draw',
  'ai-official',
  'ai-ondevice',
  'ai-speech',
  'ai-keyboard',
  'connect-gateway',
  'connect-cast',
  'connect-share',
  'account-login',
  'account-backup',
  'account-feedback',
  'account-update',
  'account-quota',
  'account-billing',
  'account-refund',
  'account-close',
  'account-permissions',
  'account-privacy',
  'account-ai-content',
  'account-report',
  'support-login',
  'support-ai',
  'support-payment',
  'support-restore',
  'support-contact',
  'more-look',
  'more-audit',
  'more-developer',
] as const

export type HelpArticleId = (typeof HELP_ARTICLE_IDS)[number]

export type HelpArticle = {
  id: HelpArticleId
  sectionId: HelpSectionId
  /** Only when the article maps to a real settings page. */
  settingsPage?: SettingsPage
}

export type HelpSection = {
  id: HelpSectionId
  articles: readonly HelpArticleId[]
}

const SECTION_ARTICLES: Record<HelpSectionId, readonly HelpArticleId[]> = {
  start: ['start-what', 'start-tabs', 'start-first'],
  home: ['home-inuse', 'home-dictate', 'home-scan', 'home-theme', 'home-cloud'],
  library: [
    'library-shelves',
    'library-open',
    'library-transfer',
    'library-pin',
    'library-restore',
  ],
  discover: ['discover-try', 'open-app-replica'],
  make: [
    'make-describe',
    'make-preview',
    'make-plan-history',
    'make-prefs',
    'make-repair',
  ],
  ask: [
    'ask-how',
    'ask-invoke',
    'ask-remind',
    'ask-share',
    'ask-home',
    'ask-list',
    'ask-device',
    'ask-look',
    'ask-ai',
    'ask-keyboard',
    'ask-connect',
    'ask-search',
    'ask-connections',
    'ask-weixin',
    'ask-game',
    'ask-studio',
  ],
  create: ['create-play', 'create-p3d', 'create-draw'],
  ai: ['ai-official', 'ai-ondevice', 'ai-speech', 'ai-keyboard'],
  connect: [
    'connect-gateway',
    'connect-cast',
    'connect-share',
  ],
  account: [
    'account-login',
    'account-quota',
    'account-billing',
    'account-refund',
    'account-close',
    'account-backup',
    'account-permissions',
    'account-privacy',
    'account-ai-content',
    'account-report',
    'account-feedback',
    'account-update',
  ],
  support: [
    'support-login',
    'support-ai',
    'support-payment',
    'support-restore',
    'support-contact',
  ],
  more: ['more-look', 'more-audit', 'more-developer'],
}

/** Articles whose body strings differ by legal pack ({@link helpArticleBodyKeyForPack}). */
export const HELP_PACK_BODY_ARTICLE_IDS = [
  'account-quota',
  'account-billing',
  'account-refund',
  'account-close',
  'account-permissions',
  'account-privacy',
  'account-report',
  'support-login',
  'support-ai',
  'support-payment',
  'support-restore',
  'support-contact',
] as const satisfies readonly HelpArticleId[]

const HELP_PACK_BODY_SET = new Set<string>(HELP_PACK_BODY_ARTICLE_IDS)

export function helpArticleUsesPackBody(id: HelpArticleId): boolean {
  return HELP_PACK_BODY_SET.has(id)
}

const ARTICLE_SETTINGS: Partial<Record<HelpArticleId, SettingsPage>> = {
  'home-theme': 'home-appearance',
  'make-prefs': 'create-prefs',
  'ai-official': 'ai',
  'ai-ondevice': 'ai-ondevice',
  'ai-speech': 'speech',
  'ai-keyboard': 'keyboard',
  'connect-gateway': 'gateway',
  'account-login': 'online-account',
  'account-quota': 'online-account',
  'account-billing': 'online-account',
  'account-refund': 'online-account',
  'account-close': 'online-account',
  'account-backup': 'local-data',
  'account-permissions': 'network-audit',
  'account-privacy': 'online-privacy',
  'account-ai-content': 'ai',
  'account-report': 'online-data',
  'account-feedback': 'online-data',
  'account-update': 'application-update',
  'support-login': 'online-account',
  'support-ai': 'ai',
  'support-payment': 'online-account',
  'support-restore': 'local-data',
  'support-contact': 'online-data',
  'more-look': 'appearance',
  'more-audit': 'network-audit',
  'more-developer': 'developer-hub',
}

const ARTICLE_SECTION = new Map<HelpArticleId, HelpSectionId>()
for (const sectionId of HELP_SECTION_IDS) {
  for (const articleId of SECTION_ARTICLES[sectionId]) {
    ARTICLE_SECTION.set(articleId, sectionId)
  }
}

/** All section ids; article lists respect {@link helpArticleVisible}. */
export function listHelpSections(): readonly HelpSection[] {
  return HELP_SECTION_IDS.map((id) => helpSectionById(id))
}

/** @deprecated Prefer {@link listHelpSections} (filters hidden articles). */
export const HELP_SECTIONS: readonly HelpSection[] = HELP_SECTION_IDS.map(
  (id) => ({
    id,
    articles: SECTION_ARTICLES[id],
  }),
)

export function isHelpSectionId(value: unknown): value is HelpSectionId {
  return (
    typeof value === 'string' &&
    (HELP_SECTION_IDS as readonly string[]).includes(value)
  )
}

export function isHelpArticleId(value: unknown): value is HelpArticleId {
  return (
    typeof value === 'string' &&
    (HELP_ARTICLE_IDS as readonly string[]).includes(value)
  )
}

/** Every remaining help article is listed. Retired articles are not in the tree. */
export function helpArticleVisible(
  id: HelpArticleId,
  env?: ImportMetaEnv,
): boolean {
  if (!(HELP_ARTICLE_IDS as readonly string[]).includes(id)) return false
  if (id === 'account-backup' && !CLOUD_BACKUP_AVAILABLE) return false
  if (PERSONAL_WEB && ['library-transfer', 'library-pin'].includes(id)) return false
  if (id === 'account-update' && !appUpdateEnabled(env)) return false
  if (id === 'ai-ondevice' && !onDevicePluginsAllowed(env)) return false
  return true
}

export function helpSectionById(id: HelpSectionId): HelpSection {
  return {
    id,
    articles: SECTION_ARTICLES[id].filter((articleId) => helpArticleVisible(articleId)),
  }
}

export function helpArticleById(id: HelpArticleId): HelpArticle {
  const sectionId = ARTICLE_SECTION.get(id)
  if (!sectionId) {
    throw new Error(`help: article ${id} is not in any section`)
  }
  return {
    id,
    sectionId,
    settingsPage: ARTICLE_SETTINGS[id],
  }
}

export function helpBodyParagraphs(body: string): string[] {
  return body
    .split(/\n\n+/)
    .map((part) => part.trim())
    .filter(Boolean)
}

export type ResolvedHelpView =
  | { page: 'help' }
  | { page: 'help-section'; sectionId: HelpSectionId }
  | { page: 'help-article'; sectionId: HelpSectionId; articleId: HelpArticleId }

/** One help-tree step. `null` means leave help for the ordinary 包包 menu. */
export function peelHelpView(view: ResolvedHelpView): ResolvedHelpView | null {
  if (view.page === 'help-article') {
    return { page: 'help-section', sectionId: view.sectionId }
  }
  if (view.page === 'help-section') {
    return { page: 'help' }
  }
  return null
}

export function helpOverlayTitleKey(view: ResolvedHelpView): string {
  if (view.page === 'help-article') return helpArticleTitleKey(view.articleId)
  if (view.page === 'help-section') return helpSectionTitleKey(view.sectionId)
  return 'settings.page.help'
}

/** Missing or unknown ids fall back to the help index. */
export function resolveHelpView(input: {
  page: string
  sectionId?: unknown
  articleId?: unknown
}): ResolvedHelpView {
  if (input.page === 'help-article' && isHelpArticleId(input.articleId)) {
    if (!helpArticleVisible(input.articleId)) return { page: 'help' }
    const article = helpArticleById(input.articleId)
    return {
      page: 'help-article',
      sectionId: article.sectionId,
      articleId: article.id,
    }
  }
  if (input.page === 'help-section' && isHelpSectionId(input.sectionId)) {
    return { page: 'help-section', sectionId: input.sectionId }
  }
  return { page: 'help' }
}

export function helpSectionTitleKey(id: HelpSectionId): string {
  return `help.section.${id}.title`
}

export function helpSectionPreviewKey(id: HelpSectionId): string {
  return `help.section.${id}.preview`
}

export function helpArticleTitleKey(id: HelpArticleId): string {
  return `help.article.${id}.title`
}

export function helpArticlePreviewKey(id: HelpArticleId): string {
  return `help.article.${id}.preview`
}

export function helpArticleBodyKey(id: HelpArticleId): string {
  return `help.article.${id}.body`
}
