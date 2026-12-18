import type { HelpArticleId, HelpSectionId, ResolvedHelpView } from '../lib/help/catalog.ts'
import type { SettingsPage } from '../lib/settingsNav.ts'

/** Implemented in `plugins/help-docs/web/HelpDocsSettingsPage.tsx` (mounted by HelpDocsHost). */
export function HelpDocsSettingsPage(_props: {
  view: ResolvedHelpView
  onOpenSection: (sectionId: HelpSectionId) => void
  onOpenArticle: (articleId: HelpArticleId) => void
  onOpenSettings: (page: SettingsPage) => void
}): null {
  return null
}