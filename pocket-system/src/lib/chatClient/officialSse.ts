/** Assemble official / OpenAI-compat chat SSE into one completion JSON. */

import {
  recordHttpArgPiece,
  type FileToolHttpArgPiece,
} from '../agent/tools/fileToolShape.ts'

export const OFFICIAL_LLM_SSE_FIRST_BYTE_MS = 90_000
export const OFFICIAL_LLM_SSE_CHUNK_IDLE_MS = 60_000

export function isOfficialSseIdleAbort(err: unknown): boolean {
  return Boolean(
    err &&
      typeof err === 'object' &&
      (err as { pocketOfficialSseIdle?: unknown }).pocketOfficialSseIdle === true,
  )
}

export type OfficialSseHooks = {
  onThinking?: (cumulative: string) => void
  onContent?: (cumulative: string) => void
}

type ToolAcc = {
  id: string
  name: string
  args: string
  pieces: FileToolHttpArgPiece[]
}

export type ToolArgSource = 'delta' | 'snapshot'

function parsePlainObject(raw: string): Record<string, unknown> | null {
  try {
    const value = JSON.parse(raw) as unknown
    if (!value || typeof value !== 'object' || Array.isArray(value)) return null
    return value as Record<string, unknown>
  } catch {
    return null
  }
}

function jsonDeepEqual(left: unknown, right: unknown): boolean {
  return JSON.stringify(left) === JSON.stringify(right)
}

function isStrictObjectSuperset(
  current: Record<string, unknown>,
  later: Record<string, unknown>,
): boolean {
  const currentKeys = Object.keys(current)
  const laterKeys = Object.keys(later)
  if (laterKeys.length <= currentKeys.length) return false
  return currentKeys.every(
    (key) => key in later && jsonDeepEqual(current[key], later[key]),
  )
}

function applyArgumentSnapshot(current: string, laterText: string): string {
  if (!current) return laterText
  const currentObj = parsePlainObject(current)
  const laterObj = parsePlainObject(laterText)
  if (!currentObj || !laterObj) return current
  if (!isStrictObjectSuperset(currentObj, laterObj)) return current
  return JSON.stringify(laterObj)
}

/** Delta strings concatenate. Objects and finish-message strings are snapshots. */
export function mergeToolArguments(
  current: string,
  piece: unknown,
  source: ToolArgSource,
): string {
  if (typeof piece === 'string') {
    if (source === 'delta') return current + piece
    return applyArgumentSnapshot(current, piece)
  }
  if (piece && typeof piece === 'object') {
    return applyArgumentSnapshot(current, JSON.stringify(piece))
  }
  return current
}

function appendToolArguments(
  current: string,
  piece: unknown,
  pieces: FileToolHttpArgPiece[],
  source: ToolArgSource,
): string {
  recordHttpArgPiece(pieces, piece)
  return mergeToolArguments(current, piece, source)
}

export type OfficialSseAssembler = {
  ingestDataJson: (obj: unknown) => void
  ingestSseChunk: (chunk: string) => void
  finish: () => Record<string, unknown>
  gotData: () => boolean
}

function thinkingFromDelta(delta: Record<string, unknown>): string {
  for (const key of ['reasoning_content', 'reasoning', 'thinking'] as const) {
    const v = delta[key]
    if (typeof v === 'string' && v) return v
  }
  return ''
}

export function createOfficialSseAssembler(
  hooks?: OfficialSseHooks,
): OfficialSseAssembler {
  const tools = new Map<number, ToolAcc>()
  let content = ''
  let thinking = ''
  let finishReason: string | null = null
  let role = 'assistant'
  let usage: unknown
  let id: string | undefined
  let model: string | undefined
  let sawData = false
  let sseCarry = ''

  function applyPayload(
    payload: Record<string, unknown>,
    argSource: ToolArgSource,
  ): void {
    if (typeof payload.role === 'string' && payload.role) role = payload.role
    if (typeof payload.content === 'string' && payload.content) {
      content += payload.content
      hooks?.onContent?.(content)
    }
    const thinkBit = thinkingFromDelta(payload)
    if (thinkBit) {
      thinking += thinkBit
      hooks?.onThinking?.(thinking)
    }
    const calls = payload.tool_calls
    if (Array.isArray(calls)) {
      for (const raw of calls) {
        if (!raw || typeof raw !== 'object') continue
        const tc = raw as {
          index?: number
          id?: string
          function?: { name?: string; arguments?: unknown }
        }
        const idx = Number.isFinite(tc.index) ? Number(tc.index) : 0
        const cur = tools.get(idx) || { id: '', name: '', args: '', pieces: [] }
        if (tc.id) cur.id = String(tc.id)
        if (tc.function?.name) {
          if (argSource === 'delta') cur.name += tc.function.name
          else if (!cur.name) cur.name = String(tc.function.name)
        }
        if (tc.function && 'arguments' in tc.function) {
          cur.args = appendToolArguments(
            cur.args,
            tc.function.arguments,
            cur.pieces,
            argSource,
          )
        }
        tools.set(idx, cur)
      }
    }
    const legacy = payload.function_call
    if (legacy && typeof legacy === 'object' && !tools.size) {
      const fc = legacy as { name?: string; arguments?: unknown }
      const cur = tools.get(0) || {
        id: 'call_legacy_function',
        name: '',
        args: '',
        pieces: [],
      }
      if (fc.name) {
        if (argSource === 'delta') cur.name += fc.name
        else if (!cur.name) cur.name = String(fc.name)
      }
      if ('arguments' in fc) {
        cur.args = appendToolArguments(cur.args, fc.arguments, cur.pieces, argSource)
      }
      tools.set(0, cur)
    }
  }

  function ingestDataJson(obj: unknown): void {
    if (!obj || typeof obj !== 'object') return
    sawData = true
    const row = obj as Record<string, unknown>
    if (row.usage) usage = row.usage
    if (typeof row.id === 'string') id = row.id
    if (typeof row.model === 'string') model = row.model
    const choice = Array.isArray(row.choices) ? row.choices[0] : null
    if (!choice || typeof choice !== 'object') return
    const c = choice as Record<string, unknown>
    if (typeof c.finish_reason === 'string') finishReason = c.finish_reason
    if (c.delta && typeof c.delta === 'object') {
      applyPayload(c.delta as Record<string, unknown>, 'delta')
    } else if (c.message && typeof c.message === 'object') {
      applyPayload(c.message as Record<string, unknown>, 'snapshot')
    }
  }

  function ingestSseChunk(chunk: string): void {
    sseCarry += chunk
    const parts = sseCarry.split('\n')
    sseCarry = parts.pop() || ''
    for (const line of parts) {
      const trimmed = line.trim()
      if (!trimmed.startsWith('data:')) continue
      const payload = trimmed.slice(5).trim()
      if (!payload || payload === '[DONE]') continue
      try {
        ingestDataJson(JSON.parse(payload))
      } catch {
        /* partial JSON */
      }
    }
  }

  function finish(): Record<string, unknown> {
    if (sseCarry.trim()) ingestSseChunk('\n')
    const toolCalls = [...tools.entries()]
      .sort((a, b) => a[0] - b[0])
      .map(([idx, tc], i) => ({
        id: tc.id || `call_${idx + 1 || i + 1}`,
        type: 'function',
        function: {
          name: tc.name,
          arguments: tc.args || '{}',
        },
        ...(tc.pieces.length ? { httpArgPieces: tc.pieces } : {}),
      }))
    const message: Record<string, unknown> = {
      role,
      content: content || null,
    }
    if (toolCalls.length) message.tool_calls = toolCalls
    if (thinking.trim()) message.reasoning_content = thinking
    const out: Record<string, unknown> = {
      choices: [
        {
          message,
          finish_reason: finishReason,
        },
      ],
    }
    if (id) out.id = id
    if (model) out.model = model
    if (usage) out.usage = usage
    return out
  }

  return {
    ingestDataJson,
    ingestSseChunk,
    finish,
    gotData: () => sawData,
  }
}

export async function readOfficialLlmSse(
  body: ReadableStream<Uint8Array>,
  options: {
    signal?: AbortSignal
    firstByteMs?: number
    chunkIdleMs?: number
    onThinking?: (cumulative: string) => void
    onContent?: (cumulative: string) => void
  } = {},
): Promise<string> {
  const firstByteMs = options.firstByteMs ?? OFFICIAL_LLM_SSE_FIRST_BYTE_MS
  const chunkIdleMs = options.chunkIdleMs ?? OFFICIAL_LLM_SSE_CHUNK_IDLE_MS
  const assembler = createOfficialSseAssembler({
    onThinking: options.onThinking,
    onContent: options.onContent,
  })
  const reader = body.getReader()
  const decoder = new TextDecoder()
  let raw = ''
  let gotFirst = false
  let idleTimer: ReturnType<typeof setTimeout> | undefined
  const idle = new AbortController()
  const bumpIdle = () => {
    if (idleTimer) clearTimeout(idleTimer)
    idleTimer = setTimeout(
      () => idle.abort(),
      gotFirst ? chunkIdleMs : firstByteMs,
    )
  }
  const cancelRead = () => {
    void reader.cancel().catch(() => {})
  }
  const onUserAbort = () => {
    idle.abort()
    cancelRead()
  }
  options.signal?.addEventListener('abort', onUserAbort)
  idle.signal.addEventListener('abort', cancelRead)
  bumpIdle()
  try {
    if (options.signal?.aborted) throw new DOMException('Aborted', 'AbortError')
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      gotFirst = true
      bumpIdle()
      const piece = decoder.decode(value, { stream: true })
      raw += piece
      assembler.ingestSseChunk(piece)
    }
    const tail = decoder.decode()
    if (tail) {
      raw += tail
      assembler.ingestSseChunk(tail)
    }
  } finally {
    if (idleTimer) clearTimeout(idleTimer)
    options.signal?.removeEventListener('abort', onUserAbort)
    idle.signal.removeEventListener('abort', cancelRead)
  }
  if (idle.signal.aborted && !options.signal?.aborted) {
    throw Object.assign(new DOMException('Aborted', 'AbortError'), {
      pocketOfficialSseIdle: true,
    })
  }
  if (options.signal?.aborted) {
    throw new DOMException('Aborted', 'AbortError')
  }
  if (!assembler.gotData()) {
    const trimmed = raw.trim()
    if (trimmed.startsWith('{')) {
      try {
        assembler.ingestDataJson(JSON.parse(trimmed))
      } catch {
        /* keep empty assemble */
      }
    }
  }
  return JSON.stringify(assembler.finish())
}
