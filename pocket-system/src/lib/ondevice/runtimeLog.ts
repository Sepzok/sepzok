/**
 * On-device LLM / speech / memory lifecycle log.
 * Native ring buffer (new APKs) plus a JS session ring so Settings tests
 * still show lines when the installed app does not yet expose recentLogs.
 */
import { t } from '../i18n/runtime.ts'
import { normalizeIssueLevel } from '../diagnostics/issueJournal.ts'
import { canUseOnDeviceMemoryBridge, callOnDeviceMemoryRpc } from './memory.ts'

export type OnDeviceRuntimeLogEntry = {
  ts: number
  kind: string
  level: string
  message: string
}

export type OnDeviceRuntimeNativeStatus = 'ok' | 'unavailable' | 'unsupported' | 'error'

export type OnDeviceRuntimeLogSnapshot = {
  entries: OnDeviceRuntimeLogEntry[]
  native: OnDeviceRuntimeNativeStatus
  nativeError?: string
}

export const ONDEVICE_RUNTIME_LOG_EVENT = 'pocket-ondevice-runtime-log'
export const ONDEVICE_RUNTIME_JS_CAP = 200

export const ONDEVICE_RUNTIME_LOG_KINDS = [
  'llm',
  'asr',
  'tts',
  'engine',
  'memory',
  'speech',
] as const

const LLM_RPC_LOG_METHODS = new Set([
  'load',
  'unload',
  'chat',
  'chatAsync',
  'cancel',
])

const SPEECH_RPC_LOG_METHODS = new Set([
  'load',
  'unload',
  'recognize',
  'speak',
])

let jsEntries: OnDeviceRuntimeLogEntry[] = []

export function parseOnDeviceRuntimeLogs(raw: unknown): OnDeviceRuntimeLogEntry[] {
  if (!Array.isArray(raw)) return []
  const out: OnDeviceRuntimeLogEntry[] = []
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue
    const row = item as Record<string, unknown>
    const message = typeof row.message === 'string' ? row.message.trim() : ''
    if (!message) continue
    const ts = Number(row.ts)
    out.push({
      ts: Number.isFinite(ts) && ts > 0 ? ts : 0,
      kind: typeof row.kind === 'string' && row.kind.trim() ? row.kind.trim() : 'log',
      level: typeof row.level === 'string' && row.level.trim() ? row.level.trim() : 'i',
      message,
    })
  }
  return out
}

export function filterOnDeviceRuntimeLogs(
  entries: OnDeviceRuntimeLogEntry[],
  kinds?: readonly string[],
): OnDeviceRuntimeLogEntry[] {
  if (!kinds || kinds.length === 0) return entries
  const allow = new Set(kinds)
  return entries.filter((e) => allow.has(e.kind))
}

export function formatOnDeviceRuntimeLogLine(entry: OnDeviceRuntimeLogEntry): string {
  const time = formatLogClock(entry.ts)
  const level = normalizeIssueLevel(entry.level, 'info')
  return `${time} ${t(`settings.diagnostics.journal.level.${level}`)} ${entry.kind} ${entry.message}`
}

export function formatOnDeviceRuntimeLogText(entries: OnDeviceRuntimeLogEntry[]): string {
  return entries.map(formatOnDeviceRuntimeLogLine).join('\n')
}

export function mergeOnDeviceRuntimeLogs(
  native: OnDeviceRuntimeLogEntry[],
  js: OnDeviceRuntimeLogEntry[],
): OnDeviceRuntimeLogEntry[] {
  const seen = new Set<string>()
  const out: OnDeviceRuntimeLogEntry[] = []
  for (const entry of [...native, ...js].sort((a, b) => a.ts - b.ts)) {
    const key = `${entry.ts}|${entry.kind}|${entry.level}|${entry.message}`
    if (seen.has(key)) continue
    seen.add(key)
    out.push(entry)
  }
  return out
}

export function appendOnDeviceRuntimeLog(input: {
  kind: string
  message: string
  level?: string
}): OnDeviceRuntimeLogEntry | null {
  const message = input.message.trim()
  if (!message) return null
  const entry: OnDeviceRuntimeLogEntry = {
    ts: Date.now(),
    kind: input.kind.trim() || 'log',
    level: input.level?.trim() || 'i',
    message: message.slice(0, 400),
  }
  jsEntries = [...jsEntries, entry].slice(-ONDEVICE_RUNTIME_JS_CAP)
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(ONDEVICE_RUNTIME_LOG_EVENT, { detail: entry }))
  }
  return entry
}

export function logOnDeviceLlmRpc(
  method: string,
  body: Record<string, unknown>,
  env: { ok: boolean; status: number; body: { error?: string; code?: string } },
  startedAt: number,
): void {
  if (!LLM_RPC_LOG_METHODS.has(method)) return
  const ms = Math.max(0, Date.now() - startedAt)
  const id = typeof body.modelId === 'string' ? body.modelId.trim() : ''
  const images = countMessageImages(body.messages)
  const bits = [`${method}`, env.ok ? 'ok' : 'fail', `${ms}ms`]
  if (id) bits.push(`id=${id}`)
  if (method === 'chat' || method === 'chatAsync') bits.push(`images=${images}`)
  if (!env.ok) {
    if (typeof env.body.code === 'string' && env.body.code) bits.push(env.body.code)
    if (typeof env.body.error === 'string' && env.body.error) bits.push(env.body.error)
  }
  appendOnDeviceRuntimeLog({
    kind: 'llm',
    level: env.ok ? 'i' : 'e',
    message: bits.join(' '),
  })
}

export function logOnDeviceSpeechRpc(
  method: string,
  body: Record<string, unknown>,
  env: { ok: boolean; status: number; body: { error?: string; code?: string } },
  startedAt: number,
): void {
  if (!SPEECH_RPC_LOG_METHODS.has(method)) return
  const packId = typeof body.packId === 'string' ? body.packId.trim() : ''
  const kind = packId.startsWith('speech-tts-') || method === 'speak' ? 'tts' : 'asr'
  const ms = Math.max(0, Date.now() - startedAt)
  const bits = [`${method}`, env.ok ? 'ok' : 'fail', `${ms}ms`]
  if (packId) bits.push(`pack=${packId}`)
  if (!env.ok) {
    if (typeof env.body.code === 'string' && env.body.code) bits.push(env.body.code)
    if (typeof env.body.error === 'string' && env.body.error) bits.push(env.body.error)
  }
  appendOnDeviceRuntimeLog({
    kind,
    level: env.ok ? 'i' : 'e',
    message: bits.join(' '),
  })
}

export function snapshotOnDeviceRuntimeJsLogs(): OnDeviceRuntimeLogEntry[] {
  return [...jsEntries]
}

export function clearOnDeviceRuntimeJsLogs(): void {
  jsEntries = []
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(ONDEVICE_RUNTIME_LOG_EVENT))
  }
}

export function readOnDeviceRuntimeLogs(): OnDeviceRuntimeLogSnapshot {
  const js = snapshotOnDeviceRuntimeJsLogs()
  if (!canUseOnDeviceMemoryBridge()) {
    return { entries: js, native: 'unavailable' }
  }
  const env = callOnDeviceMemoryRpc('recentLogs')
  if (!env.ok) {
    const unsupported = env.status === 400
    return {
      entries: js,
      native: unsupported ? 'unsupported' : 'error',
      nativeError: typeof env.body.error === 'string' ? env.body.error : undefined,
    }
  }
  return {
    entries: mergeOnDeviceRuntimeLogs(parseOnDeviceRuntimeLogs(env.body.logs), js),
    native: 'ok',
  }
}

export function clearOnDeviceRuntimeLogs(): void {
  clearOnDeviceRuntimeJsLogs()
  if (!canUseOnDeviceMemoryBridge()) return
  callOnDeviceMemoryRpc('clearLogs')
}

function countMessageImages(messages: unknown): number {
  if (!Array.isArray(messages)) return 0
  let n = 0
  for (const row of messages) {
    if (!row || typeof row !== 'object') continue
    const content = (row as { content?: unknown }).content
    if (!Array.isArray(content)) continue
    for (const part of content) {
      if (!part || typeof part !== 'object') continue
      const type = (part as { type?: unknown }).type
      if (type === 'image_url' || type === 'image') n += 1
    }
  }
  return n
}

function formatLogClock(ts: number): string {
  if (!ts) return '--:--:--'
  const d = new Date(ts)
  if (Number.isNaN(d.getTime())) return '--:--:--'
  const hh = String(d.getHours()).padStart(2, '0')
  const mm = String(d.getMinutes()).padStart(2, '0')
  const ss = String(d.getSeconds()).padStart(2, '0')
  return `${hh}:${mm}:${ss}`
}
