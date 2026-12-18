/** Compact tool prompt + parse Qwen-style tool calls for on-device Studio. */

export type OnDeviceToolDef = {
  name: string
  description?: string
}

export type ParsedOnDeviceToolCall = {
  id: string
  type: 'function'
  function: { name: string; arguments: string }
}

export function compactToolsFromBody(tools: unknown): OnDeviceToolDef[] {
  if (!Array.isArray(tools)) return []
  const out: OnDeviceToolDef[] = []
  for (const raw of tools) {
    if (!raw || typeof raw !== 'object') continue
    const row = raw as Record<string, unknown>
    const fn =
      row.function && typeof row.function === 'object'
        ? (row.function as Record<string, unknown>)
        : row
    const name = typeof fn.name === 'string' ? fn.name.trim() : ''
    if (!name) continue
    const description =
      typeof fn.description === 'string' ? fn.description.trim().slice(0, 160) : ''
    out.push({ name, description })
  }
  return out
}

export function toolsPromptBlock(tools: OnDeviceToolDef[]): string {
  if (!tools.length) return ''
  const lines = tools.map((t) =>
    t.description ? `- ${t.name}: ${t.description}` : `- ${t.name}`,
  )
  return [
    'Call a tool with one JSON object. Put the tool name in "name":',
    '<tool_call>',
    '{"name":"list_files","arguments":{"path":"."}}',
    '</tool_call>',
    'Tools:',
    ...lines,
  ].join('\n')
}

/** Page studio may send a dedicated block; empty string skips inject. */
export function resolveOnDeviceToolsPrompt(
  body: Record<string, unknown>,
  toolDefs: OnDeviceToolDef[],
): string {
  if (typeof body.onDeviceToolsPrompt === 'string') {
    return body.onDeviceToolsPrompt
  }
  return toolsPromptBlock(toolDefs)
}

/** Insert tools block before the last user turn (stable prefix). */
export function insertToolsBeforeLastUser<T extends { role?: string; content?: unknown }>(
  messages: T[],
  block: string,
): T[] {
  if (!block.trim()) return messages
  const next = messages.map((m) => ({ ...m }))
  for (let i = next.length - 1; i >= 0; i--) {
    if (next[i]?.role === 'user') {
      const cur = next[i]!
      next[i] = {
        ...cur,
        content: appendTextContent(cur.content, block),
      }
      return next
    }
  }
  next.push({ role: 'user', content: block } as T)
  return next
}

function appendTextContent(content: unknown, extra: string): unknown {
  if (typeof content === 'string') {
    return content ? `${content}\n\n${extra}` : extra
  }
  if (Array.isArray(content)) {
    return [...content, { type: 'text', text: extra }]
  }
  return extra
}

export function parseOnDeviceToolCalls(text: string): ParsedOnDeviceToolCall[] {
  const src = text.trim()
  if (!src) return []
  const xml = parseMinicpmXmlToolCalls(src)
  if (xml.length) return xml
  const out: ParsedOnDeviceToolCall[] = []
  const blockRe = /<tool_call>([\s\S]*?)<\/tool_call>/gi
  let match: RegExpExecArray | null
  let n = 0
  while ((match = blockRe.exec(src))) {
    const inner = match[1]!.trim()
    const parsed = parseOneToolInner(inner)
    if (!parsed) continue
    n += 1
    out.push({
      id: `od_tool_${n}`,
      type: 'function',
      function: parsed,
    })
  }
  return out
}

const MINICPM_FN_RE = /<function\s+name="([A-Za-z0-9_.-]+)"\s*>([\s\S]*?)<\/function>/gi
const MINICPM_PARAM_RE =
  /<param\s+name="([A-Za-z0-9_.-]+)"\s*>(?:<!\[CDATA\[([\s\S]*?)\]\]>|([\s\S]*?))<\/param>/gi

export function parseMinicpmXmlToolCalls(text: string): ParsedOnDeviceToolCall[] {
  const src = text.trim()
  if (!src) return []
  const out: ParsedOnDeviceToolCall[] = []
  const fnRe = new RegExp(MINICPM_FN_RE.source, 'gi')
  let match: RegExpExecArray | null
  let n = 0
  while ((match = fnRe.exec(src))) {
    const name = match[1]!.trim()
    if (!isUsableToolName(name)) continue
    const args: Record<string, string> = {}
    const paramRe = new RegExp(MINICPM_PARAM_RE.source, 'gi')
    let param: RegExpExecArray | null
    while ((param = paramRe.exec(match[2] || ''))) {
      const key = param[1]!.trim()
      if (!key) continue
      args[key] = (param[2] ?? param[3] ?? '').trim()
    }
    n += 1
    out.push({
      id: `od_tool_${n}`,
      type: 'function',
      function: { name, arguments: JSON.stringify(args) },
    })
  }
  return out
}

/** Prompt used to say `name` as a placeholder; 4B copies it as the tool id. */
const PLACEHOLDER_TOOL_NAME = 'name'

function isUsableToolName(name: string): boolean {
  return Boolean(name) && name !== PLACEHOLDER_TOOL_NAME
}

function argsFromRecord(obj: Record<string, unknown>): string {
  if (obj.arguments != null) {
    return typeof obj.arguments === 'string'
      ? obj.arguments
      : JSON.stringify(obj.arguments)
  }
  if (obj.parameters != null) {
    return typeof obj.parameters === 'string'
      ? obj.parameters
      : JSON.stringify(obj.parameters)
  }
  const rest: Record<string, unknown> = { ...obj }
  delete rest.name
  return Object.keys(rest).length ? JSON.stringify(rest) : '{}'
}

function tryParseJsonRecord(text: string): Record<string, unknown> | null {
  const trimmed = text.trim()
  if (!trimmed) return null
  const candidates = trimmed.startsWith('{') ? [trimmed] : [trimmed, `{${trimmed}}`]
  for (const cand of candidates) {
    try {
      const obj = JSON.parse(cand) as unknown
      if (obj && typeof obj === 'object' && !Array.isArray(obj)) {
        return obj as Record<string, unknown>
      }
    } catch {
      /* try next */
    }
  }
  return null
}

function namedFieldFromText(inner: string): string {
  const quoted = inner.match(/["']name["']\s*:\s*["']([A-Za-z0-9_.-]+)["']/)
  if (quoted?.[1] && isUsableToolName(quoted[1].trim())) return quoted[1].trim()
  const bare = inner.match(/(?:^|[{,\s])name\s*:\s*["']([A-Za-z0-9_.-]+)["']/)
  if (bare?.[1] && isUsableToolName(bare[1].trim())) return bare[1].trim()
  return ''
}

function fenceBody(inner: string): string {
  return inner.match(/```(?:json)?\s*([\s\S]*?)```/i)?.[1]?.trim() || ''
}

function argsFromFenceOrEmpty(inner: string): string {
  const body = fenceBody(inner)
  if (!body) return '{}'
  try {
    return JSON.stringify(JSON.parse(body))
  } catch {
    return body
  }
}

function parseOneToolInner(
  inner: string,
): { name: string; arguments: string } | null {
  const jsonish = tryParseJsonRecord(inner)
  if (jsonish) {
    const name = typeof jsonish.name === 'string' ? jsonish.name.trim() : ''
    if (isUsableToolName(name)) return { name, arguments: argsFromRecord(jsonish) }
  }

  const token = inner.match(/^([A-Za-z0-9_.-]+)/)?.[1]?.trim() || ''
  if (isUsableToolName(token)) {
    return { name: token, arguments: argsFromFenceOrEmpty(inner) }
  }

  const fromField = namedFieldFromText(inner)
  if (fromField) {
    const fenced = fenceBody(inner)
    const fenceObj = fenced ? tryParseJsonRecord(fenced) : null
    if (fenceObj) {
      const fenceName =
        typeof fenceObj.name === 'string' ? fenceObj.name.trim() : ''
      const args =
        fenceName === fromField
          ? argsFromRecord(fenceObj)
          : JSON.stringify(fenceObj)
      return { name: fromField, arguments: args }
    }
    if (jsonish) return { name: fromField, arguments: argsFromRecord(jsonish) }
    return { name: fromField, arguments: argsFromFenceOrEmpty(inner) }
  }

  const fenced = fenceBody(inner)
  const fenceObj = fenced ? tryParseJsonRecord(fenced) : null
  const fenceName =
    typeof fenceObj?.name === 'string' ? fenceObj.name.trim() : ''
  if (fenceObj && isUsableToolName(fenceName)) {
    return { name: fenceName, arguments: argsFromRecord(fenceObj) }
  }
  return null
}

export function onDeviceChatResponseJson(
  text: string,
  toolCalls: ParsedOnDeviceToolCall[],
  usage?: { completionTokens: number; completionMs: number },
): string {
  const usageJson =
    usage && usage.completionTokens > 0
      ? {
          completion_tokens: usage.completionTokens,
          completion_ms: usage.completionMs,
        }
      : undefined
  if (toolCalls.length) {
    return JSON.stringify({
      choices: [
        {
          message: {
            role: 'assistant',
            content: '',
            tool_calls: toolCalls,
          },
          finish_reason: 'tool_calls',
        },
      ],
      ...(usageJson ? { usage: usageJson } : {}),
    })
  }
  return JSON.stringify({
    choices: [
      {
        message: { role: 'assistant', content: text },
        finish_reason: 'stop',
      },
    ],
    ...(usageJson ? { usage: usageJson } : {}),
  })
}
