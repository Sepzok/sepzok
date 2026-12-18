/**
 * OpenAI Chat Completions ↔ Anthropic Messages wire conversion.
 * Internal Agent loop stays OpenAI-shaped; convert only at HTTP boundary.
 */

export const ANTHROPIC_VERSION = '2023-06-01'

/** Resolve /v1/messages from a provider baseUrl (host, /v1, or full path). */
export function anthropicMessagesUrl(baseUrl: string): string {
  const base = baseUrl.replace(/\/$/, '')
  if (!base) return base
  if (base.endsWith('/messages')) return base
  if (base.endsWith('/v1')) return `${base}/messages`
  return `${base}/v1/messages`
}

export function anthropicRequestHeaders(apiKey: string): Record<string, string> {
  return {
    'Content-Type': 'application/json',
    'x-api-key': apiKey,
    'anthropic-version': ANTHROPIC_VERSION,
  }
}

function flattenTextContent(content: unknown): string {
  if (typeof content === 'string') return content
  if (!Array.isArray(content)) return content == null ? '' : String(content)
  return content
    .map((part) => {
      if (typeof part === 'string') return part
      if (!part || typeof part !== 'object') return ''
      const p = part as Record<string, unknown>
      if (p.type === 'text' && typeof p.text === 'string') return p.text
      if (typeof p.text === 'string') return p.text
      return ''
    })
    .join('')
}

function openaiContentToAnthropicBlocks(content: unknown): unknown {
  if (typeof content === 'string') return content
  if (!Array.isArray(content)) {
    return content == null ? '' : String(content)
  }
  const blocks: Array<Record<string, unknown>> = []
  for (const part of content) {
    if (typeof part === 'string') {
      if (part) blocks.push({ type: 'text', text: part })
      continue
    }
    if (!part || typeof part !== 'object') continue
    const p = part as Record<string, unknown>
    if (p.type === 'text' && typeof p.text === 'string') {
      blocks.push({ type: 'text', text: p.text })
      continue
    }
    if (p.type === 'image_url') {
      const url =
        typeof p.image_url === 'string'
          ? p.image_url
          : p.image_url &&
              typeof p.image_url === 'object' &&
              typeof (p.image_url as { url?: unknown }).url === 'string'
            ? (p.image_url as { url: string }).url
            : ''
      if (!url) continue
      const dataMatch = /^data:([^;]+);base64,(.+)$/i.exec(url)
      if (dataMatch) {
        blocks.push({
          type: 'image',
          source: {
            type: 'base64',
            media_type: dataMatch[1],
            data: dataMatch[2],
          },
        })
      } else {
        blocks.push({
          type: 'image',
          source: { type: 'url', url },
        })
      }
      continue
    }
    if (p.type === 'image' && p.source && typeof p.source === 'object') {
      blocks.push({ type: 'image', source: p.source })
    }
  }
  if (blocks.length === 0) return ''
  if (blocks.length === 1 && blocks[0].type === 'text') {
    return blocks[0].text
  }
  return blocks
}

function openaiToolsToAnthropic(tools: unknown): Array<Record<string, unknown>> | undefined {
  if (!Array.isArray(tools) || tools.length === 0) return undefined
  const out: Array<Record<string, unknown>> = []
  for (const tool of tools) {
    if (!tool || typeof tool !== 'object') continue
    const t = tool as Record<string, unknown>
    const fn =
      t.type === 'function' && t.function && typeof t.function === 'object'
        ? (t.function as Record<string, unknown>)
        : t
    const name = typeof fn.name === 'string' ? fn.name.trim() : ''
    if (!name) continue
    const description = typeof fn.description === 'string' ? fn.description : ''
    const schema =
      fn.parameters && typeof fn.parameters === 'object'
        ? fn.parameters
        : fn.input_schema && typeof fn.input_schema === 'object'
          ? fn.input_schema
          : { type: 'object', properties: {} }
    out.push({
      name,
      description,
      input_schema: schema,
    })
  }
  return out.length ? out : undefined
}

function mapToolChoice(raw: unknown): unknown {
  if (raw === 'auto' || raw === 'none') return raw
  if (raw === 'required') return { type: 'any' }
  if (raw && typeof raw === 'object') {
    const o = raw as Record<string, unknown>
    if (o.type === 'function' && o.function && typeof o.function === 'object') {
      const name = (o.function as { name?: unknown }).name
      if (typeof name === 'string' && name.trim()) {
        return { type: 'tool', name: name.trim() }
      }
    }
  }
  return undefined
}

type OpenAiMsg = Record<string, unknown>

/**
 * Convert an OpenAI chat-completions request body to Anthropic Messages.
 * Drops OpenAI-only fields (capability, thinking, stream).
 */
export function openaiChatBodyToAnthropic(
  body: Record<string, unknown>,
): Record<string, unknown> {
  const model = typeof body.model === 'string' ? body.model.trim() : ''
  const maxTokensRaw = body.max_tokens ?? body.maxTokens
  const maxTokens =
    typeof maxTokensRaw === 'number' && Number.isFinite(maxTokensRaw)
      ? Math.max(1, Math.floor(maxTokensRaw))
      : 4096

  const systemParts: string[] = []
  const messagesIn = Array.isArray(body.messages) ? (body.messages as OpenAiMsg[]) : []
  const messagesOut: Array<Record<string, unknown>> = []

  const flushToolResults = (pending: OpenAiMsg[]) => {
    if (!pending.length) return
    const blocks = pending.map((m) => ({
      type: 'tool_result',
      tool_use_id: typeof m.tool_call_id === 'string' ? m.tool_call_id : '',
      content: flattenTextContent(m.content),
    }))
    messagesOut.push({ role: 'user', content: blocks })
    pending.length = 0
  }

  const pendingTools: OpenAiMsg[] = []

  for (const msg of messagesIn) {
    if (!msg || typeof msg !== 'object') continue
    const role = typeof msg.role === 'string' ? msg.role : ''
    if (role === 'system') {
      flushToolResults(pendingTools)
      const text = flattenTextContent(msg.content).trim()
      if (text) systemParts.push(text)
      continue
    }
    if (role === 'tool') {
      pendingTools.push(msg)
      continue
    }
    flushToolResults(pendingTools)
    if (role === 'assistant') {
      const toolCalls = Array.isArray(msg.tool_calls) ? msg.tool_calls : []
      if (toolCalls.length) {
        const blocks: Array<Record<string, unknown>> = []
        const text = flattenTextContent(msg.content)
        if (text) blocks.push({ type: 'text', text })
        for (const tc of toolCalls) {
          if (!tc || typeof tc !== 'object') continue
          const call = tc as Record<string, unknown>
          const fn =
            call.function && typeof call.function === 'object'
              ? (call.function as Record<string, unknown>)
              : {}
          let input: unknown = {}
          const args = fn.arguments
          if (typeof args === 'string') {
            try {
              input = JSON.parse(args || '{}')
            } catch {
              input = { raw: args }
            }
          } else if (args && typeof args === 'object') {
            input = args
          }
          blocks.push({
            type: 'tool_use',
            id: typeof call.id === 'string' ? call.id : `tool_${blocks.length}`,
            name: typeof fn.name === 'string' ? fn.name : '',
            input,
          })
        }
        messagesOut.push({ role: 'assistant', content: blocks })
        continue
      }
      messagesOut.push({
        role: 'assistant',
        content: openaiContentToAnthropicBlocks(msg.content),
      })
      continue
    }
    if (role === 'user') {
      messagesOut.push({
        role: 'user',
        content: openaiContentToAnthropicBlocks(msg.content),
      })
    }
  }
  flushToolResults(pendingTools)

  const out: Record<string, unknown> = {
    model: model || 'claude-sonnet-5-5',
    max_tokens: maxTokens,
    messages: messagesOut,
  }
  if (systemParts.length === 1) out.system = systemParts[0]
  else if (systemParts.length > 1) out.system = systemParts.join('\n\n')

  if (typeof body.temperature === 'number' && Number.isFinite(body.temperature)) {
    out.temperature = body.temperature
  }

  const tools = openaiToolsToAnthropic(body.tools)
  if (tools) out.tools = tools

  const toolChoice = mapToolChoice(body.tool_choice)
  if (toolChoice !== undefined) out.tool_choice = toolChoice

  return out
}

function stopReasonToFinish(stop: unknown): string {
  if (stop === 'tool_use') return 'tool_calls'
  if (stop === 'max_tokens') return 'length'
  if (stop === 'end_turn' || stop === 'stop_sequence') return 'stop'
  return typeof stop === 'string' && stop ? stop : 'stop'
}

/**
 * Normalize Anthropic Messages JSON into an OpenAI chat-completions envelope
 * so existing parsers (parseTokenUsage, normalizeChatCompletionMessage) work.
 */
export function anthropicResponseToOpenAiChat(raw: unknown): Record<string, unknown> {
  if (!raw || typeof raw !== 'object') {
    return {
      choices: [{ message: { role: 'assistant', content: '' }, finish_reason: 'stop' }],
    }
  }
  const r = raw as Record<string, unknown>
  const contentBlocks = Array.isArray(r.content) ? r.content : []
  const textParts: string[] = []
  const toolCalls: Array<Record<string, unknown>> = []
  for (const block of contentBlocks) {
    if (!block || typeof block !== 'object') continue
    const b = block as Record<string, unknown>
    if (b.type === 'text' && typeof b.text === 'string') {
      textParts.push(b.text)
      continue
    }
    if (b.type === 'tool_use') {
      const id = typeof b.id === 'string' ? b.id : `call_${toolCalls.length + 1}`
      const name = typeof b.name === 'string' ? b.name : ''
      let args = '{}'
      try {
        args = JSON.stringify(b.input ?? {})
      } catch {
        args = '{}'
      }
      toolCalls.push({
        id,
        type: 'function',
        function: { name, arguments: args },
      })
    }
  }
  const message: Record<string, unknown> = {
    role: 'assistant',
    content: textParts.join('') || (toolCalls.length ? null : ''),
  }
  if (toolCalls.length) message.tool_calls = toolCalls

  const usageIn =
    r.usage && typeof r.usage === 'object' ? (r.usage as Record<string, unknown>) : null
  const prompt =
    usageIn && typeof usageIn.input_tokens === 'number' ? usageIn.input_tokens : undefined
  const completion =
    usageIn && typeof usageIn.output_tokens === 'number' ? usageIn.output_tokens : undefined
  const usage =
    prompt !== undefined || completion !== undefined
      ? {
          prompt_tokens: prompt ?? 0,
          completion_tokens: completion ?? 0,
          total_tokens: (prompt ?? 0) + (completion ?? 0),
        }
      : undefined

  const out: Record<string, unknown> = {
    id: typeof r.id === 'string' ? r.id : undefined,
    model: typeof r.model === 'string' ? r.model : undefined,
    choices: [
      {
        index: 0,
        message,
        finish_reason: stopReasonToFinish(r.stop_reason),
      },
    ],
  }
  if (usage) out.usage = usage
  return out
}

/** Fetch Anthropic Messages and return OpenAI-shaped { status, text }. */
export async function postAnthropicMessages(options: {
  baseUrl: string
  apiKey: string
  body: Record<string, unknown>
  signal?: AbortSignal
  fetchImpl?: typeof fetch
}): Promise<{ status: number; text: string }> {
  const { baseUrl, apiKey, body, signal } = options
  const fetchImpl = options.fetchImpl ?? fetch
  const anthBody = openaiChatBodyToAnthropic(body)
  // First delivery: buffered JSON only (no Anthropic SSE).
  delete anthBody.stream
  let res: Response
  try {
    res = await fetchImpl(anthropicMessagesUrl(baseUrl), {
      method: 'POST',
      headers: anthropicRequestHeaders(apiKey),
      body: JSON.stringify(anthBody),
      signal,
    })
  } catch (err) {
    throw err
  }
  const text = await res.text()
  if (res.status < 200 || res.status >= 300) {
    return { status: res.status, text }
  }
  try {
    const normalized = anthropicResponseToOpenAiChat(JSON.parse(text))
    return { status: res.status, text: JSON.stringify(normalized) }
  } catch {
    return { status: res.status, text }
  }
}

/** Registry entry read by the kernel through the generated wire index. */
export const protocolWire = {
  id: 'messages',
  legacyKinds: ['anthropic'],
  gatewayProvider: 'anthropic',
  gatewayPath: '/v1/messages',
  gatewayHeaders: { 'anthropic-version': ANTHROPIC_VERSION } as Readonly<Record<string, string>>,
  url: anthropicMessagesUrl,
  headers: anthropicRequestHeaders,
  post: postAnthropicMessages,
}
