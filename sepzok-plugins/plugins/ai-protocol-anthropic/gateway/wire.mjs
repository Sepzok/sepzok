/**
 * OpenAI Chat Completions ↔ Anthropic Messages (gateway Node copy).
 * Keep aligned with plugins/ai-protocol-anthropic/web/wire.ts.
 */

export const ANTHROPIC_VERSION = '2023-06-01'

function flattenTextContent(content) {
  if (typeof content === 'string') return content
  if (!Array.isArray(content)) return content == null ? '' : String(content)
  return content
    .map((part) => {
      if (typeof part === 'string') return part
      if (!part || typeof part !== 'object') return ''
      if (part.type === 'text' && typeof part.text === 'string') return part.text
      if (typeof part.text === 'string') return part.text
      return ''
    })
    .join('')
}

function openaiContentToAnthropicBlocks(content) {
  if (typeof content === 'string') return content
  if (!Array.isArray(content)) return content == null ? '' : String(content)
  const blocks = []
  for (const part of content) {
    if (typeof part === 'string') {
      if (part) blocks.push({ type: 'text', text: part })
      continue
    }
    if (!part || typeof part !== 'object') continue
    if (part.type === 'text' && typeof part.text === 'string') {
      blocks.push({ type: 'text', text: part.text })
      continue
    }
    if (part.type === 'image_url') {
      const url =
        typeof part.image_url === 'string'
          ? part.image_url
          : part.image_url && typeof part.image_url === 'object'
            ? part.image_url.url
            : ''
      if (!url || typeof url !== 'string') continue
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
        blocks.push({ type: 'image', source: { type: 'url', url } })
      }
    }
  }
  if (blocks.length === 0) return ''
  if (blocks.length === 1 && blocks[0].type === 'text') return blocks[0].text
  return blocks
}

function openaiToolsToAnthropic(tools) {
  if (!Array.isArray(tools) || !tools.length) return undefined
  const out = []
  for (const tool of tools) {
    if (!tool || typeof tool !== 'object') continue
    const fn =
      tool.type === 'function' && tool.function && typeof tool.function === 'object'
        ? tool.function
        : tool
    const name = typeof fn.name === 'string' ? fn.name.trim() : ''
    if (!name) continue
    out.push({
      name,
      description: typeof fn.description === 'string' ? fn.description : '',
      input_schema:
        fn.parameters && typeof fn.parameters === 'object'
          ? fn.parameters
          : { type: 'object', properties: {} },
    })
  }
  return out.length ? out : undefined
}

function mapToolChoice(raw) {
  if (raw === 'auto' || raw === 'none') return raw
  if (raw === 'required') return { type: 'any' }
  if (raw && typeof raw === 'object' && raw.type === 'function' && raw.function?.name) {
    return { type: 'tool', name: String(raw.function.name).trim() }
  }
  return undefined
}

export function openaiChatBodyToAnthropic(body) {
  const model = typeof body.model === 'string' ? body.model.trim() : ''
  const maxTokensRaw = body.max_tokens ?? body.maxTokens
  const maxTokens =
    typeof maxTokensRaw === 'number' && Number.isFinite(maxTokensRaw)
      ? Math.max(1, Math.floor(maxTokensRaw))
      : 4096

  const systemParts = []
  const messagesIn = Array.isArray(body.messages) ? body.messages : []
  const messagesOut = []
  const pendingTools = []

  const flushToolResults = () => {
    if (!pendingTools.length) return
    messagesOut.push({
      role: 'user',
      content: pendingTools.map((m) => ({
        type: 'tool_result',
        tool_use_id: typeof m.tool_call_id === 'string' ? m.tool_call_id : '',
        content: flattenTextContent(m.content),
      })),
    })
    pendingTools.length = 0
  }

  for (const msg of messagesIn) {
    if (!msg || typeof msg !== 'object') continue
    const role = typeof msg.role === 'string' ? msg.role : ''
    if (role === 'system') {
      flushToolResults()
      const text = flattenTextContent(msg.content).trim()
      if (text) systemParts.push(text)
      continue
    }
    if (role === 'tool') {
      pendingTools.push(msg)
      continue
    }
    flushToolResults()
    if (role === 'assistant') {
      const toolCalls = Array.isArray(msg.tool_calls) ? msg.tool_calls : []
      if (toolCalls.length) {
        const blocks = []
        const text = flattenTextContent(msg.content)
        if (text) blocks.push({ type: 'text', text })
        for (const tc of toolCalls) {
          if (!tc || typeof tc !== 'object') continue
          const fn = tc.function && typeof tc.function === 'object' ? tc.function : {}
          let input = {}
          if (typeof fn.arguments === 'string') {
            try {
              input = JSON.parse(fn.arguments || '{}')
            } catch {
              input = { raw: fn.arguments }
            }
          } else if (fn.arguments && typeof fn.arguments === 'object') {
            input = fn.arguments
          }
          blocks.push({
            type: 'tool_use',
            id: typeof tc.id === 'string' ? tc.id : `tool_${blocks.length}`,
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
  flushToolResults()

  const out = {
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

function stopReasonToFinish(stop) {
  if (stop === 'tool_use') return 'tool_calls'
  if (stop === 'max_tokens') return 'length'
  if (stop === 'end_turn' || stop === 'stop_sequence') return 'stop'
  return typeof stop === 'string' && stop ? stop : 'stop'
}

export function anthropicResponseToOpenAiChat(raw) {
  if (!raw || typeof raw !== 'object') {
    return {
      choices: [{ message: { role: 'assistant', content: '' }, finish_reason: 'stop' }],
    }
  }
  const contentBlocks = Array.isArray(raw.content) ? raw.content : []
  const textParts = []
  const toolCalls = []
  for (const block of contentBlocks) {
    if (!block || typeof block !== 'object') continue
    if (block.type === 'text' && typeof block.text === 'string') {
      textParts.push(block.text)
      continue
    }
    if (block.type === 'tool_use') {
      let args = '{}'
      try {
        args = JSON.stringify(block.input ?? {})
      } catch {
        args = '{}'
      }
      toolCalls.push({
        id: typeof block.id === 'string' ? block.id : `call_${toolCalls.length + 1}`,
        type: 'function',
        function: {
          name: typeof block.name === 'string' ? block.name : '',
          arguments: args,
        },
      })
    }
  }
  const message = {
    role: 'assistant',
    content: textParts.join('') || (toolCalls.length ? null : ''),
  }
  if (toolCalls.length) message.tool_calls = toolCalls
  const usageIn = raw.usage && typeof raw.usage === 'object' ? raw.usage : null
  const prompt = usageIn && typeof usageIn.input_tokens === 'number' ? usageIn.input_tokens : undefined
  const completion =
    usageIn && typeof usageIn.output_tokens === 'number' ? usageIn.output_tokens : undefined
  const out = {
    id: typeof raw.id === 'string' ? raw.id : undefined,
    model: typeof raw.model === 'string' ? raw.model : undefined,
    choices: [
      {
        index: 0,
        message,
        finish_reason: stopReasonToFinish(raw.stop_reason),
      },
    ],
  }
  if (prompt !== undefined || completion !== undefined) {
    out.usage = {
      prompt_tokens: prompt ?? 0,
      completion_tokens: completion ?? 0,
      total_tokens: (prompt ?? 0) + (completion ?? 0),
    }
  }
  return out
}
