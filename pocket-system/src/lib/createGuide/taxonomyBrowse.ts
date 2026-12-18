/**
 * Home browse category titles — L1 index only, no direction catalog chunk.
 */

import { CREATE_GUIDE_L1_CATEGORIES } from './directionTaxonomy/guideL1Index.generated.ts'
import {
  canonicalDomainId,
  GAMES_POOL_ID,
  leftoverShelfLabel,
  type CreateGuideCategory,
} from './taxonomyCore.ts'

function normalizeGuideName(raw: string | null | undefined): string {
  return (raw ?? '').trim().replace(/\s+/g, ' ')
}

function browseCategoryById(id: string): CreateGuideCategory | undefined {
  const canonical = canonicalDomainId(id)
  if (canonical === GAMES_POOL_ID) {
    return { id: GAMES_POOL_ID, titleZh: '游戏', titleEn: 'Games', tree: 'game' }
  }
  return CREATE_GUIDE_L1_CATEGORIES.find((c) => c.id === canonical)
}

/** Create-page L1 titles in catalog order (应用 then 游戏). */
export function createGuideCategoryTitles(
  locale: 'zh-CN' | 'en',
): string[] {
  return CREATE_GUIDE_L1_CATEGORIES.map((c) =>
    locale === 'en' ? c.titleEn : c.titleZh,
  )
}

/**
 * Map a stored library category onto the create-page L1 title, or null if it
 * is a user-made name (not in the create catalog).
 */
export function matchCreateGuideCategoryTitle(
  raw: string | null | undefined,
  locale: 'zh-CN' | 'en' = 'zh-CN',
): string | null {
  const n = normalizeGuideName(raw)
  if (!n) return null
  const byId = browseCategoryById(canonicalDomainId(n)) ?? browseCategoryById(n)
  if (byId) return locale === 'en' ? byId.titleEn : byId.titleZh
  const leftover = leftoverShelfLabel(n)
  if (leftover) return locale === 'en' ? leftover.en : leftover.zh
  const hit = CREATE_GUIDE_L1_CATEGORIES.find(
    (c) => c.titleZh === n || c.titleEn === n,
  )
  return hit ? (locale === 'en' ? hit.titleEn : hit.titleZh) : null
}

/** Persist create-draft labels as catalog titles; keep custom names as-is. */
export function libraryCategoryFromCreateLabel(
  raw: string | null | undefined,
): string {
  const n = normalizeGuideName(raw)
  if (!n) return ''
  return matchCreateGuideCategoryTitle(n, 'zh-CN') ?? n
}