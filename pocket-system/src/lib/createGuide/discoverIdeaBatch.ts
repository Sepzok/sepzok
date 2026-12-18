import { IDEA_LIMITS_EN, IDEA_LIMITS_ZH } from './ideaLimits.ts'
/** Discover waterfall: one short batch of ideas, not one LLM call per card. */

import {
  canonicalDomainId,
  isCreateDomainId,
  type CreateGuideCategoryId,
} from './taxonomyCore.ts'
import { promptLooksMinorTargeted } from './catalogGuards.ts'
import type { IdeaComplete } from './ideaCompleteContract.ts'
import { generatedFeedItem, type GeneratedFeedItem } from './homeRemix.ts'

/** Stable prefix — do not interpolate request-specific fields here. */
export const DISCOVER_IDEA_BATCH_SYSTEM = `你为随造轻应用一次想四条可立刻动手做的想法。
${IDEA_LIMITS_ZH}
只输出一个 JSON 对象，不要 markdown，不要解释。形状：{"ideas":[{"title":"…","goal":"…","category":"tools"}]}
ideas 必须正好 4 条。category 只能是 tools、life、office、finance、health、learn、entertainment、games、social、info、creative 之一，四条尽量不同类。
title：不超过 12 个汉字或 6 个英文词。
goal：一句自然话（跟用户消息的语言走），说明做什么、关键操作；40～90 字。
必须是单页轻应用：数据留在这台设备，不要自建后端。
不要默认做成限时挑战、倒计时或「做完一轮」；只有题材本身就是计时（番茄钟、组间休息）才加计时。
不要默认做成必须会说话或会整理的对话；只有这对用的人明显更省事时才写进 goal。
禁止联机对战、账号社交、完整游戏引擎、未成年人交友或社区、儿童账号。
不要复述这些要求。`

/** Stable English prefix — do not interpolate request-specific fields. */
export const DISCOVER_IDEA_BATCH_SYSTEM_EN = `Invent four Sepzok light-app ideas that can be built immediately.
${IDEA_LIMITS_EN}
Output one JSON object only, no markdown, no explanation. Shape: {"ideas":[{"title":"…","goal":"…","category":"tools"}]}
ideas must be exactly 4. category must be one of tools, life, office, finance, health, learn, entertainment, games, social, info, creative; prefer four different categories.
title: at most 6 English words. Write every title and goal in English; no Chinese.
goal: one natural English sentence describing what it does and the key action; 12–28 words.
Must be a single-page light app: data stays on this device, no custom backend.
Do not default to timed challenges, countdowns, or "one round"; add a timer only if the topic is timing (pomodoro, rest between sets).
Do not default to a talking or organizing chat; put that in the goal only when it clearly saves the user work.
No online PvP, account social, full game engines, underage dating/community, or child accounts.
Do not restate these rules.`

export function discoverIdeaBatchSystem(locale: 'zh-CN' | 'en'): string {
  return locale === 'en' ? DISCOVER_IDEA_BATCH_SYSTEM_EN : DISCOVER_IDEA_BATCH_SYSTEM
}

export const DISCOVER_IDEA_BATCH_COUNT = 4
export const DISCOVER_IDEA_MAX_TOKENS = 512

type DiscoverIdeaSession = {
  batches: number
  titles: string[]
}

const session: DiscoverIdeaSession = {
  batches: 0,
  titles: [],
}

export function resetDiscoverIdeaSession(): void {
  session.batches = 0
  session.titles = []
}

export function discoverIdeaBatchesUsed(): number {
  return session.batches
}

export function rememberDiscoverIdeaTitles(titles: readonly string[]): void {
  for (const title of titles) {
    const trimmed = title.trim()
    if (!trimmed) continue
    if (!session.titles.includes(trimmed)) session.titles.push(trimmed)
  }
}

export function discoverExcludeTitles(): string[] {
  return session.titles.slice(-8)
}

export function buildDiscoverBatchUserMessage(opts: {
  locale: 'zh-CN' | 'en'
  excludeTitles?: readonly string[]
}): string {
  const excluded = (opts.excludeTitles ?? discoverExcludeTitles())
    .map((title) => title.trim())
    .filter(Boolean)
    .slice(0, 8)
  const lines =
    opts.locale === 'en'
      ? ['Language: en', 'Return exactly 4 ideas.']
      : ['语言：zh-CN', '正好返回 4 条想法。']
  if (excluded.length) {
    lines.push(
      opts.locale === 'en'
        ? `Do not reuse these titles: ${excluded.join(' / ')}`
        : `不要再用这些标题：${excluded.join(' / ')}`,
    )
  }
  return lines.join('\n')
}

function stripFence(raw: string): string {
  const trimmed = raw.trim()
  const fenced = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i)
  return (fenced?.[1] ?? trimmed).trim()
}

function asCategory(raw: unknown): CreateGuideCategoryId {
  if (typeof raw !== 'string') return 'tools'
  const canonical = canonicalDomainId(raw)
  if (isCreateDomainId(canonical)) return canonical
  return 'tools'
}

export function parseDiscoverIdeaBatch(raw: string): GeneratedFeedItem[] {
  const text = stripFence(raw)
  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch {
    const start = text.indexOf('{')
    const end = text.lastIndexOf('}')
    if (start < 0 || end <= start) throw new Error('idea_parse')
    try {
      parsed = JSON.parse(text.slice(start, end + 1))
    } catch {
      throw new Error('idea_parse')
    }
  }
  if (!parsed || typeof parsed !== 'object') throw new Error('idea_parse')
  const ideas = (parsed as { ideas?: unknown }).ideas
  if (!Array.isArray(ideas)) throw new Error('idea_parse')
  const items: GeneratedFeedItem[] = []
  for (const row of ideas) {
    if (!row || typeof row !== 'object') continue
    const rec = row as { title?: unknown; goal?: unknown; category?: unknown }
    const title = typeof rec.title === 'string' ? rec.title.trim() : ''
    const goal = typeof rec.goal === 'string' ? rec.goal.trim() : ''
    if (!title || !goal) continue
    if (promptLooksMinorTargeted(`${title} ${goal}`)) continue
    items.push(
      generatedFeedItem({
        id: `idea-${Math.max(1, session.batches)}-${items.length}`,
        title,
        goal,
        category: asCategory(rec.category),
      }),
    )
    if (items.length >= DISCOVER_IDEA_BATCH_COUNT) break
  }
  if (!items.length) throw new Error('idea_parse')
  return items
}

export async function defaultCompleteDiscoverBatch(opts: {
  messages: { role: 'system' | 'user'; content: string }[]
  signal?: AbortSignal
}): Promise<string> {
  const { completeForCreateSession } = await import('../studio/createSessionCompletions.ts')
  const { loadSettings } = await import('../settings.ts')
  // GLOBAL: Discover home remix gallery — no Studio app id; must not use product cassette.
  const response = await completeForCreateSession({
    settings: loadSettings(),
    messages: opts.messages,
    signal: opts.signal,
    maxTokens: DISCOVER_IDEA_MAX_TOKENS,
    thinking: 'disabled',
    capability: 'text',
  })
  return String(response.message.content || '').trim()
}

export async function generateDiscoverIdeaBatch(opts: {
  locale: 'zh-CN' | 'en'
  excludeTitles?: readonly string[]
  signal?: AbortSignal
  complete?: IdeaComplete
}): Promise<GeneratedFeedItem[]> {
  const user = buildDiscoverBatchUserMessage({
    locale: opts.locale,
    excludeTitles: opts.excludeTitles,
  })
  const complete = opts.complete ?? defaultCompleteDiscoverBatch
  const raw = await complete({
    messages: [
      { role: 'system', content: discoverIdeaBatchSystem(opts.locale) },
      { role: 'user', content: user },
    ],
    signal: opts.signal,
  })
  session.batches += 1
  const items = parseDiscoverIdeaBatch(raw)
  rememberDiscoverIdeaTitles(items.map((row) => row.title))
  return items
}
