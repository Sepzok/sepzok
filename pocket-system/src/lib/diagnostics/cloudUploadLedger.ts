/**
 * Local ledger of what this device believes it sent to the official host.
 * Source of truth for「已发给线上服务」until cloud list/delete syncs.
 */
import { newId } from '../id.ts'
import { hostStorageGet, hostStorageSet } from '../hostStorage.ts'

export const CLOUD_UPLOAD_LEDGER_KEY = 'sepzok.diagnostics.cloudUploadLedger.v1'
export const CLOUD_UPLOAD_LEDGER_MAX = 200

export const CLOUD_UPLOAD_CHANNELS = [
  'feedback',
  'repair',
  'diagnostic_auto',
  'diagnostic_manual',
  'session_stats',
  'token_usage',
] as const

export type CloudUploadChannel = (typeof CLOUD_UPLOAD_CHANNELS)[number]

export const CLOUD_UPLOAD_CATEGORIES = [
  'errors',
  'thinking',
  'messages',
  'code',
  'images',
  'usage_only',
  'diagnostic',
] as const

export type CloudUploadCategory = (typeof CLOUD_UPLOAD_CATEGORIES)[number]

export type CloudUploadLedgerEntry = {
  id: string
  channel: CloudUploadChannel
  ts: number
  cloudId?: string
  correlationId?: string
  appId?: string
  appName?: string
  sessionId?: string
  categories: CloudUploadCategory[]
  summary: string
  truncated?: boolean
  omittedPaths?: string[]
  fingerprint?: string
}

export type RecordCloudUploadInput = {
  channel: CloudUploadChannel
  cloudId?: string
  correlationId?: string
  appId?: string
  appName?: string
  sessionId?: string
  categories: CloudUploadCategory[]
  summary: string
  truncated?: boolean
  omittedPaths?: string[]
  fingerprint?: string
  ts?: number
  id?: string
}

type Listener = () => void

const listeners = new Set<Listener>()

function isChannel(value: unknown): value is CloudUploadChannel {
  return (CLOUD_UPLOAD_CHANNELS as readonly string[]).includes(String(value))
}

function isCategory(value: unknown): value is CloudUploadCategory {
  return (CLOUD_UPLOAD_CATEGORIES as readonly string[]).includes(String(value))
}

function normalizeEntry(raw: unknown): CloudUploadLedgerEntry | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
  const row = raw as Record<string, unknown>
  if (!isChannel(row.channel)) return null
  const id = typeof row.id === 'string' ? row.id.trim() : ''
  const summary = typeof row.summary === 'string' ? row.summary.trim() : ''
  const ts = typeof row.ts === 'number' && Number.isFinite(row.ts) ? row.ts : 0
  if (!id || !summary || !ts) return null
  const categories = Array.isArray(row.categories)
    ? row.categories.filter(isCategory)
    : []
  return {
    id,
    channel: row.channel,
    ts,
    summary: summary.slice(0, 240),
    categories,
    ...(typeof row.cloudId === 'string' && row.cloudId.trim()
      ? { cloudId: row.cloudId.trim() }
      : {}),
    ...(typeof row.correlationId === 'string' && row.correlationId.trim()
      ? { correlationId: row.correlationId.trim() }
      : {}),
    ...(typeof row.appId === 'string' && row.appId.trim()
      ? { appId: row.appId.trim() }
      : {}),
    ...(typeof row.appName === 'string' && row.appName.trim()
      ? { appName: row.appName.trim().slice(0, 80) }
      : {}),
    ...(typeof row.sessionId === 'string' && row.sessionId.trim()
      ? { sessionId: row.sessionId.trim() }
      : {}),
    ...(row.truncated === true ? { truncated: true } : {}),
    ...(Array.isArray(row.omittedPaths)
      ? {
          omittedPaths: row.omittedPaths
            .filter((p): p is string => typeof p === 'string' && p.trim().length > 0)
            .map((p) => p.trim())
            .slice(0, 40),
        }
      : {}),
    ...(typeof row.fingerprint === 'string' && row.fingerprint.trim()
      ? { fingerprint: row.fingerprint.trim().slice(0, 160) }
      : {}),
  }
}

function readAll(): CloudUploadLedgerEntry[] {
  try {
    const raw = hostStorageGet(CLOUD_UPLOAD_LEDGER_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw) as unknown
    if (!Array.isArray(parsed)) return []
    return parsed
      .map(normalizeEntry)
      .filter((row): row is CloudUploadLedgerEntry => Boolean(row))
      .sort((a, b) => b.ts - a.ts)
      .slice(0, CLOUD_UPLOAD_LEDGER_MAX)
  } catch {
    return []
  }
}

function writeAll(rows: CloudUploadLedgerEntry[]): void {
  const next = rows
    .slice()
    .sort((a, b) => b.ts - a.ts)
    .slice(0, CLOUD_UPLOAD_LEDGER_MAX)
  hostStorageSet(CLOUD_UPLOAD_LEDGER_KEY, JSON.stringify(next))
  for (const listener of listeners) {
    try {
      listener()
    } catch {
      /* ignore */
    }
  }
}

export function subscribeCloudUploadLedger(listener: Listener): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function listCloudUploadLedger(): CloudUploadLedgerEntry[] {
  return readAll()
}

export function recordCloudUpload(
  input: RecordCloudUploadInput,
): CloudUploadLedgerEntry {
  const entry: CloudUploadLedgerEntry = {
    id: input.id?.trim() || newId('upload'),
    channel: input.channel,
    ts: input.ts ?? Date.now(),
    summary: String(input.summary || '').trim().slice(0, 240) || input.channel,
    categories: input.categories.filter(isCategory),
    ...(input.cloudId?.trim() ? { cloudId: input.cloudId.trim() } : {}),
    ...(input.correlationId?.trim()
      ? { correlationId: input.correlationId.trim() }
      : {}),
    ...(input.appId?.trim() ? { appId: input.appId.trim() } : {}),
    ...(input.appName?.trim()
      ? { appName: input.appName.trim().slice(0, 80) }
      : {}),
    ...(input.sessionId?.trim() ? { sessionId: input.sessionId.trim() } : {}),
    ...(input.truncated ? { truncated: true } : {}),
    ...(input.omittedPaths?.length
      ? { omittedPaths: input.omittedPaths.slice(0, 40) }
      : {}),
    ...(input.fingerprint?.trim()
      ? { fingerprint: input.fingerprint.trim().slice(0, 160) }
      : {}),
  }
  const prev = readAll().filter((row) => row.id !== entry.id)
  writeAll([entry, ...prev])
  return entry
}

export function removeCloudUploadById(id: string): boolean {
  const key = String(id || '').trim()
  if (!key) return false
  const prev = readAll()
  const next = prev.filter((row) => row.id !== key)
  if (next.length === prev.length) return false
  writeAll(next)
  return true
}

export function removeCloudUploadByCloudId(cloudId: string): boolean {
  const key = String(cloudId || '').trim()
  if (!key) return false
  const prev = readAll()
  const next = prev.filter((row) => row.cloudId !== key)
  if (next.length === prev.length) return false
  writeAll(next)
  return true
}

export function clearCloudUploadLedger(): void {
  writeAll([])
}

/** Test hook */
export function __resetCloudUploadLedgerForTests(): void {
  try {
    hostStorageSet(CLOUD_UPLOAD_LEDGER_KEY, '[]')
  } catch {
    /* ignore */
  }
  listeners.clear()
}
