/**
 * Facade / slot routing log — AI + speech facades lifecycle, backend
 * registration, routing decisions, invoke outcomes and auto-start attempts.
 *
 * Ring buffer (JS session) + window event; key rows mirror into the on-device
 * runtime log panels (Settings → AI shows `llm`, Settings → 语音 shows
 * `asr` / `tts`) and serious routing failures land in 运行记录 so "能力没准备好"
 * 类问题有完整可查的日志。
 */
import { appendOnDeviceRuntimeLog } from '../ondevice/runtimeLog.ts'

export type FacadeLogScope =
  | 'lifecycle'
  | 'backend'
  | 'routing'
  | 'invoke'
  | 'autostart'

export type FacadeLogEntry = {
  ts: number
  level: 'i' | 'w' | 'e'
  scope: FacadeLogScope
  pluginId?: string
  slotId?: string
  message: string
  detail?: string
}

export const FACADE_LOG_EVENT = 'pocket-facade-log'
export const FACADE_LOG_CAP = 400

function slotRuntimeKind(slotId?: string): 'llm' | 'asr' | 'tts' | null {
  if (slotId === 'llm.chat' || slotId === 'chat.reply') return 'llm'
  if (slotId === 'speech.asr') return 'asr'
  if (slotId === 'speech.tts') return 'tts'
  return null
}

function pluginRuntimeKind(pluginId?: string): 'llm' | 'asr' | 'tts' | null {
  if (!pluginId) return null
  if (pluginId.startsWith('speech-tts')) return 'tts'
  if (pluginId.startsWith('speech-asr')) return 'asr'
  if (pluginId.startsWith('llm-') || pluginId.endsWith('-chat-facade')) return 'llm'
  return null
}

export function facadeLogRuntimeKind(input: {
  pluginId?: string
  slotId?: string
}): 'llm' | 'asr' | 'tts' | null {
  return slotRuntimeKind(input.slotId) ?? pluginRuntimeKind(input.pluginId)
}

let entries: FacadeLogEntry[] = []

function notify(): void {
  if (typeof window === 'undefined') return
  window.dispatchEvent(new Event(FACADE_LOG_EVENT))
}

export function appendFacadeLog(input: {
  scope: FacadeLogScope
  message: string
  level?: 'i' | 'w' | 'e'
  pluginId?: string
  slotId?: string
  detail?: string
}): FacadeLogEntry {
  const message = input.message.trim()
  if (!message) {
    return {
      ts: Date.now(),
      level: input.level ?? 'i',
      scope: input.scope,
      message: '',
    }
  }
  const entry: FacadeLogEntry = {
    ts: Date.now(),
    level: input.level ?? 'i',
    scope: input.scope,
    pluginId: input.pluginId?.trim() || undefined,
    slotId: input.slotId?.trim() || undefined,
    message: message.slice(0, 240),
    detail: input.detail?.trim() ? input.detail.trim().slice(0, 600) : undefined,
  }
  entries = [...entries, entry].slice(-FACADE_LOG_CAP)
  mirrorToRuntimeLog(entry)
  notify()
  return entry
}

function mirrorToRuntimeLog(entry: FacadeLogEntry): void {
  const kind = facadeLogRuntimeKind({
    pluginId: entry.pluginId,
    slotId: entry.slotId,
  })
  if (!kind) return
  const bits = [`facade ${entry.scope}`, entry.message]
  if (entry.pluginId) bits.push(`plugin=${entry.pluginId}`)
  appendOnDeviceRuntimeLog({
    kind,
    level: entry.level,
    message: bits.join(' '),
  })
}

export function readFacadeLog(): FacadeLogEntry[] {
  return [...entries]
}

export function clearFacadeLog(): void {
  entries = []
  notify()
}

export function subscribeFacadeLog(listener: () => void): () => void {
  if (typeof window === 'undefined') return () => {}
  window.addEventListener(FACADE_LOG_EVENT, listener)
  return () => window.removeEventListener(FACADE_LOG_EVENT, listener)
}

/** @internal test helper */
export function resetFacadeLogForTests(): void {
  entries = []
}

export function isSlotRouterError(err: unknown): boolean {
  const raw =
    err instanceof Error ? err.message || err.name : String(err ?? '')
  return (
    /host slot unavailable/.test(raw) ||
    /host slot [^:]+: wired provider "[^"]+" is not ready/.test(raw) ||
    /host slot [^:]+: multiple providers/.test(raw)
  )
}

/**
 * Routing failure telemetry: one merged 运行记录 row per failure fingerprint
 * (kind `host`, tag `facade`) so "能力没准备好" shows up in the journal.
 */
export function recordFacadeRoutingFailure(input: {
  slotId: string
  method: string
  reason: 'unavailable' | 'wired_not_ready' | 'multiple'
  wiredId?: string
  candidates?: string[]
  detail?: string
}): Promise<void> {
  const msg = `facade ${input.slotId} ${input.method} ${input.reason}${
    input.wiredId ? ` wired=${input.wiredId}` : ''
  }`
  const detail =
    input.detail ||
    `available: ${input.candidates?.join(', ') || '-'}`
  return import('../diagnostics/issueJournal.ts')
    .then((m) =>
      m.recordIssue({
        kind: 'host',
        level: 'warning',
        message: msg,
        formatted: detail,
        tags: ['facade', input.reason],
      }),
    )
    .then(() => undefined)
    .catch(() => {
      /* journaling must not break the invoke path */
    })
}
