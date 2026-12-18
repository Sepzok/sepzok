import { IDEA_LIMITS_EN, IDEA_LIMITS_ZH } from './ideaLimits.ts'
/** Host oneshot: category + topic → one light-app idea for the composer. */

import { isSlimWebpagePackId } from '../agent/harnessPacks/types.ts'
import { loadEffortPreference } from '../agent/effortTier.ts'
import { completeForCreateSession } from '../studio/createSessionCompletions.ts'
import { isMinicpmOnDeviceModel } from '../llm/ondevice/catalog.ts'
import { studioWriteTier } from '../llm/slotPrefs.ts'
import { withResolvedModel } from '../llm/resolveEffortModel.ts'
import { loadSettings } from '../settings.ts'
import { settingsForLocalAppCreate } from '../studio/createOffline.ts'
import type { ApiSettings, EffortModelTier } from '../../types.ts'
import { promptLooksMinorTargeted } from './catalogGuards.ts'
import {
  IDEA_ANY_TOPIC_ID,
  PROVIDE_ACTIONS_ID,
  ideaCapabilityIdsFromDraft,
  ideaCapabilityLabel,
  ideaCameraHostHint,
  ideaDetectHostHint,
  ideaDecisionHostHint,
  ideaHostCapabilityIds,
  ideaMicRecordHostHint,
  ideaProvideActionsHostHint,
  ideaShakeHostHint,
  ideaSpeechOnlineHostHint,
  ideaTranslateOnlineHostHint,
  matchedIdeaCapabilityCombo,
} from './ideaCapabilities.ts'
import type { IdeaCategoryId, IdeaCustomTopic } from './createIdeaLucky.ts'
import {
  pickRandomTopic,
  VOXEL_WORLD_TOPIC_ID,
  categoryById,
  type CreateGuideTopic,
} from './topics.ts'

export const IDEA_ANY_TOPIC: CreateGuideTopic = {
  id: IDEA_ANY_TOPIC_ID,
  category: 'tools',
  titleZh: '不限',
  titleEn: 'Any',
}

/** Stable prefix — do not interpolate request-specific fields here. */
export const CREATE_IDEA_SYSTEM = `你为随造轻应用想一条可立刻动手做的想法。
${IDEA_LIMITS_ZH}
只输出一个 JSON 对象，不要 markdown，不要解释。形状：{"title":"…","goal":"…"}
title：不超过 12 个汉字或 6 个英文词。
goal：一句自然话（跟用户消息的语言走），说明做什么、关键操作；40～90 字。
必须是单页轻应用：数据留在这台设备，不要自建后端。
不要默认做成限时挑战、倒计时或「做完一轮」；只有题材本身就是计时（番茄钟、组间休息）才加计时。
不要默认做成必须会说话或会整理的对话；只有这对用的人明显更省事时才写进 goal。
禁止联机对战、账号社交、完整游戏引擎、未成年人交友或社区、儿童账号。
不要复述这些要求。`

/** Stable English prefix — do not interpolate request-specific fields. */
export const CREATE_IDEA_SYSTEM_EN = `Invent one Sepzok light-app idea that can be built immediately.
${IDEA_LIMITS_EN}
Output one JSON object only, no markdown, no explanation. Shape: {"title":"…","goal":"…"}
title: at most 6 English words. Write title and goal in English; no Chinese unless the user note is Chinese.
goal: one natural English sentence describing what it does and the key action; 12–28 words.
Must be a single-page light app: data stays on this device, no custom backend.
Do not default to timed challenges, countdowns, or "one round"; add a timer only if the topic is timing (pomodoro, rest between sets).
Do not default to a talking or organizing chat; put that in the goal only when it clearly saves the user work.
No online PvP, account social, full game engines, underage dating/community, or child accounts.
Do not restate these rules.`

/** Stable prefix — MiniCPM standalone HTML oneshot. Do not mix into CREATE_IDEA_SYSTEM. */
export const MINICPM_CREATE_IDEA_SYSTEM = `你为随造独立网页想一条可立刻动手做的想法。
只输出一个 JSON 对象，不要 markdown，不要解释。形状：{"title":"…","goal":"…"}
title：不超过 12 个汉字或 6 个英文词。
goal：一句自然话（跟用户消息的语言走），说明做什么；40～90 字。
必须是能单独打开的完整 HTML 页（介绍、菜单、活动页）。数据留在这台设备。
不要登录、联网后台、3D、游戏、摄像头或语音能力。
不要复述这些要求。`

/** Stable English MiniCPM prefix — do not mix into CREATE_IDEA_SYSTEM_EN. */
export const MINICPM_CREATE_IDEA_SYSTEM_EN = `Invent one Sepzok standalone webpage idea that can be built immediately.
Output one JSON object only, no markdown, no explanation. Shape: {"title":"…","goal":"…"}
title: at most 6 English words. Write title and goal in English; no Chinese unless the user note is Chinese.
goal: one natural English sentence describing what it does; 12–28 words.
Must be a complete HTML page that opens on its own (intro, menu, event page). Data stays on this device.
No login, networked backend, 3D, games, camera, or speech capabilities.
Do not restate these rules.`

export function createIdeaSystemForModel(
  modelId: string,
  locale: 'zh-CN' | 'en' = 'zh-CN',
): string {
  const english = locale === 'en'
  if (isMinicpmOnDeviceModel(modelId)) {
    return english ? MINICPM_CREATE_IDEA_SYSTEM_EN : MINICPM_CREATE_IDEA_SYSTEM
  }
  return english ? CREATE_IDEA_SYSTEM_EN : CREATE_IDEA_SYSTEM
}

export function createIdeaSystemForPack(
  packId: string,
  locale: 'zh-CN' | 'en' = 'zh-CN',
): string {
  const english = locale === 'en'
  if (isSlimWebpagePackId(packId)) {
    return english ? MINICPM_CREATE_IDEA_SYSTEM_EN : MINICPM_CREATE_IDEA_SYSTEM
  }
  return english ? CREATE_IDEA_SYSTEM_EN : CREATE_IDEA_SYSTEM
}

/** Honor MiniCPM on the Studio write tier; official / BYOK oneshots stay on that writer. */
export function settingsForCreateIdeaOneshot(opts?: {
  settings?: ApiSettings
  writeTier?: EffortModelTier
  online?: boolean
  installedModelIds?: readonly string[]
  canUseOnDevice?: boolean
}): ApiSettings {
  const settings = opts?.settings ?? loadSettings()
  const writeTier = opts?.writeTier ?? studioWriteTier(loadEffortPreference())
  const write = withResolvedModel(settings, writeTier)
  if (isMinicpmOnDeviceModel(write.model)) return write
  const local = settingsForLocalAppCreate({
    settings,
    writeTier,
    online: opts?.online,
    installedModelIds: opts?.installedModelIds,
    canUseOnDevice: opts?.canUseOnDevice,
  })
  if (local && isMinicpmOnDeviceModel(local.model)) return local
  return { ...settings, effortTier: 'turbo' }
}

import type { IdeaComplete } from './ideaCompleteContract.ts'
export type { IdeaComplete } from './ideaCompleteContract.ts'

export const IDEA_EXCLUDE_CAP = 8
export const IDEA_GOAL_STEM_LEN = 24
export const IDEA_PARSE_RETRY_TEMPERATURE = 0.7
export const IDEA_TEMPERATURES = [0.85, 1.0, 1.15, 1.25] as const

export type IdeaFreshnessLevel = 0 | 1 | 2 | 3

export function ideaFreshnessLevel(priorCount: number): IdeaFreshnessLevel {
  if (priorCount <= 0) return 0
  if (priorCount === 1) return 1
  if (priorCount === 2) return 2
  return 3
}

export function ideaTemperature(level: IdeaFreshnessLevel): number {
  return IDEA_TEMPERATURES[level]
}

/** Same count as generateCreateIdea temperature — not raw card length. */
export function ideaPriorCount(
  excludeTitles?: readonly string[],
  excludeGoals?: readonly string[],
): number {
  const titles = (excludeTitles ?? [])
    .map((row) => row.trim())
    .filter(Boolean).length
  const goals = (excludeGoals ?? [])
    .map((row) => ideaGoalStem(row))
    .filter(Boolean).length
  return Math.max(titles, goals)
}

/** Temperature / freshness line. Missing override still follows the exclude lists. */
export function ideaFreshnessPriorCount(
  excludeTitles?: readonly string[],
  excludeGoals?: readonly string[],
  freshnessPriorCount?: number,
): number {
  if (
    typeof freshnessPriorCount === 'number' &&
    Number.isFinite(freshnessPriorCount)
  ) {
    return Math.max(0, Math.floor(freshnessPriorCount))
  }
  return ideaPriorCount(excludeTitles, excludeGoals)
}

export const LUCKY_AGAIN_I18N_KEYS = [
  'studio.createIm.luckyAgain',
  'studio.createIm.luckyAgain.angle',
  'studio.createIm.luckyAgain.bold',
] as const

export type LuckyAgainI18nKey = (typeof LUCKY_AGAIN_I18N_KEYS)[number]

export function luckyAgainI18nKey(priorCount: number): LuckyAgainI18nKey {
  const level = ideaFreshnessLevel(priorCount)
  if (level <= 1) return 'studio.createIm.luckyAgain'
  if (level === 2) return 'studio.createIm.luckyAgain.angle'
  return 'studio.createIm.luckyAgain.bold'
}

/** First clause, then cap — used to block the same mechanic, not just the title. */
export function ideaGoalStem(goal: string): string {
  const trimmed = goal.trim()
  if (!trimmed) return ''
  const clause = trimmed.split(/[，。；;,]/)[0]?.trim() ?? trimmed
  return clause.slice(0, IDEA_GOAL_STEM_LEN)
}

export function ideaFreshnessLine(
  locale: 'zh-CN' | 'en',
  level: IdeaFreshnessLevel,
): string {
  if (locale === 'en') {
    return (
      [
        'Give one concrete hook. Avoid the most common template for this topic (generic list, quiz, or timer unless the topic is that).',
        'Retry 2. Change the hook or mechanic, not just the title.',
        'Retry 3. Shift the audience, setting, or the one surprising interaction.',
        'Retry 4+. Push a less obvious angle. Still a single-page local app.',
      ] as const
    )[level]
  }
  return (
    [
      '给一个具体切入点。避开这类题材最常见的模板（除非题材本身就是清单、测验或计时）。',
      '第 2 次。换切入点或玩法，不要只改标题。',
      '第 3 次。换使用对象、场景，或一个出人意料的操作。',
      '第 4 次起。再偏一点，仍是单页本地轻应用。',
    ] as const
  )[level]
}

export type CreateIdea = {
  title: string
  goal: string
  topic: CreateGuideTopic
}

export type { IdeaCategoryId, IdeaCustomTopic } from './createIdeaLucky.ts'
export { luckyCustomTopic } from './createIdeaLucky.ts'

export function buildCustomIdeaTopic(custom: IdeaCustomTopic): CreateGuideTopic {
  const topicTitle = custom.topicTitle.trim() || custom.categoryTitle.trim()
  const categoryTitle = custom.categoryTitle.trim() || topicTitle
  return {
    id: 'custom',
    category: custom.categoryId ?? 'tools',
    titleZh: topicTitle || categoryTitle,
    titleEn: topicTitle || categoryTitle,
  }
}

export function buildIdeaUserMessage(opts: {
  topic: CreateGuideTopic
  locale: 'zh-CN' | 'en'
  excludeTitles?: readonly string[]
  excludeGoals?: readonly string[]
  freshnessPriorCount?: number
  categoryTitle?: string
  prefHints?: string
  historyNotes?: readonly string[]
  opinion?: string
  sparkKeywords?: readonly string[]
  capabilityIds?: readonly string[]
  actionHints?: string
}): string {
  const category = categoryById(opts.topic.category)
  const categoryTitle =
    opts.categoryTitle?.trim() ||
    (opts.locale === 'en'
      ? category?.titleEn ?? opts.topic.category
      : category?.titleZh ?? opts.topic.category)
  const topicTitle = opts.locale === 'en' ? opts.topic.titleEn : opts.topic.titleZh
  const excluded = (opts.excludeTitles ?? [])
    .map((title) => title.trim())
    .filter(Boolean)
    .slice(-IDEA_EXCLUDE_CAP)
  const goalStems = (opts.excludeGoals ?? [])
    .map((goal) => ideaGoalStem(goal))
    .filter(Boolean)
    .slice(-IDEA_EXCLUDE_CAP)
  const priorCount = ideaFreshnessPriorCount(
    opts.excludeTitles,
    opts.excludeGoals,
    opts.freshnessPriorCount,
  )
  const level = ideaFreshnessLevel(priorCount)
  const anyTopic = opts.topic.id === IDEA_ANY_TOPIC_ID
  const lines = anyTopic
    ? [
        opts.locale === 'en' ? 'Any category.' : '不限大类。',
        opts.locale === 'en' ? `Language: en` : `语言：zh-CN`,
        ideaFreshnessLine(opts.locale, level),
      ]
    : [
        opts.locale === 'en'
          ? `Category: ${categoryTitle} (${opts.topic.category})`
          : `大类：${categoryTitle}（${opts.topic.category}）`,
        opts.locale === 'en'
          ? `Topic: ${topicTitle} (${opts.topic.id})`
          : `小类：${topicTitle}（${opts.topic.id}）`,
        opts.locale === 'en' ? `Language: en` : `语言：zh-CN`,
        ideaFreshnessLine(opts.locale, level),
      ]
  if (opts.topic.id === VOXEL_WORLD_TOPIC_ID) {
    lines.push(
      opts.locale === 'en'
        ? 'Make a voxel world: opening walks into this world; build terrain and play from the request; do not make a webpage list.'
        : '做成方块世界：打开即走进这个世界，按题目搭地形和玩法，不要做成普通网页列表。',
    )
  }
  const capabilityIds = ideaCapabilityIdsFromDraft({
    capabilityIds: opts.capabilityIds,
  })
  const hostCaps = ideaHostCapabilityIds(capabilityIds)
  if (hostCaps.length) {
    const labels = hostCaps.map((id) => ideaCapabilityLabel(id, opts.locale))
    lines.push(
      opts.locale === 'en'
        ? `Capabilities: ${labels.join(', ')}`
        : `能力：${labels.join('、')}`,
    )
    const combo = matchedIdeaCapabilityCombo(capabilityIds)
    if (combo) {
      lines.push(
        opts.locale === 'en'
          ? `Together: ${combo.titleEn}`
          : `配套：${combo.titleZh}`,
      )
    }
    lines.push(
      opts.locale === 'en'
        ? 'Make the selected capabilities the key interaction, not decoration.'
        : '想法必须把选中的能力当成关键操作，不要只当摆设。',
    )
    if (capabilityIds.includes('shake')) {
      lines.push(ideaShakeHostHint(opts.locale))
    }
    if (capabilityIds.includes('camera')) {
      lines.push(ideaCameraHostHint(opts.locale))
    }
    if (capabilityIds.includes('detect')) {
      lines.push(ideaDetectHostHint(opts.locale))
    }
    if (capabilityIds.includes('decision')) {
      lines.push(ideaDecisionHostHint(opts.locale))
    }
    if (capabilityIds.includes('mic_record')) {
      lines.push(ideaMicRecordHostHint(opts.locale))
    }
    if (
      capabilityIds.includes('speech_recognize_online') ||
      capabilityIds.includes('speech_synthesis_online')
    ) {
      lines.push(ideaSpeechOnlineHostHint(opts.locale))
    }
    if (capabilityIds.includes('translate_online')) {
      lines.push(ideaTranslateOnlineHostHint(opts.locale))
    }
  }
  if (capabilityIds.includes(PROVIDE_ACTIONS_ID)) {
    lines.push(
      opts.locale === 'en'
        ? `Connect: ${ideaCapabilityLabel(PROVIDE_ACTIONS_ID, 'en')}`
        : `联动：${ideaCapabilityLabel(PROVIDE_ACTIONS_ID, 'zh-CN')}`,
    )
    lines.push(ideaProvideActionsHostHint(opts.locale))
  }
  const prefHints = opts.prefHints?.trim()
  if (prefHints) {
    lines.push(
      opts.locale === 'en'
        ? `Making preferences: ${prefHints}`
        : `制作偏好：${prefHints}`,
    )
  }
  const actionHints = opts.actionHints?.trim()
  if (actionHints) lines.push(actionHints)
  const history = (opts.historyNotes ?? [])
    .map((row) => row.trim())
    .filter(Boolean)
  if (history.length) {
    lines.push(
      opts.locale === 'en'
        ? `Already said: ${history.join(' · ')}`
        : `用户已说：${history.join(' · ')}`,
    )
  }
  const sparks = (opts.sparkKeywords ?? [])
    .map((row) => row.trim())
    .filter(Boolean)
    .slice(0, 6)
  if (sparks.length) {
    lines.push(
      opts.locale === 'en'
        ? `Keywords: ${sparks.join(', ')}`
        : `关键词：${sparks.join('、')}`,
    )
    lines.push(
      opts.locale === 'en'
        ? 'The idea must land on these words.'
        : '想法必须落在这些词上。',
    )
  }
  const opinion = opts.opinion?.trim()
  if (opinion) {
    lines.push(
      opts.locale === 'en' ? `User note: ${opinion}` : `用户意见：${opinion}`,
    )
  }
  if (excluded.length) {
    lines.push(
      opts.locale === 'en'
        ? `Do not reuse these titles: ${excluded.join(' / ')}`
        : `不要再用这些标题：${excluded.join(' / ')}`,
    )
  }
  if (goalStems.length) {
    lines.push(
      opts.locale === 'en'
        ? `Do not reuse these hooks: ${goalStems.join(' / ')}`
        : `不要再用这些做法：${goalStems.join(' / ')}`,
    )
  }
  return lines.join('\n')
}

function stripFence(raw: string): string {
  const trimmed = raw.trim()
  const fenced = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i)
  return (fenced?.[1] ?? trimmed).trim()
}

export function parseSuggestIdeaCard(
  raw: string,
): { title: string; goal: string } | null {
  try {
    return parseIdeaJson(raw)
  } catch {
    return null
  }
}

const IDEA_PARSE_SNIPPET_MAX = 240

export class IdeaParseError extends Error {
  readonly detail: string
  constructor(raw: string) {
    super('idea_parse')
    this.name = 'IdeaParseError'
    const text = String(raw || '').trim()
    this.detail = text ? text.slice(0, IDEA_PARSE_SNIPPET_MAX) : 'chars=0'
  }
}

function throwIdeaParse(raw: string): never {
  throw new IdeaParseError(raw)
}

export function parseIdeaJson(raw: string): { title: string; goal: string } {
  const text = stripFence(raw)
  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch {
    const start = text.indexOf('{')
    const end = text.lastIndexOf('}')
    if (start < 0 || end <= start) {
      throwIdeaParse(text)
    }
    try {
      parsed = JSON.parse(text.slice(start, end + 1))
    } catch {
      throwIdeaParse(text)
    }
  }
  if (!parsed || typeof parsed !== 'object') throwIdeaParse(text)
  const row = parsed as { title?: unknown; goal?: unknown }
  const title = typeof row.title === 'string' ? row.title.trim() : ''
  const goal = typeof row.goal === 'string' ? row.goal.trim() : ''
  if (!title || !goal) throwIdeaParse(text)
  if (promptLooksMinorTargeted(`${title} ${goal}`)) throw new Error('idea_forbidden')
  return { title, goal }
}

export async function defaultCompleteIdea(opts: {
  messages: { role: 'system' | 'user'; content: string }[]
  signal?: AbortSignal
  temperature?: number
  appId?: string
}): Promise<string> {
  const response = await completeForCreateSession({
    settings: settingsForCreateIdeaOneshot(),
    messages: opts.messages,
    signal: opts.signal,
    maxTokens: 256,
    thinking: 'disabled',
    temperature: opts.temperature,
    capability: 'text',
    createSessionAppId: opts.appId,
  })
  return String(response.message.content || '').trim()
}

export async function generateCreateIdea(opts: {
  locale: 'zh-CN' | 'en'
  categoryId?: IdeaCategoryId
  categoryIds?: readonly IdeaCategoryId[]
  topicId?: string
  topicIds?: readonly string[]
  capabilityIds?: readonly string[]
  customTopic?: IdeaCustomTopic
  excludeTitles?: readonly string[]
  excludeGoals?: readonly string[]
  allowHeavy?: boolean
  allowVoxel?: boolean
  signal?: AbortSignal
  complete?: IdeaComplete
  random?: () => number
  prefHints?: string
  actionHints?: string
  historyNotes?: readonly string[]
  opinion?: string
  sparkKeywords?: readonly string[]
  freshnessPriorCount?: number
  settings?: ApiSettings
  writeTier?: EffortModelTier
  online?: boolean
  installedModelIds?: readonly string[]
  canUseOnDevice?: boolean
  /** Studio app id — routes product remix cassette oneshots. */
  createSessionAppId?: string
}): Promise<CreateIdea> {
  const custom = opts.customTopic
  const customReady = Boolean(
    custom && (custom.topicTitle.trim() || custom.categoryTitle.trim()),
  )
  const capabilityIds = ideaCapabilityIdsFromDraft({
    capabilityIds: opts.capabilityIds,
  })
  const sparkKeywords = (opts.sparkKeywords ?? [])
    .map((row) => row.trim())
    .filter(Boolean)
    .slice(0, 6)
  const hasCategoryPool = Boolean(
    opts.categoryIds?.length ||
      opts.categoryId ||
      opts.topicIds?.length ||
      opts.topicId,
  )
  const picked = hasCategoryPool
    ? pickRandomTopic({
        allowHeavy: opts.allowHeavy,
        allowVoxel: opts.allowVoxel,
        categories: opts.categoryIds?.length
          ? opts.categoryIds
          : opts.categoryId
            ? [opts.categoryId]
            : undefined,
        topicIds: opts.topicIds?.length
          ? opts.topicIds
          : !opts.categoryIds?.length && opts.topicId
            ? [opts.topicId]
            : undefined,
        random: opts.random,
      })
    : undefined
  const hasOpinion = Boolean(opts.opinion?.trim())
  const topic = customReady
    ? buildCustomIdeaTopic(custom!)
    : picked ||
      (capabilityIds.length || sparkKeywords.length || hasOpinion
        ? IDEA_ANY_TOPIC
        : undefined)
  if (!topic) throw new Error('idea_no_topic')
  const user = buildIdeaUserMessage({
    topic,
    locale: opts.locale,
    excludeTitles: opts.excludeTitles,
    excludeGoals: opts.excludeGoals,
    categoryTitle: customReady ? custom!.categoryTitle.trim() : undefined,
    prefHints: opts.prefHints,
    actionHints: opts.actionHints,
    historyNotes: opts.historyNotes,
    opinion: opts.opinion,
    sparkKeywords,
    capabilityIds,
    freshnessPriorCount: opts.freshnessPriorCount,
  })
  const priorCount = ideaFreshnessPriorCount(
    opts.excludeTitles,
    opts.excludeGoals,
    opts.freshnessPriorCount,
  )
  const temperature = ideaTemperature(ideaFreshnessLevel(priorCount))
  const complete = opts.complete ?? defaultCompleteIdea
  const sourceSettings = opts.settings ?? loadSettings()
  const writeTier = opts.writeTier ?? studioWriteTier(loadEffortPreference())
  const write = withResolvedModel(sourceSettings, writeTier)
  const messages = [
    {
      role: 'system' as const,
      content: createIdeaSystemForModel(write.model, opts.locale),
    },
    { role: 'user' as const, content: user },
  ]
  const raw = await complete({
    messages,
    signal: opts.signal,
    temperature,
    appId: opts.createSessionAppId,
  })
  try {
    return { ...parseIdeaJson(raw), topic }
  } catch (err) {
    const code = err instanceof Error ? err.message : ''
    if (code !== 'idea_parse') throw err
    const retry = await complete({
      messages,
      signal: opts.signal,
      temperature: IDEA_PARSE_RETRY_TEMPERATURE,
      appId: opts.createSessionAppId,
    })
    return { ...parseIdeaJson(retry), topic }
  }
}
