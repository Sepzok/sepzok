import { chatCompletions } from './chatClient.ts'
import { loadSettings } from './settings.ts'
import {
  FINISH_NEXT_STEP_ASK_EN,
  FINISH_NEXT_STEP_ASK_ZH,
  FINISH_NEXT_STEPS_MAX,
  normalizeFinishNextSteps,
} from './agent/tools/finishNextSteps.ts'

export type RefreshNextStepsSurface = 'home' | 'studio'

export type RefreshNextStepsInput = {
  surface: RefreshNextStepsSurface
  replyText: string
  previousSuggestions: readonly string[]
  locale: 'zh-CN' | 'en'
  signal?: AbortSignal
}

/**
 * Parse a JSON array of suggestion strings from a model reply, tolerating
 * optional markdown code fences.
 */
export function parseRefreshedNextSteps(
  rawContent: string,
  previousSuggestions: readonly string[],
  locale: 'zh-CN' | 'en',
): string[] {
  const trimmed = rawContent.trim()
  if (!trimmed) return []
  const unfenced = trimmed
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim()
  const start = unfenced.indexOf('[')
  const end = unfenced.lastIndexOf(']')
  if (start < 0 || end <= start) return []
  let parsed: unknown
  try {
    parsed = JSON.parse(unfenced.slice(start, end + 1))
  } catch {
    return []
  }
  const normalized = normalizeFinishNextSteps(parsed, { locale }) ?? []
  const seen = new Set(
    previousSuggestions.map((s) => s.trim().toLowerCase()).filter(Boolean),
  )
  return normalized.filter((s) => !seen.has(s.trim().toLowerCase()))
}

export async function refreshNextSteps(
  input: RefreshNextStepsInput,
): Promise<string[]> {
  const isEn = input.locale === 'en'
  const maxLen = isEn ? FINISH_NEXT_STEP_ASK_EN : FINISH_NEXT_STEP_ASK_ZH
  const surfaceDesc =
    input.surface === 'studio'
      ? isEn
        ? 'a light-app creation/editing studio chat'
        : '轻应用创作与修改对话'
      : isEn
        ? 'the home assistant chat'
        : '随造首页助手对话'
  const systemPrompt = isEn
    ? `You generate ${FINISH_NEXT_STEPS_MAX} short, natural follow-up suggestions for ${surfaceDesc}. Return ONLY a JSON array of ${FINISH_NEXT_STEPS_MAX} strings, each under ${maxLen} characters, in English. Do not repeat or paraphrase any previously shown suggestion. No tool names or file paths.`
    : `你为${surfaceDesc}生成 ${FINISH_NEXT_STEPS_MAX} 条简短自然的下一步建议。只输出一个 JSON 字符串数组，包含 ${FINISH_NEXT_STEPS_MAX} 条中文建议，每条不超过 ${maxLen} 字。不要重复或换汤不换药地改写已展示过的建议，不要出现工具名或文件名。`

  const prevList = input.previousSuggestions
    .map((s) => s.trim())
    .filter(Boolean)
  const replySnippet = input.replyText.trim().slice(0, 600)
  const userPrompt = isEn
    ? [
        replySnippet ? `Assistant reply:\n${replySnippet}` : '',
        prevList.length
          ? `Already shown suggestions (do not repeat):\n${prevList.map((s) => `- ${s}`).join('\n')}`
          : '',
        `Give ${FINISH_NEXT_STEPS_MAX} fresh follow-up suggestions as a JSON array.`,
      ]
        .filter(Boolean)
        .join('\n\n')
    : [
        replySnippet ? `助手刚才的回复：\n${replySnippet}` : '',
        prevList.length
          ? `已展示过的建议（不要重复）：\n${prevList.map((s) => `- ${s}`).join('\n')}`
          : '',
        `请以 JSON 数组格式给出 ${FINISH_NEXT_STEPS_MAX} 条新的下一步建议。`,
      ]
        .filter(Boolean)
        .join('\n\n')

  const res = await chatCompletions({
    usageSource: { kind: 'studio' },
    settings: loadSettings(),
    messages: [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userPrompt },
    ],
    maxTokens: 200,
    temperature: 0.85,
    thinking: 'disabled',
    capability: input.surface === 'studio' ? 'text' : 'chat',
    signal: input.signal,
  })

  const next = parseRefreshedNextSteps(
    res.message.content ?? '',
    input.previousSuggestions,
    input.locale,
  )
  if (!next.length) {
    throw new Error('No new suggestions returned')
  }
  return next
}
