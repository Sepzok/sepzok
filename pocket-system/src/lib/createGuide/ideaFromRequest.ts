import type { ChatMessage } from '../../types.ts'
import { pickWeightedDirection } from './directionTaxonomy/directionWeights.ts'
import { directionChipFits } from './ideaDirectionSuggestion.ts'
import {
  CREATE_IDEA_SYSTEM,
  CREATE_IDEA_SYSTEM_EN,
  createIdeaSystemForModel,
  defaultCompleteIdea,
  parseIdeaJson,
  type IdeaComplete,
} from './generateIdea.ts'
import { loadEffortPreference } from '../agent/effortTier.ts'
import { withResolvedModel } from '../llm/resolveEffortModel.ts'
import { studioWriteTier } from '../llm/slotPrefs.ts'
import { loadSettings } from '../settings.ts'
import {
  buildIdeaCardText,
  buildIdeaPlaceholderCard,
} from '../studio/createImTurns.ts'
import { createImResult } from '../studio/createImMessages.ts'
import { PROMPT_ACTION_OPEN_IDEA } from '../studio/transcriptPrompts.ts'
import { softErrorMessage } from '../diagnostics/userFacingError.ts'

export const IDEA_FROM_REQUEST_TEMPERATURE = 0.85

export function buildIdeaFromRequestUserMessage(opts: {
  locale: 'zh-CN' | 'en'
  request: string
}): string {
  const text = opts.request.trim()
  const quality =
    opts.locale === 'en'
      ? 'Write something they would actually open and use this week — not a generic checklist or timer shell unless the request is about timing.'
      : '写一条他们这周会真的打开用的东西，不要套通用清单或计时壳（除非题目本身就是计时）。'
  return opts.locale === 'en'
    ? `${text}\n\n${quality}`
    : `${text}\n\n${quality}`
}

export async function generateIdeaFromRequest(opts: {
  locale: 'zh-CN' | 'en'
  request: string
  signal?: AbortSignal
  complete?: IdeaComplete
  createSessionAppId?: string
}): Promise<{ title: string; goal: string }> {
  const complete = opts.complete ?? defaultCompleteIdea
  const settings = loadSettings()
  const writeTier = studioWriteTier(loadEffortPreference())
  const write = withResolvedModel(settings, writeTier)
  const system = createIdeaSystemForModel(write.model, opts.locale)
  const user = buildIdeaFromRequestUserMessage({
    locale: opts.locale,
    request: opts.request,
  })
  const raw = await complete({
    messages: [
      { role: 'system', content: system },
      { role: 'user', content: user },
    ],
    signal: opts.signal,
    temperature: IDEA_FROM_REQUEST_TEMPERATURE,
    appId: opts.createSessionAppId,
  })
  return parseIdeaJson(raw)
}

export function pickHostDirectionNextStep(opts: {
  locale: 'zh-CN' | 'en'
  excludeLabels?: readonly string[]
  /** Title and goal already on the card. A label inside this text is already used. */
  usedText?: string
  salt?: number
  modelNextSteps?: string[]
}): { offer: string | null; nextSteps: string[] } {
  const modelSteps = (opts.modelNextSteps ?? [])
    .map((row) => row.trim())
    .filter(Boolean)
    .slice(0, 2)
  let offer: string | null = null
  for (let attempt = 0; attempt < 8; attempt += 1) {
    const picked = pickWeightedDirection({
      locale: opts.locale,
      excludeLabels: opts.excludeLabels,
      allowMedical: false,
      salt: ((opts.salt ?? 0) + attempt) >>> 0,
    })
    if (!picked) break
    const label = opts.locale === 'en' ? picked.label : picked.labelZh
    if (!label) continue
    if (opts.usedText && opts.usedText.includes(label)) continue
    if (!directionChipFits(opts.locale, label)) continue
    offer = label
    break
  }
  return { offer, nextSteps: modelSteps }
}

export function buildRequestIdeaMessage(input: {
  locale: 'zh-CN' | 'en'
  title: string
  goal: string
  openIdeaLabel: string
  nextSteps?: string[]
  /** Theme word. The chip sentence is rendered from this, not stored here. */
  directionOffer?: string
}): ChatMessage {
  const content = buildIdeaCardText(input.title, input.goal)
  const offer = input.directionOffer?.trim() ?? ''
  return {
    ...createImResult('idea', content),
    actions: [
      {
        id: PROMPT_ACTION_OPEN_IDEA,
        label: input.openIdeaLabel,
        variant: 'primary',
      },
    ],
    ...(offer ? { directionOffer: offer } : {}),
    ...(input.nextSteps?.length ? { nextSteps: input.nextSteps } : {}),
  }
}

export async function runRequestIdeaFromComposer(opts: {
  locale: 'zh-CN' | 'en'
  request: string
  openIdeaLabel: string
  failLabel: string
  appId: string
  appendTranscript: (msg: ChatMessage) => Promise<void>
  replaceTranscript: (
    id: string,
    patch: Partial<ChatMessage>,
  ) => Promise<void>
  onFail?: (message: string) => void
  dropPlaceholder?: (id: string) => Promise<void>
  signal?: AbortSignal
  complete?: IdeaComplete
}): Promise<void> {
  const placeholder = buildIdeaPlaceholderCard(opts.locale)
  await opts.appendTranscript(placeholder)
  try {
    const idea = await generateIdeaFromRequest({
      locale: opts.locale,
      request: opts.request,
      signal: opts.signal,
      complete: opts.complete,
      createSessionAppId: opts.appId,
    })
    const picked = pickHostDirectionNextStep({
      locale: opts.locale,
      salt: Date.now(),
      usedText: `${idea.title}\n${idea.goal}`,
    })
    const message = buildRequestIdeaMessage({
      locale: opts.locale,
      title: idea.title,
      goal: idea.goal,
      openIdeaLabel: opts.openIdeaLabel,
      nextSteps: picked.nextSteps,
      directionOffer: picked.offer ?? undefined,
    })
    // replaceTranscript only patches content. Drop the placeholder and append
    // the full card so the open-idea action and the direction step stay on it.
    if (opts.dropPlaceholder) await opts.dropPlaceholder(placeholder.id)
    await opts.appendTranscript(message)
  } catch (err) {
    opts.onFail?.(softErrorMessage(err) || opts.failLabel)
    if (opts.dropPlaceholder) {
      await opts.dropPlaceholder(placeholder.id)
    } else {
      await opts.replaceTranscript(placeholder.id, {
        content: placeholder.content,
        actions: undefined,
        nextSteps: undefined,
      })
    }
  }
}

export const IDEA_FROM_REQUEST_SYSTEM_ZH = CREATE_IDEA_SYSTEM
export const IDEA_FROM_REQUEST_SYSTEM_EN = CREATE_IDEA_SYSTEM_EN