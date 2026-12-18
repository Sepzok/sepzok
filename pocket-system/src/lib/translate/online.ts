import { assertPointsAvailable } from '../cloud/pointsSpendGuard.ts'
import { cloudChatCompletions, getCloudSessionToken } from '../cloud/index.ts'
import { hostDialogueModel, hostDialogueSettings, hostLlmUsesProxy } from '../gateway/syncLlm.ts'
import { t } from '../i18n/runtime.ts'
import { loadSettings } from '../settings.ts'
import type { ApiSettings } from '../../types.ts'
import {
  TRANSLATE_MAX_TOKENS,
  buildTranslatePrompt,
  stripTranslateArtifacts,
  type TranslateLang,
} from './prompt.ts'

export function buildTranslateOnlineBody(
  settings: ApiSettings,
  prompt: string,
): Record<string, unknown> {
  const body: Record<string, unknown> = {
    messages: [{ role: 'user', content: prompt }],
    max_tokens: TRANSLATE_MAX_TOKENS,
    temperature: 0.2,
    capability: 'chat',
  }
  const model = hostDialogueModel(settings)
  if (model) body.model = model
  return body
}

function assistantFromChatJson(raw: string): string {
  try {
    const data = JSON.parse(raw) as {
      choices?: Array<{ message?: { content?: unknown } }>
    }
    const content = data.choices?.[0]?.message?.content
    if (typeof content === 'string') return content
  } catch {
    /* plain text */
  }
  return raw
}

async function byokChatCompletions(settings: ApiSettings, body: Record<string, unknown>): Promise<string> {
  if (!settings.baseUrl || !settings.apiKey || !settings.model) throw new Error(t('errors.translate.unavailable'))
  const { resolveByokHttpWire } = await import('../llm/aiProviders.ts')
  const { protocolWireById } = await import('../llm/protocolWireRegistry.ts')
  const res = await protocolWireById(resolveByokHttpWire(settings)).post({
    baseUrl: settings.baseUrl,
    apiKey: settings.apiKey,
    body,
  })
  if (res.status >= 400) {
    throw new Error(t('errors.translate.failed'))
  }
  return res.text
}

export async function translateOnline(input: {
  text: string
  from: TranslateLang
  to: TranslateLang
}): Promise<string> {
  const settings = hostDialogueSettings(loadSettings())
  const body = buildTranslateOnlineBody(
    settings,
    buildTranslatePrompt(input.text, input.from, input.to),
  )
  let raw: string
  if (hostLlmUsesProxy(settings)) {
    assertPointsAvailable({ surface: 'chat', official: true })
    if (!getCloudSessionToken()) throw new Error(t('errors.translate.unavailable'))
    const reply = await cloudChatCompletions({ body })
    if (reply.status >= 400) throw new Error(t('errors.translate.failed'))
    raw = reply.text
  } else {
    raw = await byokChatCompletions(settings, body)
  }
  const text = stripTranslateArtifacts(assistantFromChatJson(raw))
  if (!text) throw new Error(t('errors.translate.failed'))
  return text
}
