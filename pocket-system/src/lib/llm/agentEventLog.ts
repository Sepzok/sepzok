/**
 * Append-only Studio LLM event sidecar. Loop hooks this in a later wave.
 * Retention: events → calls → session (one-way). At most 3 sidecars.
 */
import {
  hostStorageGet,
  hostStorageRemove,
  hostStorageSet,
} from '../hostStorage.ts'

export const LLM_TRACE_STORAGE_KEY = 'sepzok.dev.llmTrace'
export const LLM_TRACE_KEEP = 3
export const LLM_TRACE_GROOM_DEBOUNCE_MS = 2000

export type AgentEventKind =
  | 'run_start'
  | 'compact'
  | 'llm_request'
  | 'llm_response'
  | 'llm_error'
  | 'tool_call'
  | 'tool_result'
  | 'fold_summary'
  | 'payload_shrink'
  | 'abort'
  | 'redirect'
  | 'live_inject'
  | 'job_start'
  | 'job_done'

export type LlmTraceDetailLevel = 'events' | 'calls' | 'session'

export type AgentEvent = {
  seq: number
  kind: AgentEventKind
  at: number
  payload: Record<string, unknown>
}

export type LlmCallProjection = {
  seq: number
  at: number
  kind: 'llm_request' | 'llm_response' | 'llm_error' | 'tool_result'
  payload: Record<string, unknown>
}

export type LlmTraceSidecar = {
  sessionId: string
  detailLevel: Exclude<LlmTraceDetailLevel, 'session'>
  updatedAt: number
  nextSeq: number
  prefix?: unknown
  prefixHash?: string
  events: AgentEvent[]
}

export type LlmTraceStore = {
  get(sessionId: string): Promise<LlmTraceSidecar | null>
  put(sidecar: LlmTraceSidecar): Promise<void>
  delete(sessionId: string): Promise<void>
  list(): Promise<LlmTraceSidecar[]>
}

const LLM_CALL_KINDS = new Set<AgentEventKind>([
  'llm_request',
  'llm_response',
  'llm_error',
])

const listeners = new Set<() => void>()
let testStore: LlmTraceStore | null = null

function notify(): void {
  for (const fn of listeners) {
    try {
      fn()
    } catch {
      /* ignore */
    }
  }
}

export function subscribeLlmTrace(fn: () => void): () => void {
  listeners.add(fn)
  return () => {
    listeners.delete(fn)
  }
}

/** Default on. Only explicit `0` disables. */
export function isLlmTraceEnabled(): boolean {
  try {
    return hostStorageGet(LLM_TRACE_STORAGE_KEY) !== '0'
  } catch {
    return true
  }
}

export function setLlmTraceEnabled(on: boolean): void {
  try {
    if (on) hostStorageRemove(LLM_TRACE_STORAGE_KEY)
    else hostStorageSet(LLM_TRACE_STORAGE_KEY, '0')
  } catch {
    /* ignore */
  }
  notify()
  if (!on) void collapseAllToSession()
}

let writeChain: Promise<void> = Promise.resolve()

function serializeLog<T>(fn: () => Promise<T>): Promise<T> {
  const run = writeChain.then(fn, fn)
  writeChain = run.then(
    () => undefined,
    () => undefined,
  )
  return run
}

export function installLlmTraceStoreForTests(store: LlmTraceStore | null): void {
  testStore = store
  writeChain = Promise.resolve()
}

export function hashTracePrefix(value: unknown): string {
  const text = JSON.stringify(value) ?? ''
  let h = 2166136261
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return (h >>> 0).toString(16)
}

export function redactTraceImages(value: unknown): unknown {
  if (typeof value === 'string') {
    return value.startsWith('data:image/') ? '[image]' : value
  }
  if (Array.isArray(value)) return value.map(redactTraceImages)
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {}
    for (const [key, item] of Object.entries(value)) {
      out[key] = redactTraceImages(item)
    }
    return out
  }
  return value
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}

export function extractSystemPrefix(messages: unknown[]): unknown[] {
  const prefix: unknown[] = []
  for (const row of messages) {
    if (!isRecord(row) || row.role !== 'system') break
    prefix.push(row)
  }
  return prefix
}

export function foldLlmRequestPayload(
  messages: unknown[],
  existing?: { prefix?: unknown; prefixHash?: string },
): {
  prefix?: unknown
  prefixHash?: string
  payload: Record<string, unknown>
} {
  const folded = redactTraceImages(messages) as unknown[]
  const prefix = extractSystemPrefix(Array.isArray(folded) ? folded : [])
  const prefixHash = prefix.length ? hashTracePrefix(prefix) : undefined
  const reused = Boolean(prefixHash && existing?.prefixHash === prefixHash)
  const rest =
    prefix.length && Array.isArray(folded) ? folded.slice(prefix.length) : folded
  return {
    prefix: reused ? existing?.prefix : prefix.length ? prefix : undefined,
    prefixHash: reused ? existing?.prefixHash : prefixHash,
    payload: {
      messages: rest,
      ...(prefixHash ? { prefixHash } : {}),
      ...(reused ? { reusedPrefix: true } : {}),
    },
  }
}

type MetaLine = {
  type: 'meta'
  sessionId: string
  detailLevel: Exclude<LlmTraceDetailLevel, 'session'>
  updatedAt: number
  nextSeq: number
  prefix?: unknown
  prefixHash?: string
}

export function encodeLlmTraceSidecar(sidecar: LlmTraceSidecar): string {
  const meta: MetaLine = {
    type: 'meta',
    sessionId: sidecar.sessionId,
    detailLevel: sidecar.detailLevel,
    updatedAt: sidecar.updatedAt,
    nextSeq: sidecar.nextSeq,
    ...(sidecar.prefix !== undefined ? { prefix: sidecar.prefix } : {}),
    ...(sidecar.prefixHash ? { prefixHash: sidecar.prefixHash } : {}),
  }
  const lines = [JSON.stringify(meta)]
  for (const event of sidecar.events) lines.push(JSON.stringify(event))
  return `${lines.join('\n')}\n`
}

export function decodeLlmTraceSidecar(
  sessionId: string,
  text: string,
): LlmTraceSidecar | null {
  const lines = text.split('\n').map((row) => row.trim()).filter(Boolean)
  if (!lines.length) return null
  let meta: MetaLine | null = null
  const events: AgentEvent[] = []
  for (const line of lines) {
    let parsed: unknown
    try {
      parsed = JSON.parse(line)
    } catch {
      continue
    }
    if (!isRecord(parsed)) continue
    if (parsed.type === 'meta') {
      meta = parsed as MetaLine
      continue
    }
    if (
      typeof parsed.seq === 'number' &&
      typeof parsed.kind === 'string' &&
      typeof parsed.at === 'number' &&
      isRecord(parsed.payload)
    ) {
      events.push(parsed as AgentEvent)
    }
  }
  if (!meta || (meta.detailLevel !== 'events' && meta.detailLevel !== 'calls')) {
    return null
  }
  return {
    sessionId: meta.sessionId || sessionId,
    detailLevel: meta.detailLevel,
    updatedAt: meta.updatedAt,
    nextSeq: meta.nextSeq || events.length,
    prefix: meta.prefix,
    prefixHash: meta.prefixHash,
    events,
  }
}

export function isWireFileToolResult(event: Pick<AgentEvent, 'kind' | 'payload'>): boolean {
  return (
    event.kind === 'tool_result' &&
    (typeof event.payload.wireArguments === 'string' ||
      Array.isArray(event.payload.httpArgPieces))
  )
}

export function projectCalls(sidecar: LlmTraceSidecar): {
  prefix?: unknown
  prefixHash?: string
  calls: LlmCallProjection[]
} {
  const calls: LlmCallProjection[] = []
  for (const event of sidecar.events) {
    if (!LLM_CALL_KINDS.has(event.kind) && !isWireFileToolResult(event)) continue
    calls.push({
      seq: event.seq,
      at: event.at,
      kind: event.kind as LlmCallProjection['kind'],
      payload: event.payload,
    })
  }
  return {
    prefix: sidecar.prefix,
    prefixHash: sidecar.prefixHash,
    calls,
  }
}

function collapseSidecarToCalls(sidecar: LlmTraceSidecar): LlmTraceSidecar {
  const { calls, prefix, prefixHash } = projectCalls(sidecar)
  return {
    sessionId: sidecar.sessionId,
    detailLevel: 'calls',
    updatedAt: Date.now(),
    nextSeq: sidecar.nextSeq,
    prefix,
    prefixHash,
    events: calls.map((call) => ({
      seq: call.seq,
      kind: call.kind,
      at: call.at,
      payload: call.payload,
    })),
  }
}

async function defaultStore(): Promise<LlmTraceStore> {
  if (testStore) return testStore
  const { durableTreeIfReady } = await import('../durableStore/runtime.ts')
  const tree = await durableTreeIfReady(true)
  if (tree) {
    return {
      async get(sessionId) {
        const text = await tree.getLlmTrace(sessionId)
        return text ? decodeLlmTraceSidecar(sessionId, text) : null
      },
      async put(sidecar) {
        await tree.putLlmTrace(sidecar.sessionId, encodeLlmTraceSidecar(sidecar))
      },
      async delete(sessionId) {
        await tree.deleteLlmTrace(sessionId)
      },
      async list() {
        const rows = await tree.listLlmTraces()
        const out: LlmTraceSidecar[] = []
        for (const row of rows) {
          const parsed = decodeLlmTraceSidecar(row.sessionId, row.text)
          if (parsed) out.push(parsed)
        }
        return out
      },
    }
  }
  const { getPocketDb } = await import('../db.ts')
  const db = await getPocketDb()
  return {
    async get(sessionId) {
      if (!db.objectStoreNames.contains('llmTraces')) return null
      const row = await db.get('llmTraces', sessionId)
      return row?.text ? decodeLlmTraceSidecar(sessionId, row.text) : null
    },
    async put(sidecar) {
      if (!db.objectStoreNames.contains('llmTraces')) return
      await db.put('llmTraces', {
        sessionId: sidecar.sessionId,
        text: encodeLlmTraceSidecar(sidecar),
        updatedAt: sidecar.updatedAt,
      })
    },
    async delete(sessionId) {
      if (!db.objectStoreNames.contains('llmTraces')) return
      await db.delete('llmTraces', sessionId)
    },
    async list() {
      if (!db.objectStoreNames.contains('llmTraces')) return []
      const rows = await db.getAll('llmTraces')
      const out: LlmTraceSidecar[] = []
      for (const row of rows) {
        const parsed = decodeLlmTraceSidecar(row.sessionId, row.text)
        if (parsed) out.push(parsed)
      }
      return out
    },
  }
}

export async function readLlmTrace(
  sessionId: string,
): Promise<LlmTraceSidecar | null> {
  const id = sessionId.trim()
  if (!id) return null
  const store = await defaultStore()
  return store.get(id)
}

/** First existing sidecar among aliases. Keep-3 files live under harness ids, not `live:appId`. */
export async function readLlmTraceForInspector(
  candidateIds: readonly string[],
): Promise<LlmTraceSidecar | null> {
  const seen = new Set<string>()
  for (const raw of candidateIds) {
    const id = raw.trim()
    if (!id || seen.has(id)) continue
    seen.add(id)
    const row = await readLlmTrace(id)
    if (row) return row
  }
  return null
}

export async function deleteLlmTraceSidecar(sessionId: string): Promise<void> {
  const id = sessionId.trim()
  if (!id) return
  await serializeLog(async () => {
    const store = await defaultStore()
    await store.delete(id)
  })
}

export async function collapseLlmTrace(
  sessionId: string,
  to: 'calls' | 'session',
): Promise<LlmTraceDetailLevel> {
  return serializeLog(async () => {
    const store = await defaultStore()
    const current = await store.get(sessionId)
    if (!current) return 'session'
    if (to === 'session') {
      await store.delete(sessionId)
      return 'session'
    }
    if (current.detailLevel === 'calls') return 'calls'
    await store.put(collapseSidecarToCalls(current))
    return 'calls'
  })
}

async function groomOneLayerUnlocked(store: LlmTraceStore): Promise<boolean> {
  const rows = await store.list()
  if (rows.length <= LLM_TRACE_KEEP) return false
  const oldestEvents = [...rows]
    .filter((row) => row.detailLevel === 'events')
    .sort((a, b) => a.updatedAt - b.updatedAt)[0]
  if (oldestEvents) {
    await store.put(collapseSidecarToCalls(oldestEvents))
    return true
  }
  const oldestCalls = [...rows]
    .filter((row) => row.detailLevel === 'calls')
    .sort((a, b) => a.updatedAt - b.updatedAt)[0]
  if (!oldestCalls) return false
  await store.delete(oldestCalls.sessionId)
  return true
}

async function groomUnlocked(store: LlmTraceStore): Promise<void> {
  while (await groomOneLayerUnlocked(store)) {
    /* one sidecar per pass */
  }
}

export async function groomLlmTraces(): Promise<void> {
  await serializeLog(async () => {
    await groomUnlocked(await defaultStore())
  })
}

let groomTimer: ReturnType<typeof setTimeout> | null = null

export function scheduleGroomLlmTraces(): void {
  if (groomTimer != null) return
  groomTimer = setTimeout(() => {
    groomTimer = null
    void serializeLog(async () => {
      const more = await groomOneLayerUnlocked(await defaultStore())
      if (more) scheduleGroomLlmTraces()
    }).catch(() => {})
  }, LLM_TRACE_GROOM_DEBOUNCE_MS)
}

export function resetGroomLlmTracesScheduleForTests(): void {
  if (groomTimer != null) {
    clearTimeout(groomTimer)
    groomTimer = null
  }
}

async function collapseAllToSession(): Promise<void> {
  await serializeLog(async () => {
    const store = await defaultStore()
    const rows = await store.list()
    for (const row of rows) await store.delete(row.sessionId)
  })
}

async function appendAgentEventUnlocked(
  id: string,
  kind: AgentEventKind,
  payload: Record<string, unknown>,
  at: number,
): Promise<AgentEvent | null> {
  if (!isLlmTraceEnabled()) return null
  const store = await defaultStore()
  let sidecar = await store.get(id)
  if (!sidecar) {
    sidecar = {
      sessionId: id,
      detailLevel: 'events',
      updatedAt: at,
      nextSeq: 0,
      events: [],
    }
  }
  if (
    sidecar.detailLevel === 'calls' &&
    !LLM_CALL_KINDS.has(kind) &&
    !(
      kind === 'tool_result' &&
      (typeof payload.wireArguments === 'string' ||
        Array.isArray(payload.httpArgPieces))
    )
  ) {
    return null
  }

  let nextPayload = redactTraceImages(payload) as Record<string, unknown>
  if (kind === 'llm_request' && Array.isArray(payload.messages)) {
    const folded = foldLlmRequestPayload(payload.messages, sidecar)
    if (folded.prefix !== undefined) sidecar.prefix = folded.prefix
    if (folded.prefixHash) sidecar.prefixHash = folded.prefixHash
    nextPayload = { ...nextPayload, ...folded.payload }
  }

  const event: AgentEvent = {
    seq: sidecar.nextSeq,
    kind,
    at,
    payload: nextPayload,
  }
  sidecar.events.push(event)
  sidecar.nextSeq += 1
  sidecar.updatedAt = at
  await store.put(sidecar)
  scheduleGroomLlmTraces()
  return event
}

export async function appendAgentEvent(
  sessionId: string,
  kind: AgentEventKind,
  payload: Record<string, unknown> = {},
  at = Date.now(),
): Promise<AgentEvent | null> {
  const id = sessionId.trim()
  if (!id) return null
  try {
    return await serializeLog(() => appendAgentEventUnlocked(id, kind, payload, at))
  } catch {
    return null
  }
}

export function capLlmTraceForFeedback(
  sidecar: LlmTraceSidecar,
  serialize: (next: {
    detailLevel: Exclude<LlmTraceDetailLevel, 'session'>
    prefix?: unknown
    prefixHash?: string
    calls: LlmCallProjection[]
    events?: AgentEvent[]
  }) => string,
  maxBytes: number,
): {
  detailLevel: Exclude<LlmTraceDetailLevel, 'session'>
  prefix?: unknown
  prefixHash?: string
  calls: LlmCallProjection[]
  events?: AgentEvent[]
} {
  const projected = projectCalls(sidecar)
  const pack = (level: Exclude<LlmTraceDetailLevel, 'session'>, calls: LlmCallProjection[]) => ({
    detailLevel: level,
    prefix: projected.prefix,
    prefixHash: projected.prefixHash,
    calls,
    ...(level === 'events' ? { events: sidecar.events } : {}),
  })
  let level: Exclude<LlmTraceDetailLevel, 'session'> = sidecar.detailLevel
  let calls = projected.calls
  if (
    level === 'events' &&
    new TextEncoder().encode(serialize(pack('events', calls))).length > maxBytes
  ) {
    level = 'calls'
  }
  while (
    calls.length > 0 &&
    new TextEncoder().encode(serialize(pack(level, calls))).length > maxBytes
  ) {
    calls = calls.slice(1)
  }
  return pack(level, calls)
}

export { collapseAllToSession as collapseAllLlmTracesToSession }
