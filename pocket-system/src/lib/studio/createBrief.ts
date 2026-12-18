/**
 * Host-owned empty-create brief: recap → follow-up chips → confirm.
 * Confirm before runAgent. Prefer a local recap; oneshot only when vague.
 */

import { ideaCapabilityIdsFromDraft } from '../createGuide/ideaCapabilities.ts'
import { invokeActionKeysFromDraft } from '../createGuide/ideaAppActions.ts'
import {
  parseBrainstormFormBias,
  parseBrainstormIdeaStyle,
} from '../createGuide/brainstormKeywords.ts'
import {
  emptyCreateDraft,
  type CreateDraftSnapshot,
} from './createDraftSnapshot.ts'
export type { CreateDraftSnapshot } from './createDraftSnapshot.ts'
export { emptyCreateDraft } from './createDraftSnapshot.ts'
import { assertPointsAvailable } from '../cloud/pointsSpendGuard.ts'
import { completeForCreateSession } from './createSessionCompletions.ts'
import { loadSettings } from '../settings.ts'
import {
  CREATE_PREF_DEFS,
  type CreatePrefId,
} from './createPrefs.ts'

export const CREATE_BRIEF_SYSTEM = `你为随造创建页写一句复述，并列出还缺的维度。
只输出一个 JSON 对象，不要 markdown，不要解释。形状：{"recap":"…","followUps":["density"],"minutes":3}
recap：一句（跟用户消息的语言走），复述要做什么和已选形态，不超过 40 字。
followUps：0～3 个维度 id，只能是 form、density、input、projection、orientation、motion。已经能从用户消息或已选维度看出的不要列入。
minutes：大约分钟数，正整数。
不要复述这些要求。`


export function hydrateCreateDraft(
  stored?: CreateDraftSnapshot | null,
): CreateDraftSnapshot {
  if (!stored) return emptyCreateDraft()
  return {
    categoryId: stored.categoryId ?? null,
    topicId: stored.topicId ?? null,
    categoryIds:
      stored.categoryIds ??
      (stored.categoryId ? [stored.categoryId] : []),
    topicIds: stored.topicIds ?? (stored.topicId ? [stored.topicId] : []),
    capabilityIds: ideaCapabilityIdsFromDraft({
      capabilityIds: stored.capabilityIds,
    }),
    invokeActionKeys: invokeActionKeysFromDraft({
      invokeActionKeys: stored.invokeActionKeys,
    }),
    ideaNotes: stored.ideaNotes ?? '',
    sparkPicks: (stored.sparkPicks ?? [])
      .map((row) => row.trim())
      .filter(Boolean)
      .slice(0, 6),
    sparkFormBias: parseBrainstormFormBias(stored.sparkFormBias) ?? 'either',
    sparkIdeaStyle:
      parseBrainstormIdeaStyle(stored.sparkIdeaStyle) ?? 'balanced',
    medicalSceneConfirmed: stored.medicalSceneConfirmed === true,
    topicTitle: stored.topicTitle,
    categoryCustom: stored.categoryCustom,
    topicCustom: stored.topicCustom,
    categoryLabel: stored.categoryLabel,
    topicLabel: stored.topicLabel,
    answers: {
      form: 'app',
      surface: 'light',
      ...stored.answers,
    },
    customs: { ...stored.customs },
    heavy: stored.heavy,
  }
}

export type CreateBriefInput = {
  prompt: string
  locale?: 'zh-CN' | 'en'
  domain?: string | null
  topicId?: string | null
  topicTitle?: string
  form: string
  formCustom?: string
  heavy?: boolean
  explicitPrefIds?: readonly CreatePrefId[]
}

export type CreateBriefResult = {
  recap: string
  followUps: CreatePrefId[]
  minutesMin: number
  minutesMax: number
  usedOneshot: boolean
}

const FOLLOW_UP_IDS = new Set<CreatePrefId>(
  CREATE_PREF_DEFS.map((d) => d.id),
)

export function isCreateBriefPromptVague(
  prompt: string,
  topicId?: string | null,
): boolean {
  const text = String(prompt || '').trim()
  if (topicId && text.length >= 8) return false
  if (text.length >= 16) return false
  return text.length < 8
}

export function isCreateBriefLocallyComplete(input: {
  prompt: string
  form: string
  topicId?: string | null
}): boolean {
  if (!input.form) return false
  return !isCreateBriefPromptVague(input.prompt, input.topicId)
}

export function estimateCreateMinutes(opts: {
  form: string
  heavy?: boolean
}): { min: number; max: number } {
  if (opts.heavy) return { min: 6, max: 12 }
  if (opts.form === 'game') return { min: 4, max: 8 }
  return { min: 2, max: 4 }
}

function localBriefRecap(opts: {
  en: boolean
  topic: string
  prompt: string
  form: string
}): string {
  const { en, topic, prompt, form } = opts
  if (!topic && prompt.length > 24) {
    return en
      ? `Make ${form} from the goal above.`
      : `按上面的目标做${form}。`
  }
  const subject = topic || prompt.slice(0, 24) || (en ? 'this' : '这个')
  return en
    ? `Make ${form} about ${subject}.`
    : `做${form}：${subject}。`
}

/** Held prompt is enough to confirm; ready is only required for a typed draft. */
export function resolveConfirmCreateBrief(opts: {
  ready: boolean
  heldText?: string
  draftText?: string
}): { text: string } | null {
  const held = opts.heldText?.trim() ?? ''
  const draft = opts.draftText?.trim() ?? ''
  const text = held || draft
  if (!text) return null
  if (!opts.ready && !held) return null
  return { text }
}

function formLabel(form: string, custom?: string, en?: boolean): string {
  if (form === 'custom' && custom) return custom
  if (form === 'game') return en ? 'a game' : '游戏'
  return en ? 'a light app' : '轻应用'
}

export function listBriefFollowUps(input: CreateBriefInput): CreatePrefId[] {
  const missing: CreatePrefId[] = []
  const explicit = new Set(input.explicitPrefIds ?? [])
  if (!input.form && !explicit.has('form')) missing.push('form')
  return missing.slice(0, 3)
}

/** Drop follow-ups that do not apply to the chosen form. Keep already-selected ids. */
export function filterAnsweredFollowUps(
  input: CreateBriefInput,
  ids: readonly CreatePrefId[],
): CreatePrefId[] {
  return ids.filter((id) => {
    if (id === 'surface') return false
    if (id === 'density' && input.form === 'game') {
      return false
    }
    return true
  })
}

export function buildLocalCreateBrief(input: CreateBriefInput): CreateBriefResult {
  const en = input.locale === 'en'
  const topic = input.topicTitle?.trim() || ''
  const prompt = String(input.prompt || '').trim()
  const form = formLabel(input.form || 'app', input.formCustom, en)
  const recap = localBriefRecap({
    en,
    topic,
    prompt,
    form,
  })
  const minutes = estimateCreateMinutes({
    form: input.form || 'app',
    heavy: input.heavy,
  })
  return {
    recap,
    followUps: listBriefFollowUps(input),
    minutesMin: minutes.min,
    minutesMax: minutes.max,
    usedOneshot: false,
  }
}

export function formatCreateBriefMinutes(min: number, max: number): string {
  if (min === max) return String(min)
  return `${min}–${max}`
}

export type BriefComplete = (opts: {
  messages: { role: 'system' | 'user'; content: string }[]
  signal?: AbortSignal
  appId?: string
}) => Promise<string>

function parseBriefJson(raw: string): {
  recap: string
  followUps: CreatePrefId[]
  minutes?: number
} | null {
  const trimmed = raw.trim()
  const fenced = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i)
  const text = (fenced?.[1] ?? trimmed).trim()
  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch {
    const start = text.indexOf('{')
    const end = text.lastIndexOf('}')
    if (start < 0 || end <= start) return null
    try {
      parsed = JSON.parse(text.slice(start, end + 1))
    } catch {
      return null
    }
  }
  if (!parsed || typeof parsed !== 'object') return null
  const row = parsed as {
    recap?: unknown
    followUps?: unknown
    minutes?: unknown
  }
  const recap = typeof row.recap === 'string' ? row.recap.trim() : ''
  if (!recap) return null
  const followUps = Array.isArray(row.followUps)
    ? row.followUps
        .filter((id): id is CreatePrefId =>
          typeof id === 'string' && FOLLOW_UP_IDS.has(id as CreatePrefId),
        )
        .slice(0, 3)
    : []
  const minutes =
    typeof row.minutes === 'number' && Number.isFinite(row.minutes)
      ? Math.max(1, Math.round(row.minutes))
      : undefined
  return { recap, followUps, minutes }
}

function buildBriefUserMessage(input: CreateBriefInput): string {
  const en = input.locale === 'en'
  return [
    en ? `Language: en` : `语言：zh-CN`,
    en ? `Goal: ${input.prompt.trim()}` : `目标：${input.prompt.trim()}`,
    en
      ? `Form: ${input.form || '(missing)'}`
      : `形态：${input.form || '（缺）'}`,
    input.topicTitle
      ? en
        ? `Topic: ${input.topicTitle}`
        : `题目：${input.topicTitle}`
      : '',
  ]
    .filter(Boolean)
    .join('\n')
}

export async function defaultCompleteBrief(opts: {
  messages: { role: 'system' | 'user'; content: string }[]
  signal?: AbortSignal
  appId?: string
}): Promise<string> {
  assertPointsAvailable({ surface: 'create' })
  const response = await completeForCreateSession({
    settings: loadSettings(),
    messages: opts.messages,
    signal: opts.signal,
    maxTokens: 256,
    thinking: 'disabled',
    capability: 'text',
    createSessionAppId: opts.appId,
  })
  return String(response.message.content || '').trim()
}

function isBriefAbortError(err: unknown): boolean {
  return (
    (err instanceof DOMException && err.name === 'AbortError') ||
    (err instanceof Error && err.name === 'AbortError')
  )
}

export function briefInputFromDraft(
  prompt: string,
  draft: CreateDraftSnapshot | undefined,
  locale: 'zh-CN' | 'en',
): CreateBriefInput {
  const answers = draft?.answers ?? {}
  const explicitPrefIds = CREATE_PREF_DEFS.map((row) => row.id).filter(
    (id) => Boolean(answers[id]),
  )
  return {
    prompt,
    locale,
    domain: draft?.categoryId ?? null,
    topicId: draft?.topicId ?? null,
    topicTitle: draft?.topicTitle ?? draft?.topicLabel,
    form: answers.form ?? '',
    formCustom: draft?.customs.form,
    heavy: draft?.heavy,
    explicitPrefIds,
  }
}

export async function resolveCreateBrief(opts: {
  input: CreateBriefInput
  complete?: BriefComplete
  signal?: AbortSignal
  appId?: string
}): Promise<CreateBriefResult> {
  const local = buildLocalCreateBrief(opts.input)
  if (isCreateBriefLocallyComplete(opts.input) || !opts.complete) {
    return local
  }
  try {
    const raw = await opts.complete({
      messages: [
        { role: 'system', content: CREATE_BRIEF_SYSTEM },
        { role: 'user', content: buildBriefUserMessage(opts.input) },
      ],
      signal: opts.signal,
      appId: opts.appId,
    })
    const parsed = parseBriefJson(raw)
    if (!parsed) return local
    const followUps = filterAnsweredFollowUps(
      opts.input,
      parsed.followUps.length ? parsed.followUps : local.followUps,
    )
    return {
      recap: parsed.recap,
      followUps: followUps.length ? followUps : local.followUps,
      minutesMin: parsed.minutes ?? local.minutesMin,
      minutesMax: parsed.minutes ?? local.minutesMax,
      usedOneshot: true,
    }
  } catch (err) {
    if (opts.signal?.aborted || isBriefAbortError(err)) throw err
    return local
  }
}
