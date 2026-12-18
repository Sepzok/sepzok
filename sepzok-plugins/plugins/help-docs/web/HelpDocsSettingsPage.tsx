import { useEffect, useState } from 'react'
import { SettingsActionRow } from '../../../src/components/SettingsActionRow.tsx'
import { SettingsGroup } from '../../../src/components/SettingsGroup.tsx'
import { SettingsGroupItem } from '../../../src/components/SettingsGroupItem.tsx'
import { SettingsNavRow } from '../../../src/components/SettingsNavRow.tsx'
import { legalPackId } from '../../../src/lib/distribution/compliance.ts'
import {
  helpArticleBodyKeyForPack,
  helpArticlePreviewKeyForPack,
} from '../../../src/lib/help/packBody.ts'
import {
  helpArticleById,
  helpArticleTitleKey,
  helpBodyParagraphs,
  helpSectionById,
  helpSectionPreviewKey,
  helpSectionTitleKey,
  listHelpSections,
  type HelpArticleId,
  type HelpSectionId,
  type ResolvedHelpView,
} from '../../../src/lib/help/catalog.ts'
import {
  loadIllustratedHelp,
  type IllustratedArticle,
} from '../../../src/lib/help/illustrated.ts'
import { useLocale, useT } from '../../../src/lib/i18n/react.tsx'
import type { SettingsPage } from '../../../src/lib/settingsNav.ts'

type Props = {
  view: ResolvedHelpView
  onOpenSection: (sectionId: HelpSectionId) => void
  onOpenArticle: (articleId: HelpArticleId) => void
  onOpenSettings: (page: SettingsPage) => void
}

export function HelpDocsSettingsPage({
  view,
  onOpenSection,
  onOpenArticle,
  onOpenSettings,
}: Props) {
  const t = useT()
  const locale = useLocale()
  const [illustrated, setIllustrated] = useState<IllustratedArticle | null>(null)

  useEffect(() => {
    if (view.page !== 'help-article') {
      setIllustrated(null)
      return
    }
    const articleId = view.articleId
    let cancelled = false
    void loadIllustratedHelp(articleId, locale).then((loaded) => {
      if (!cancelled) setIllustrated(loaded)
    })
    return () => {
      cancelled = true
    }
  }, [view, locale])

  if (view.page === 'help-article') {
    const article = helpArticleById(view.articleId)
    const paragraphs = helpBodyParagraphs(
      t(helpArticleBodyKeyForPack(article.id, legalPackId())),
    )
    return (
      <div className="settings-stack">
        <SettingsGroup>
          <SettingsGroupItem className="help-article">
            {illustrated ? (
              <ol className="help-illustrated">
                {illustrated.steps.map((step, index) => (
                  <li key={`${step.image}-${index}`} className="help-illustrated-step">
                    <p className="help-illustrated-title">{step.title}</p>
                    {step.description ? (
                      <p className="help-illustrated-desc">{step.description}</p>
                    ) : null}
                    <img
                      className="help-illustrated-image"
                      src={step.image}
                      alt={step.title}
                    />
                  </li>
                ))}
              </ol>
            ) : (
              paragraphs.map((paragraph, index) => (
                <p key={index}>{paragraph}</p>
              ))
            )}
          </SettingsGroupItem>
        </SettingsGroup>
        {article.settingsPage ? (
          <SettingsGroup>
            <SettingsActionRow
              title={t('help.openSettings')}
              onClick={() => {
                const page = article.settingsPage
                if (page) onOpenSettings(page)
              }}
            />
          </SettingsGroup>
        ) : null}
      </div>
    )
  }

  if (view.page === 'help-section') {
    const section = helpSectionById(view.sectionId)
    return (
      <div className="settings-stack">
        <SettingsGroup>
          {section.articles.map((articleId) => (
            <SettingsNavRow
              key={articleId}
              title={t(helpArticleTitleKey(articleId))}
              preview={t(helpArticlePreviewKeyForPack(articleId, legalPackId()))}
              onClick={() => onOpenArticle(articleId)}
            />
          ))}
        </SettingsGroup>
      </div>
    )
  }

  return (
    <div className="settings-stack">
      <SettingsGroup>
        {listHelpSections().map((section) => (
          <SettingsNavRow
            key={section.id}
            title={t(helpSectionTitleKey(section.id))}
            preview={t(helpSectionPreviewKey(section.id))}
            onClick={() => onOpenSection(section.id)}
          />
        ))}
      </SettingsGroup>
    </div>
  )
}