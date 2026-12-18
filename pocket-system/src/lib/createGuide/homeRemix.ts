/** Featured empty-home cards + discover catalog feed: layout shot when we have one, else idea text, then 做同款. */

import type { CreateGuideCategoryId } from './taxonomyCore.ts'
import {
  CREATE_GUIDE_EXAMPLES,
  examplePrompt,
  getExampleById,
  wrapCustomGoal,
  type CreateGuideExample,
} from './catalogExamples.ts'

export type HomeRemixPreviewKind =
  | 'rest'
  | 'whack'
  | 'ledger'
  | 'list'
  | 'water'
  | 'tiles'
  | 'countdown'
  | 'dots'
  | 'timer'
  | 'journal'
  | 'fitness'

export type RemixPreviewShape = 'tall' | 'square'

export interface HomeRemixCard {
  exampleId: string
  /** Dedicated layout shot. Omit when there is no layout — never use a category placeholder. */
  preview?: HomeRemixPreviewKind
  /** Short line under a layout shot — not the Agent brief. */
  promptZh: string
  promptEn: string
}

export interface HomeRemixItem extends HomeRemixCard {
  example: CreateGuideExample
}

export type CatalogFeedItem = HomeRemixItem & {
  source: 'catalog'
  feedKey: string
}

export type GeneratedFeedItem = {
  source: 'generated'
  feedKey: string
  id: string
  title: string
  goal: string
  category: CreateGuideCategoryId
}

export type RemixFeedItem = CatalogFeedItem | GeneratedFeedItem | PromoFeedItem

export const HOME_REMIX_CARDS: readonly HomeRemixCard[] = [
  {
    exampleId: 'sepzok-ledger',
    preview: 'ledger',
    promptZh: '记收入支出，能翻月看流水，分类能自己改。',
    promptEn: 'Log income and spend, flip months, edit categories.',
  },
  {
    exampleId: 'water-sip',
    preview: 'water',
    promptZh: '按杯记喝水，看近七日。',
    promptEn: 'Tap cups to log water, see the last seven days.',
  },
  {
    exampleId: 'tile-2048',
    preview: 'tiles',
    promptZh: '滑动合成数字，记下最高分。',
    promptEn: 'Swipe to merge tiles, keep a local high score.',
  },
  {
    exampleId: 'countdown-board',
    preview: 'countdown',
    promptZh: '记下重要日子，看还剩几天。',
    promptEn: 'Pin important dates and count the days.',
  },
  {
    exampleId: 'habit-dots',
    preview: 'dots',
    promptZh: '本月日历点阵打卡。',
    promptEn: 'Tap a month-dot grid to check habits.',
  },
  {
    exampleId: 'focus-timer',
    preview: 'timer',
    promptZh: '专注和休息两轮，记下今日颗数。',
    promptEn: 'Focus and break rounds, count today’s tomatoes.',
  },
  {
    exampleId: 'journal-sticker',
    preview: 'journal',
    promptZh: '按日写短文，贴心情贴纸。',
    promptEn: 'Daily notes with mood stickers.',
  },
  {
    exampleId: 'fitness-log',
    preview: 'fitness',
    promptZh: '记组数次数，看本周热力。',
    promptEn: 'Log sets and reps, see a week heat strip.',
  },
]

export interface PromoRemixCard {
  replayId: string
  nameZh: string
  nameEn: string
  summaryZh: string
  summaryEn: string
  promptZh: string
  promptEn: string
  preview: HomeRemixPreviewKind
}

/** Promo-film apps. 做同款 plays the recorded run for these ids. */
export const PROMO_REMIX_CARDS: readonly PromoRemixCard[] = [
  {
    replayId: 'promo-s1-rest',
    nameZh: '组间计时',
    nameEn: 'Rest timer',
    summaryZh: '休息 90 秒，最后 10 秒语音倒数。',
    summaryEn: '90-second rest with audio cues.',
    promptZh: '组间休息一分半，到点震一下，最后十秒报数',
    promptEn:
      'Rest ninety seconds between sets, vibrate at the end, and count the last ten seconds.',
    preview: 'rest',
  },
  {
    replayId: 'promo-s2-whack',
    nameZh: '单词打地鼠',
    nameEn: 'Word mole',
    summaryZh: '看单词打地鼠，结束后复习错词。',
    summaryEn: 'Match words and review misses.',
    promptZh:
      '把词表做成打地鼠，地鼠举中文，点对的英文，三分钟停，结束列出打中与错词。不联网。',
    promptEn:
      'Turn a word list into whack-a-mole: the mole shows Chinese, tap the matching English, stop at three minutes, then list hits and misses. Stay offline.',
    preview: 'whack',
  },
  {
    replayId: 'promo-s3-ledger',
    nameZh: '记花销',
    nameEn: 'Spending log',
    summaryZh: '按月查看分类支出。',
    summaryEn: 'Track expenses by category.',
    promptZh: '做一个记花销：能分类记账。',
    promptEn: 'A spending log with categories.',
    preview: 'ledger',
  },
  {
    replayId: 'promo-s4-list',
    nameZh: '购物清单',
    nameEn: 'Shopping list',
    summaryZh: '按清单购物，买完打勾。',
    summaryEn: 'List groceries and tick off purchases.',
    promptZh:
      '做一个购物清单，自己就能用。勾掉带价格的一行后，推到记花销里记一笔；清单顶上显示记花销里本周已记的合计，回到清单时刷新。没装记花销时清单照常用，合计不显示，也不报错。先放一行「牛奶 12」。',
    promptEn:
      "A shopping list that works on its own. Checking off a priced row adds that row to the spending log. The top of the list shows this week's total from the spending log and refreshes when you return. Without the spending log the list works as usual, the total is hidden, and there is no error. Start with Milk 12.",
    preview: 'list',
  },
]

export type PromoFeedItem = PromoRemixCard & {
  source: 'promo'
  feedKey: string
}

export function isPromoRemixItem(
  item: HomeRemixCard | HomeRemixItem | PromoRemixCard | RemixFeedItem,
): item is PromoRemixCard | PromoFeedItem {
  return 'replayId' in item
}

const DISCOVER_SKIP_ID = /^(webgl-|actor2d-)/

const FEATURED_BY_ID = new Map(
  HOME_REMIX_CARDS.map((card) => [card.exampleId, card]),
)

export function hasRemixLayoutPreview(
  item: HomeRemixCard | PromoRemixCard | RemixFeedItem,
): item is (HomeRemixCard | CatalogFeedItem | PromoRemixCard | PromoFeedItem) & {
  preview: HomeRemixPreviewKind
} {
  if ('source' in item && item.source === 'generated') return false
  return Boolean(item.preview)
}

export function remixPreviewShape(kind: HomeRemixPreviewKind): RemixPreviewShape {
  return kind === 'tiles' ? 'square' : 'tall'
}

export function isDiscoverRemixExampleId(id: string): boolean {
  if (DISCOVER_SKIP_ID.test(id)) return false
  const example = getExampleById(id)
  return Boolean(example && !example.heavy)
}

export function listHomeRemixItems(): PromoRemixCard[] {
  return [...PROMO_REMIX_CARDS]
}

export function listDiscoverRemixItems(): HomeRemixItem[] {
  const items: HomeRemixItem[] = []
  for (const example of CREATE_GUIDE_EXAMPLES) {
    if (example.heavy || !isDiscoverRemixExampleId(example.id)) continue
    const featured = FEATURED_BY_ID.get(example.id)
    if (featured) {
      items.push({ ...featured, example })
      continue
    }
    items.push({
      exampleId: example.id,
      promptZh: example.blurbZh,
      promptEn: example.blurbEn,
      example,
    })
  }
  return items
}

export function toCatalogFeedItem(
  item: HomeRemixItem,
  feedKey: string,
): CatalogFeedItem {
  return { ...item, source: 'catalog', feedKey }
}

export function listDiscoverFeedItems(): PromoFeedItem[] {
  return PROMO_REMIX_CARDS.map((card) => ({
    ...card,
    source: 'promo' as const,
    feedKey: `promo:${card.replayId}`,
  }))
}

/** Idea-card goal: catalog composer prompt, or generated goal. Same text 做同款 seeds. */
export function homeRemixIdeaGoal(
  item: HomeRemixItem | PromoRemixCard | RemixFeedItem,
  locale: 'zh-CN' | 'en',
): string {
  if ('source' in item && item.source === 'generated') return item.goal.trim()
  if (isPromoRemixItem(item)) {
    return locale === 'en' ? item.promptEn : item.promptZh
  }
  return examplePrompt(item.example, locale)
}

export function homeRemixUserPrompt(
  card: HomeRemixItem | PromoRemixCard | RemixFeedItem,
  locale: 'zh-CN' | 'en',
): string {
  if (isPromoRemixItem(card)) {
    return locale === 'en' ? card.summaryEn : card.summaryZh
  }
  if (hasRemixLayoutPreview(card)) {
    return locale === 'en' ? card.promptEn : card.promptZh
  }
  return homeRemixIdeaGoal(card, locale)
}

export function homeRemixCardTitle(
  item: HomeRemixItem | PromoRemixCard | RemixFeedItem,
  locale: 'zh-CN' | 'en',
): string {
  if ('source' in item && item.source === 'generated') return item.title
  if (isPromoRemixItem(item)) {
    return locale === 'en' ? item.nameEn : item.nameZh
  }
  const example = item.example
  return locale === 'en' ? example.titleEn : example.titleZh
}

/** Studio seed: the idea goal on the card (wrapCustomGoal for generated). */
export function homeRemixSeedPrompt(
  item: HomeRemixItem | PromoRemixCard | RemixFeedItem,
  locale: 'zh-CN' | 'en',
): string {
  const goal = homeRemixIdeaGoal(item, locale)
  if ('source' in item && item.source === 'generated') {
    return wrapCustomGoal(goal, { locale })
  }
  return goal
}

export function homeRemixExampleIds(): string[] {
  return HOME_REMIX_CARDS.map((card) => card.exampleId)
}

export function isHomeRemixExampleId(id: string): boolean {
  return HOME_REMIX_CARDS.some((card) => card.exampleId === id)
}

export function generatedFeedItem(opts: {
  id: string
  title: string
  goal: string
  category: CreateGuideCategoryId
  feedKey?: string
}): GeneratedFeedItem {
  return {
    source: 'generated',
    feedKey: opts.feedKey ?? `generated:${opts.id}`,
    id: opts.id,
    title: opts.title,
    goal: opts.goal,
    category: opts.category,
  }
}
