import { isNativeShell } from '../a2hs.ts'
import { recordIssue } from '../diagnostics/issueJournal.ts'
import { hostRuntimeProbe, reportShellDebug } from '../diagnostics/shellDebug.ts'
import type { AgentEvent } from '../agent/kernel/types.ts'

export const STUDIO_HEAP_COMPACT_KIND = 'studio_heap_compact' as const
export const WEBVIEW_ENCODE_HEAP_SAMPLE_MIN_BYTES = 256 * 1024

export type StudioHeapSampleGate =
  | 'run_start'
  | 'before_llm'
  | 'after_tool'
  | 'after_encode'
  | 'compact'
  | 'trim'

export type StudioHeapCompactFields = {
  used?: number
  max?: number
  avail?: number
  trimLevel?: number
  released?: string[]
  hotCopies?: number
  runId?: string
  appId?: string
  reason?: string
  gate?: StudioHeapSampleGate
  javaUsedMB?: number
  javaMaxMB?: number
  pssMB?: number
  availMB?: number
  v8UsedMB?: number
  v8LimitMB?: number
  hotFileCount?: number
  hotFileChars?: number
  histChars?: number
  histFileArgChars?: number
  histSlimArgChars?: number
  encodeUtf8Bytes?: number
  previewLive?: number
}

const HEAP_GATES = new Set<StudioHeapSampleGate>([
  'run_start',
  'before_llm',
  'after_tool',
  'after_encode',
  'compact',
  'trim',
])

function optNumber(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined
}

function optGate(value: unknown): StudioHeapSampleGate | undefined {
  return typeof value === 'string' && HEAP_GATES.has(value as StudioHeapSampleGate)
    ? (value as StudioHeapSampleGate)
    : undefined
}

export function parseStudioHeapCompact(event: AgentEvent): StudioHeapCompactFields {
  const row = event as AgentEvent & StudioHeapCompactFields
  const released = Array.isArray(row.released)
    ? row.released.filter((item): item is string => typeof item === 'string')
    : undefined
  return {
    used: optNumber(row.used),
    max: optNumber(row.max),
    avail: optNumber(row.avail),
    trimLevel: optNumber(row.trimLevel),
    released,
    hotCopies: optNumber(row.hotCopies),
    runId: typeof row.runId === 'string' ? row.runId : undefined,
    appId: typeof row.appId === 'string' ? row.appId : undefined,
    reason: typeof row.reason === 'string' ? row.reason : undefined,
    gate: optGate(row.gate),
    javaUsedMB: optNumber(row.javaUsedMB),
    javaMaxMB: optNumber(row.javaMaxMB),
    pssMB: optNumber(row.pssMB),
    availMB: optNumber(row.availMB),
    v8UsedMB: optNumber(row.v8UsedMB),
    v8LimitMB: optNumber(row.v8LimitMB),
    hotFileCount: optNumber(row.hotFileCount),
    hotFileChars: optNumber(row.hotFileChars),
    histChars: optNumber(row.histChars),
    histFileArgChars: optNumber(row.histFileArgChars),
    histSlimArgChars: optNumber(row.histSlimArgChars),
    encodeUtf8Bytes: optNumber(row.encodeUtf8Bytes),
    previewLive: optNumber(row.previewLive),
  }
}

export function sampleContainsForbiddenBody(
  sample: string,
  bodies: readonly string[],
): boolean {
  return bodies.some((body) => body.length > 0 && sample.includes(body))
}

/** Installed WebView official encode: count-only sample when the JSON is large. */
export function maybeRecordWebviewEncodeHeapSample(
  rawBytes: number,
  opts?: { nativeShell?: boolean },
): StudioHeapCompactFields | null {
  if (!Number.isFinite(rawBytes) || rawBytes <= WEBVIEW_ENCODE_HEAP_SAMPLE_MIN_BYTES) {
    return null
  }
  const native = opts?.nativeShell ?? (() => {
    try {
      return isNativeShell()
    } catch {
      return false
    }
  })()
  if (!native) return null
  const probe = hostRuntimeProbe()
  const fields: StudioHeapCompactFields = {
    gate: 'after_encode',
    reason: 'after_encode',
    encodeUtf8Bytes: rawBytes,
    javaUsedMB: optNumber(probe.javaUsedMB),
    javaMaxMB: optNumber(probe.javaMaxMB),
    pssMB: optNumber(probe.pssMB),
    availMB: optNumber(probe.availMB),
    v8UsedMB: optNumber(probe.usedMB),
    v8LimitMB: optNumber(probe.limitMB),
    hotFileCount: optNumber(probe.studioHotFileCount),
    hotFileChars: optNumber(probe.studioHotFileChars),
  }
  recordStudioHeapCompact({
    type: 'studio_heap_compact',
    ...fields,
  })
  return fields
}

/** Technician journal only. Do not toast or auto-upload. */
export function recordStudioHeapCompact(event: AgentEvent): void {
  const fields = parseStudioHeapCompact(event)
  const message = ['studio_heap_compact', fields.reason, fields.appId]
    .filter(Boolean)
    .join(' ')
  recordIssue({
    kind: STUDIO_HEAP_COMPACT_KIND,
    level: 'info',
    appId: fields.appId,
    message,
    formatted: JSON.stringify({
      kind: STUDIO_HEAP_COMPACT_KIND,
      used: fields.used,
      max: fields.max,
      avail: fields.avail,
      trimLevel: fields.trimLevel,
      released: fields.released,
      hotCopies: fields.hotCopies,
      runId: fields.runId,
      appId: fields.appId,
      gate: fields.gate,
      javaUsedMB: fields.javaUsedMB,
      javaMaxMB: fields.javaMaxMB,
      pssMB: fields.pssMB,
      availMB: fields.availMB,
      hotFileCount: fields.hotFileCount,
      hotFileChars: fields.hotFileChars,
      histChars: fields.histChars,
      histFileArgChars: fields.histFileArgChars,
      histSlimArgChars: fields.histSlimArgChars,
      encodeUtf8Bytes: fields.encodeUtf8Bytes,
      previewLive: fields.previewLive,
      count: 1,
    }),
    tags: ['studio_heap_compact', ...(fields.released || [])],
  })
  reportShellDebug({
    phase: 'studio_heap_compact',
    message,
    appId: fields.appId,
    persist: false,
    data: {
      used: fields.used,
      max: fields.max,
      released: fields.released,
      runId: fields.runId,
      gate: fields.gate,
      javaUsedMB: fields.javaUsedMB,
      javaMaxMB: fields.javaMaxMB,
      hotFileChars: fields.hotFileChars,
      encodeUtf8Bytes: fields.encodeUtf8Bytes,
    },
  })
}
