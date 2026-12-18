export const SEPZOK_LLM_CONNECTION = 'sepzok-llm'

export type ChatCompletionsInvokeArgs = {
  messages: Array<{ role: string; content: string }>
  model?: string
  maxTokens?: number
}

/** Same `{ body: { messages, model } }` shape as sepzok.ai.chat in aiBridge. */
export function chatCompletionsInvokeArgs(
  args: ChatCompletionsInvokeArgs,
): Record<string, unknown> {
  const body: Record<string, unknown> = {
    messages: args.messages,
  }
  if (args.model) body.model = args.model
  if (args.maxTokens != null) body.max_tokens = args.maxTokens
  return { body }
}

export function unwrapChatInvokeData(result: unknown): Record<string, unknown> {
  const r = result as
    | {
        result?: { data?: unknown }
        data?: unknown
      }
    | null
    | undefined
  const nested = r?.result?.data
  const direct = r?.data
  const payload = nested ?? direct ?? r ?? {}
  if (payload && typeof payload === 'object' && !Array.isArray(payload)) {
    return payload as Record<string, unknown>
  }
  return {}
}

export function extractAssistantContent(data: Record<string, unknown>): string {
  const choices = data.choices
  if (!Array.isArray(choices) || !choices.length) return ''
  const first = choices[0]
  if (!first || typeof first !== 'object') return ''
  const message = (first as { message?: { content?: unknown } }).message
  const content = message?.content
  return typeof content === 'string' ? content.trim() : ''
}

/** Official sepzok-llm → host `llm.chat` slot (same path as host settings). */
export async function invokeHostChatCompletionsBody(
  body: Record<string, unknown>,
  opts?: {
    usageSource?: import('./usageSource.ts').UsageSource
    signal?: AbortSignal
    onContent?: (cumulative: string) => void
  },
): Promise<unknown> {
  const { invokeHostSlot } = await import('../capability/slotRouter.ts')
  const { HOST_SLOTS } = await import('../capability/slots.ts')
  const { loadSettings } = await import('../settings.ts')
  return invokeHostSlot(HOST_SLOTS.llmChat, 'chatCompletions', {
    settings: loadSettings(),
    usageSource: opts?.usageSource,
    body,
    signal: opts?.signal,
    onContent: opts?.onContent,
  })
}

export async function invokeHostChatCompletions(
  args: ChatCompletionsInvokeArgs,
): Promise<string> {
  const prepared = chatCompletionsInvokeArgs(args)
  const body =
    prepared.body && typeof prepared.body === 'object'
      ? (prepared.body as Record<string, unknown>)
      : {}
  const result = await invokeHostChatCompletionsBody(body)
  const fromChoices = extractAssistantContent(unwrapChatInvokeData(result))
  if (fromChoices) return fromChoices
  if (result && typeof result === 'object') {
    const text = (result as { text?: unknown }).text
    if (typeof text === 'string') return text.trim()
  }
  return ''
}
