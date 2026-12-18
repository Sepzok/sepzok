/**
 * Industry taxonomy for create picker + official shelf domain labels.
 * Official shelf chips stay on DOMAIN_CHIP_ORDER — do not add new ids there.
 * Old ids only exist as aliases for leftover cloud / cached rows.
 */

export {
  CUSTOM_STORE_ID,
  DOMAIN_CHIP_ORDER,
  GAMES_POOL_ID,
  LEGACY_DOMAIN_ALIAS,
  LEGACY_L1,
  LEGACY_TOPICS,
  VOXEL_WORLD_TOPIC_ID,
  canonicalDomainId,
  defaultFormForDomain,
  directionCategoryId,
  directionTopicId,
  isCreateDomainId,
  isCustomStoreId,
  isGameCreateDomain,
  leftoverShelfLabel,
  picksVoxelWorldTopic,
  shelfDomainId,
  topicIsListed,
} from './taxonomyCore.ts'
export type {
  CreateDomainId,
  CreateGuideCategory,
  CreateGuideCategoryId,
  CreateGuideTopic,
  CreateTopicId,
  StorePickId,
  TopicGuideOpts,
} from './taxonomyCore.ts'

export {
  createGuideCategoryTitles,
  libraryCategoryFromCreateLabel,
  matchCreateGuideCategoryTitle,
} from './taxonomyBrowse.ts'

export {
  CREATE_GUIDE_CATEGORIES,
  CREATE_GUIDE_TOPICS,
} from './taxonomyGuideTables.ts'

import {
  LEGACY_DOMAIN_ALIAS,
  LEGACY_TOPICS,
  GAMES_POOL_ID,
  canonicalDomainId,
  directionCategoryId,
  isCreateDomainId,
  isCustomStoreId,
  topicIsListed,
  type CreateDomainId,
  type CreateGuideCategory,
  type CreateGuideTopic,
  type TopicGuideOpts,
} from './taxonomyCore.ts'
import {
  CREATE_GUIDE_CATEGORIES,
  CREATE_GUIDE_TOPICS,
} from './taxonomyGuideTables.ts'

export function categoryById(id: string): CreateGuideCategory | undefined {
  const canonical = canonicalDomainId(id)
  if (canonical === GAMES_POOL_ID) {
    return { id: GAMES_POOL_ID, titleZh: '游戏', titleEn: 'Games', tree: 'game' }
  }
  return CREATE_GUIDE_CATEGORIES.find((c) => c.id === canonical)
}

export function categoriesForGuide(_opts?: TopicGuideOpts): CreateGuideCategory[] {
  return [...CREATE_GUIDE_CATEGORIES]
}

export function topicsForCategory(
  category: CreateDomainId,
  opts?: TopicGuideOpts,
): CreateGuideTopic[] {
  const canonical = canonicalDomainId(category)
  return CREATE_GUIDE_TOPICS.filter((topic) => {
    if (!topicIsListed(topic, opts)) return false
    if (canonical === GAMES_POOL_ID) return topic.category.startsWith('game:')
    return topic.category === canonical
  })
}

export function topicsForCategories(
  categories: readonly string[],
  opts?: TopicGuideOpts,
): CreateGuideTopic[] {
  const seen = new Set<string>()
  const out: CreateGuideTopic[] = []
  for (const raw of categories) {
    const id = LEGACY_DOMAIN_ALIAS[raw] ?? raw
    if (!isCreateDomainId(id) && !isCreateDomainId(raw)) continue
    for (const topic of topicsForCategory(raw, opts)) {
      if (seen.has(topic.id)) continue
      seen.add(topic.id)
      out.push(topic)
    }
  }
  return out
}

export function topicsForGuide(opts?: TopicGuideOpts): CreateGuideTopic[] {
  return CREATE_GUIDE_TOPICS.filter((topic) => topicIsListed(topic, opts))
}

export function getTopicById(
  id: string,
  opts?: TopicGuideOpts,
): CreateGuideTopic | undefined {
  const listed = topicsForGuide(opts)
  const direct = listed.find((topic) => topic.id === id)
  if (direct) return direct
  const hint = LEGACY_TOPICS.find((row) => row.id === id)
  if (!hint) return undefined
  const cat = canonicalDomainId(hint.category)
  const pool =
    cat === GAMES_POOL_ID
      ? listed.filter((topic) => topic.category.startsWith('game:'))
      : listed.filter((topic) => topic.category === cat)
  const byTitle = pool.find((topic) => topic.titleZh === hint.titleZh)
  if (byTitle) return byTitle
  if (hint.category === GAMES_POOL_ID) {
    const catId = directionCategoryId('game', hint.titleZh)
    const l1 = CREATE_GUIDE_CATEGORIES.find((c) => c.id === catId)
    if (l1) {
      return {
        id: catId,
        category: catId,
        titleZh: hint.titleZh,
        titleEn: l1.titleEn,
      }
    }
  }
  const unrestricted = topicsForGuide({ allowHeavy: true, allowVoxel: true })
  const known =
    cat === GAMES_POOL_ID
      ? unrestricted.some(
          (topic) =>
            topic.titleZh === hint.titleZh && topic.category.startsWith('game:'),
        )
      : unrestricted.some(
          (topic) => topic.category === cat && topic.titleZh === hint.titleZh,
        )
  if (!known && cat !== GAMES_POOL_ID) {
    return {
      id: hint.id,
      category: cat,
      titleZh: hint.titleZh,
      titleEn: hint.titleZh,
    }
  }
  return undefined
}

export function pickRandomTopic(opts?: TopicGuideOpts & {
  category?: CreateDomainId
  categories?: readonly string[]
  topicIds?: readonly string[]
  excludeId?: string
  random?: () => number
}): CreateGuideTopic | undefined {
  const pool = (
    opts?.topicIds?.length
      ? opts.topicIds
          .map((raw) => getTopicById(raw, opts))
          .filter((topic): topic is CreateGuideTopic => Boolean(topic))
      : opts?.categories?.length
        ? topicsForCategories(opts.categories, opts)
        : opts?.category
          ? topicsForCategory(opts.category, opts)
          : topicsForGuide(opts)
  ).filter((topic) => topic.id !== opts?.excludeId)
  if (!pool.length) return undefined
  const rand = opts?.random ?? Math.random
  const idx = Math.min(
    pool.length - 1,
    Math.max(0, Math.floor(rand() * pool.length)),
  )
  return pool[idx]
}

export function storeCategoryLabel(
  id: string | null | undefined,
  locale: 'zh-CN' | 'en',
  custom?: string,
): string {
  if (isCustomStoreId(id)) {
    const text = (custom ?? '').trim()
    return text || (locale === 'en' ? 'Other' : '其他')
  }
  const cat = id ? categoryById(id) : undefined
  if (!cat) return ''
  return locale === 'en' ? cat.titleEn : cat.titleZh
}

export function storeTopicLabel(
  id: string | null | undefined,
  locale: 'zh-CN' | 'en',
  custom?: string,
  opts?: TopicGuideOpts,
): string {
  if (isCustomStoreId(id)) {
    const text = (custom ?? '').trim()
    return text || (locale === 'en' ? 'Other' : '其他')
  }
  const topic = id ? getTopicById(id, opts) : undefined
  if (!topic) return ''
  return locale === 'en' ? topic.titleEn : topic.titleZh
}