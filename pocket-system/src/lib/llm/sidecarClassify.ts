import type { ApiSettings } from '../../types.ts'
import { assertPointsAvailable } from '../cloud/pointsSpendGuard.ts'
import type { ChatCompletionMessage, ChatToolDef } from '../chatClient.ts'
import { completeForCreateSession } from '../studio/createSessionCompletions.ts'
import { loadSettings } from '../settings.ts'

export type SidecarClassifyComplete = (opts: {
  messages: { role: 'system' | 'user'; content: string }[]
  signal?: AbortSignal
  maxTokens?: number
  appId?: string
}) => Promise<string>

export const SIDECAR_CLASSIFY_MAX_TOKENS = 32

export type SidecarCompleteOpts = {
  messages: { role: 'system' | 'user'; content: string }[]
  signal?: AbortSignal
  maxTokens?: number
  tools?: ChatToolDef[]
  toolChoice?: 'auto' | 'none' | 'required'
  settings?: ApiSettings
  thinking?: 'enabled' | 'disabled'
  createSessionAppId?: string
}

/** One short completion. Stable system prefix; request text belongs in user. */
export async function sidecarComplete(opts: SidecarCompleteOpts): Promise<{
  text: string
  message: ChatCompletionMessage
}> {
  const settings = opts.settings ?? loadSettings()
  assertPointsAvailable({ surface: 'create' })
  const result = await completeForCreateSession({
    settings,
    messages: opts.messages,
    signal: opts.signal,
    maxTokens: opts.maxTokens ?? SIDECAR_CLASSIFY_MAX_TOKENS,
    tools: opts.tools,
    toolChoice: opts.toolChoice,
    thinking: opts.thinking ?? 'disabled',
    capability: 'text',
    createSessionAppId: opts.createSessionAppId,
  })
  return {
    text: String(result.message.content || '').trim(),
    message: result.message,
  }
}

function parseSidecarObject(raw: string): Record<string, unknown> | null {
  const text = String(raw || '').trim()
  if (!text) return null
  const fenced = text.match(/\{[\s\S]*\}/)
  const body = fenced ? fenced[0] : text
  try {
    const parsed = JSON.parse(body) as unknown
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>
    }
  } catch {
    /* bare token */
  }
  return null
}

export function parseSidecarJsonField(raw: string, key: string): string | null {
  const fromObj = parseSidecarObject(raw)?.[key]
  return typeof fromObj === 'string' && fromObj.trim() ? fromObj.trim() : null
}

export function parseSidecarField(raw: string, key = 'intent'): string | null {
  return (
    parseSidecarJsonField(raw, key) ||
    String(raw || '')
      .trim()
      .replace(/^["'`]+|["'`]+$/g, '') ||
    null
  )
}

export function parseSidecarEnum<T extends string>(
  raw: string,
  allowed: readonly T[],
  key = 'intent',
): T | null {
  const token = parseSidecarField(raw, key)
  if (!token) return null
  return allowed.find((item) => item === token) ?? null
}

async function defaultSidecarClassifyComplete(opts: {
  messages: { role: 'system' | 'user'; content: string }[]
  signal?: AbortSignal
  maxTokens?: number
  appId?: string
}): Promise<string> {
  const out = await sidecarComplete({
    ...opts,
    createSessionAppId: opts.appId,
  })
  return out.text
}

/** One-shot enum classify. Stable system prefix; request text belongs in user. */
export async function sidecarClassifyEnum<T extends string>(opts: {
  system: string
  user: string
  allowed: readonly T[]
  fallback: T
  key?: string
  complete?: SidecarClassifyComplete
  signal?: AbortSignal
  maxTokens?: number
  createSessionAppId?: string
}): Promise<T> {
  const complete = opts.complete ?? defaultSidecarClassifyComplete
  try {
    const raw = await complete({
      messages: [
        { role: 'system', content: opts.system },
        { role: 'user', content: opts.user },
      ],
      signal: opts.signal,
      maxTokens: opts.maxTokens ?? SIDECAR_CLASSIFY_MAX_TOKENS,
      appId: opts.createSessionAppId,
    })
    return parseSidecarEnum(raw, opts.allowed, opts.key) ?? opts.fallback
  } catch (err) {
    if (
      opts.signal?.aborted ||
      (err instanceof DOMException && err.name === 'AbortError') ||
      (err instanceof Error && err.name === 'AbortError')
    ) {
      throw err
    }
    return opts.fallback
  }
}
