/**
 * Create taxonomy domain ids and legacy shelf mapping — no direction catalog.
 */

import { CREATE_GUIDE_L1_CATEGORIES } from './directionTaxonomy/guideL1Index.generated.ts'

const L1_CATEGORY_ID_SET = new Set<string>(
  CREATE_GUIDE_L1_CATEGORIES.map((row) => row.id),
)

export const CUSTOM_STORE_ID = 'custom' as const
/** Leftover drafts that selected the whole game tree. */
export const GAMES_POOL_ID = 'games' as const

export type CreateDomainId = string
export type CreateGuideCategoryId = CreateDomainId
export type StorePickId = CreateDomainId | typeof CUSTOM_STORE_ID

export interface CreateGuideCategory {
  id: CreateGuideCategoryId
  titleZh: string
  titleEn: string
  tree?: 'app' | 'game'
  /** When true, hide the whole category unless Studio allowHeavyProjects is on. */
  heavy?: boolean
}

export function directionCategoryId(tree: 'app' | 'game', labelZh: string): string {
  return `${tree}:${labelZh}`
}

export function directionTopicId(
  tree: 'app' | 'game',
  l1Zh: string,
  l2Zh: string,
): string {
  return `${tree}:${l1Zh}/${l2Zh}`
}

export type CreateTopicId = string

export const VOXEL_WORLD_TOPIC_ID = 'voxel-world' as const

export type TopicGuideOpts = {
  allowHeavy?: boolean
  allowVoxel?: boolean
}

export interface CreateGuideTopic {
  id: CreateTopicId
  category: CreateDomainId
  titleZh: string
  titleEn: string
  heavy?: boolean
  /** Hide unless the 方块世界 host module is on. */
  voxel?: boolean
}

export function topicIsListed(
  topic: CreateGuideTopic,
  opts?: TopicGuideOpts,
): boolean {
  if (topic.heavy && opts?.allowHeavy !== true) return false
  if (topic.voxel && opts?.allowVoxel !== true) return false
  return true
}

export function picksVoxelWorldTopic(opts: {
  topicIds?: readonly string[] | null
  topicId?: string | null
}): boolean {
  const ids = opts.topicIds?.length
    ? opts.topicIds
    : opts.topicId
      ? [opts.topicId]
      : []
  return ids.some((id) => id === VOXEL_WORLD_TOPIC_ID)
}

/** Leftover cloud / cached template domains → current shelf id. */
export const LEGACY_DOMAIN_ALIAS: Readonly<Record<string, string>> = {
  boardGames: 'games',
  lightGames: 'games',
  healthNews: 'health',
  journalLife: 'life',
  productivity: 'tools',
  parentLearn: 'learn',
  heavy3d: 'creative',
  heavy2d: 'creative',
}

/** Old create-picker domain chips → direction L1. */
export const LEGACY_L1: Readonly<
  Record<string, { tree: 'app' | 'game'; zh: string; en: string }>
> = {
  tools: { tree: 'app', zh: '工具', en: 'Tools' },
  life: { tree: 'app', zh: '生活', en: 'Life' },
  office: { tree: 'app', zh: '办公', en: 'Office' },
  finance: { tree: 'app', zh: '财经', en: 'Finance' },
  health: { tree: 'app', zh: '健康', en: 'Health' },
  learn: { tree: 'app', zh: '学习', en: 'Learn' },
  entertainment: { tree: 'app', zh: '娱乐', en: 'Entertainment' },
  social: { tree: 'app', zh: '社交', en: 'Social' },
  info: { tree: 'app', zh: '资讯', en: 'Reading' },
  creative: { tree: 'app', zh: '创意', en: 'Creative' },
}

/** Old second-level chip ids → L2 title under the legacy domain. */
export const LEGACY_TOPICS: readonly { id: string; category: string; titleZh: string }[] = [
  { id: 'efficiency', category: 'tools', titleZh: '效率' },
  { id: 'focus', category: 'tools', titleZh: '计时' },
  { id: 'convert', category: 'tools', titleZh: '换算' },
  { id: 'checklist', category: 'tools', titleZh: '清单' },
  { id: 'system', category: 'tools', titleZh: '系统' },
  { id: 'daily', category: 'life', titleZh: '日常' },
  { id: 'habit', category: 'life', titleZh: '习惯' },
  { id: 'journal', category: 'life', titleZh: '日记' },
  { id: 'chores', category: 'life', titleZh: '家务' },
  { id: 'memo', category: 'life', titleZh: '备忘' },
  { id: 'travel', category: 'life', titleZh: '出行' },
  { id: 'docs', category: 'office', titleZh: '文档' },
  { id: 'calendar', category: 'office', titleZh: '日程' },
  { id: 'meeting', category: 'office', titleZh: '会议' },
  { id: 'collab', category: 'office', titleZh: '协作' },
  { id: 'notes', category: 'office', titleZh: '笔记' },
  { id: 'ledger', category: 'finance', titleZh: '收支' },
  { id: 'budget', category: 'finance', titleZh: '预算' },
  { id: 'invest', category: 'finance', titleZh: '投资' },
  { id: 'fx', category: 'finance', titleZh: '汇率' },
  { id: 'bills', category: 'finance', titleZh: '账单' },
  { id: 'workout', category: 'health', titleZh: '运动' },
  { id: 'diet', category: 'health', titleZh: '饮食' },
  { id: 'sleep', category: 'health', titleZh: '作息' },
  { id: 'meditate', category: 'health', titleZh: '冥想' },
  { id: 'cycle', category: 'health', titleZh: '经期' },
  { id: 'words', category: 'learn', titleZh: '单词' },
  { id: 'quiz', category: 'learn', titleZh: '测验' },
  { id: 'course', category: 'learn', titleZh: '课程' },
  { id: 'parent', category: 'learn', titleZh: '亲子' },
  { id: 'exam', category: 'learn', titleZh: '备考' },
  { id: 'music', category: 'entertainment', titleZh: '音乐' },
  { id: 'video', category: 'entertainment', titleZh: '视频' },
  { id: 'comics', category: 'entertainment', titleZh: '漫画' },
  { id: 'fun', category: 'entertainment', titleZh: '趣味' },
  { id: 'radio', category: 'entertainment', titleZh: '广播' },
  { id: 'casual', category: 'games', titleZh: '休闲' },
  { id: 'puzzle', category: 'games', titleZh: '益智' },
  { id: 'board-games', category: 'games', titleZh: '棋牌' },
  { id: 'action', category: 'games', titleZh: '动作' },
  { id: 'sim', category: 'games', titleZh: '模拟' },
  { id: 'chat', category: 'social', titleZh: '聊天' },
  { id: 'circle', category: 'social', titleZh: '圈子' },
  { id: 'comms', category: 'social', titleZh: '通讯' },
  { id: 'news', category: 'info', titleZh: '新闻' },
  { id: 'reading', category: 'info', titleZh: '阅读' },
  { id: 'collect', category: 'info', titleZh: '收藏' },
  { id: 'draw', category: 'creative', titleZh: '绘画' },
  { id: 'photo', category: 'creative', titleZh: '拍照' },
  { id: 'write', category: 'creative', titleZh: '写作' },
  { id: 'design', category: 'creative', titleZh: '设计' },
  { id: 'scene-3d', category: 'creative', titleZh: '立体' },
]

export const DOMAIN_CHIP_ORDER: readonly string[] = [
  'platform',
  'tools',
  'life',
  'health',
  'learn',
  'games',
  'info',
  'creative',
]

export function isCustomStoreId(
  id: string | null | undefined,
): id is typeof CUSTOM_STORE_ID {
  return id === CUSTOM_STORE_ID
}

export function canonicalDomainId(domain: string): string {
  const aliased = LEGACY_DOMAIN_ALIAS[domain] ?? domain
  if (aliased === GAMES_POOL_ID) return GAMES_POOL_ID
  const l1 = LEGACY_L1[aliased]
  if (l1) return directionCategoryId(l1.tree, l1.zh)
  return aliased
}

export function leftoverShelfLabel(
  domain: string,
): { zh: string; en: string } | undefined {
  const aliased = LEGACY_DOMAIN_ALIAS[domain] ?? domain
  if (aliased === GAMES_POOL_ID) return { zh: '游戏', en: 'Games' }
  const l1 = LEGACY_L1[aliased]
  return l1 ? { zh: l1.zh, en: l1.en } : undefined
}

/** Official shelf chips stay on leftover domain ids, not picker L1 ids. */
export function shelfDomainId(domain: string): string {
  const aliased = LEGACY_DOMAIN_ALIAS[domain] ?? domain
  if (aliased === GAMES_POOL_ID || aliased in LEGACY_L1) return aliased
  if (aliased.startsWith('game:')) return GAMES_POOL_ID
  for (const [id, l1] of Object.entries(LEGACY_L1)) {
    if (directionCategoryId(l1.tree, l1.zh) === aliased) return id
  }
  return aliased
}

export function isGameCreateDomain(domain: string | null | undefined): boolean {
  if (!domain) return false
  const canonical = canonicalDomainId(domain)
  return canonical === GAMES_POOL_ID || canonical.startsWith('game:')
}

export function defaultFormForDomain(
  domain: string | null,
): 'app' | 'page' | 'game' {
  if (!domain) return 'app'
  if (isGameCreateDomain(domain)) return 'game'
  return 'app'
}

/** Browse / discover paths — L1 index only, no direction-node catalog chunk. */
export function isCreateDomainId(id: string): id is CreateDomainId {
  if (id === GAMES_POOL_ID) return true
  if (id in LEGACY_L1 || id in LEGACY_DOMAIN_ALIAS) return true
  return L1_CATEGORY_ID_SET.has(id)
}