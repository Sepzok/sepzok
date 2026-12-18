/** Starter prompts for the create-app newbie guide (user-facing chips). */

export {
  HEAVY_APP_CONSTRAINT,
  LIGHT_APP_CONSTRAINT,
  guideConstraintTail,
  stripGuideConstraintTail,
  withGuideConstraint,
} from './guideConstraints.ts'
import {
  getOfficialTemplate,
  OFFICIAL_TEMPLATES,
} from '../officialTemplates/catalog.ts'
import {
  CREATE_GUIDE_CATEGORIES,
  canonicalDomainId,
  categoriesForGuide as taxonomyCategoriesForGuide,
  getTopicById,
  isCustomStoreId,
  type CreateGuideCategory,
  type CreateGuideCategoryId,
} from './taxonomy.ts'
import {
  CREATE_GUIDE_EXAMPLES,
  wrapCustomGoal,
  type CreateGuideExample,
} from './catalogExamples.ts'
export {
  CREATE_GUIDE_EXAMPLES,
  examplePrompt,
  getExampleById,
  wrapCustomGoal,
  type CreateGuideExample,
} from './catalogExamples.ts'

export type { CreateGuideCategory, CreateGuideCategoryId }
export { CREATE_GUIDE_CATEGORIES }

export const CREATE_GUIDE_MODIFY_PROMPT =
  '在现有应用上做一次小改动：把主色改成深蓝，并在显眼位置加一个「重置」按钮（清空或恢复初始状态）。保持单页本地、改动尽量小。'

export { promptLooksMinorTargeted } from './catalogGuards.ts'

/** First empty-create send: wrap only when the user chose「自己写」. */
export function draftForEmptyCreateSend(
  draft: string,
  opts?: {
    locale?: 'zh-CN' | 'en'
    customActive?: boolean
    allowHeavy?: boolean
  },
): string {
  const trimmed = draft.trim()
  if (!trimmed || opts?.customActive !== true) return trimmed
  return wrapCustomGoal(trimmed, {
    locale: opts.locale,
    allowHeavy: opts.allowHeavy,
  })
}

/** Whether this send should silently attach guide constraint tails. */
export function shouldAttachGuideConstraint(opts: {
  createGuidePhase?: string | null
  hasUserMessages: boolean
}): boolean {
  return !opts.hasUserMessages
}

/**
 * Map a create-guide example chip id to an official template id for install.
 * Prefer `createGuideExampleId` on the catalog; fall back to template id match
 * (covers webgl-lite / webgl-full / webgl-game).
 */
export function resolveCreateGuideTemplateId(
  exampleId: string,
): string | undefined {
  const byGuide = OFFICIAL_TEMPLATES.find(
    (t) => t.createGuideExampleId === exampleId,
  )
  if (byGuide) return byGuide.id
  return getOfficialTemplate(exampleId)?.id
}

/** Always false: samples are not fetched from the online shelf. */
export function createGuideExampleNeedsOnline(_exampleId: string): boolean {
  return false
}

export function categoriesForGuide(opts?: {
  allowHeavy?: boolean
}): CreateGuideCategory[] {
  return taxonomyCategoriesForGuide(opts)
}

export function examplesForCategory(
  category: CreateGuideCategoryId,
  opts?: { allowHeavy?: boolean },
): CreateGuideExample[] {
  const allowHeavy = opts?.allowHeavy === true
  return CREATE_GUIDE_EXAMPLES.filter(
    (e) => exampleMatchesCategory(e, category) && (allowHeavy || !e.heavy),
  )
}

/** Category filter for create-guide examples. `custom` / `all` / null = every visible example. */
export type LuckyPoolId = CreateGuideCategoryId | 'all' | null

function exampleMatchesCategory(example: CreateGuideExample, category: string): boolean {
  const wanted = canonicalDomainId(category)
  const got = canonicalDomainId(example.category)
  if (wanted === got) return true
  if (wanted === 'games') return got === 'games' || example.category === 'games'
  if (got === 'games' && wanted.startsWith('game:')) return true
  return false
}

function exampleMatchesTopic(example: CreateGuideExample, topicId: string): boolean {
  if (example.topic === topicId) return true
  const wanted = getTopicById(topicId, { allowHeavy: true, allowVoxel: true })
  const got = getTopicById(example.topic, { allowHeavy: true, allowVoxel: true })
  if (wanted && got && wanted.id === got.id) return true
  return false
}

export function examplesForLucky(
  category: LuckyPoolId,
  opts?: { allowHeavy?: boolean; topicId?: string | null },
): CreateGuideExample[] {
  const allowHeavy = opts?.allowHeavy === true
  const pool = CREATE_GUIDE_EXAMPLES.filter((e) => allowHeavy || !e.heavy)
  const topicId = opts?.topicId
  if (topicId && !isCustomStoreId(topicId)) {
    return pool.filter((e) => exampleMatchesTopic(e, topicId))
  }
  if (!category || category === 'all') return [...pool]
  return pool.filter((e) => exampleMatchesCategory(e, category))
}

export function pickLuckyExample(
  category: LuckyPoolId,
  opts?: {
    allowHeavy?: boolean
    topicId?: string | null
    excludeId?: string
    random?: () => number
  },
): CreateGuideExample | undefined {
  const pool = examplesForLucky(category, opts)
  const candidates =
    opts?.excludeId && pool.length > 1
      ? pool.filter((e) => e.id !== opts.excludeId)
      : pool
  if (!candidates.length) return undefined
  const rand = opts?.random ?? Math.random
  const n = rand()
  const idx = Math.min(
    candidates.length - 1,
    Math.max(0, Math.floor(n * candidates.length)),
  )
  return candidates[idx]
}

export function luckyIdeaText(
  example: CreateGuideExample,
  locale: 'zh-CN' | 'en',
): string {
  return locale === 'en'
    ? `${example.titleEn}: ${example.blurbEn}`
    : `${example.titleZh}：${example.blurbZh}`
}

/** Composer / idea-card goal in the UI language. No Chinese fallback. */
