/** OpenAI Chat Completions wire. Host chat loops stay OpenAI-shaped. */

export const OPENAI_CHAT_COMPLETIONS_PATH = '/chat/completions'

export function openaiChatCompletionsUrl(baseUrl: string): string {
  const base = baseUrl.replace(/\/$/, '')
  if (base.endsWith(OPENAI_CHAT_COMPLETIONS_PATH)) return base
  return `${base}${OPENAI_CHAT_COMPLETIONS_PATH}`
}

export function openaiChatHeaders(apiKey: string): Record<string, string> {
  return {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${apiKey}`,
  }
}

export async function postOpenAiChat(options: {
  baseUrl: string
  apiKey: string
  body: Record<string, unknown>
  signal?: AbortSignal
  fetchImpl?: typeof fetch
}): Promise<{ status: number; text: string }> {
  const fetchImpl = options.fetchImpl ?? fetch
  const res = await fetchImpl(openaiChatCompletionsUrl(options.baseUrl), {
    method: 'POST',
    headers: openaiChatHeaders(options.apiKey),
    body: JSON.stringify(options.body),
    signal: options.signal,
  })
  return { status: res.status, text: await res.text() }
}

/** Registry entry read by the kernel through the generated wire index. */
export const protocolWire = {
  id: 'chat_completions',
  legacyKinds: ['openai_compat'],
  gatewayProvider: 'openai_compat',
  gatewayPath: OPENAI_CHAT_COMPLETIONS_PATH,
  gatewayHeaders: {} as Readonly<Record<string, string>>,
  url: openaiChatCompletionsUrl,
  headers: openaiChatHeaders,
  post: postOpenAiChat,
}
