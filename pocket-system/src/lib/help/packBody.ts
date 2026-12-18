/** Resolve help article body i18n keys by legal pack (zh-CN vs intl). */

import { legalPackId } from '../distribution/compliance.ts'
import type { HelpArticleId } from './catalog.ts'
import { helpArticlePreviewKey, helpArticleUsesPackBody } from './catalog.ts'

const PACK_SPLIT_PREVIEW_ARTICLE_IDS = new Set<HelpArticleId>(['support-login'])

export type HelpBodyPackVariant = 'cn' | 'intl'

export function helpBodyPackVariant(
  pack: string = legalPackId(),
): HelpBodyPackVariant {
  return pack.trim().toLowerCase() === 'zh-cn' ? 'cn' : 'intl'
}

/** i18n key for the article body shown in the current install pack. */
export function helpArticleBodyKeyForPack(
  id: HelpArticleId,
  pack?: string,
): string {
  if (helpArticleUsesPackBody(id)) {
    const variant = helpBodyPackVariant(pack ?? legalPackId())
    return `help.article.${id}.body.${variant}`
  }
  return `help.article.${id}.body`
}

/** i18n key for the article list preview shown in the current install pack. */
export function helpArticlePreviewKeyForPack(
  id: HelpArticleId,
  pack?: string,
): string {
  if (helpArticleUsesPackBody(id) && PACK_SPLIT_PREVIEW_ARTICLE_IDS.has(id)) {
    const variant = helpBodyPackVariant(pack ?? legalPackId())
    return `help.article.${id}.preview.${variant}`
  }
  return helpArticlePreviewKey(id)
}