import type { FeedbackLocatePack } from './feedbackLocatePack.ts'

const STORAGE_KEY = 'sepzok.feedback-locate-outbox.v1'

export interface FeedbackLocateOutboxEntry {
  id: string
  pack: FeedbackLocatePack
  createdAt: number
  lastAttemptAt: number | null
}

function readRaw(): FeedbackLocateOutboxEntry[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

function writeRaw(entries: FeedbackLocateOutboxEntry[]): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(entries))
}

export function listFeedbackLocateOutbox(): FeedbackLocateOutboxEntry[] {
  return readRaw()
}

export function enqueueFeedbackLocateOutbox(pack: FeedbackLocatePack): FeedbackLocateOutboxEntry {
  const entries = readRaw()
  const existing = entries.find(
    (row) => row.pack.diagnosticCode === pack.diagnosticCode,
  )
  if (existing) {
    existing.pack = pack
    existing.lastAttemptAt = Date.now()
    writeRaw(entries)
    return existing
  }
  const entry: FeedbackLocateOutboxEntry = {
    id: pack.diagnosticCode,
    pack,
    createdAt: Date.now(),
    lastAttemptAt: Date.now(),
  }
  writeRaw([entry, ...entries])
  return entry
}

export function removeFeedbackLocateOutbox(diagnosticCode: string): void {
  writeRaw(readRaw().filter((row) => row.pack.diagnosticCode !== diagnosticCode))
}

export function touchFeedbackLocateOutbox(diagnosticCode: string): void {
  const entries = readRaw()
  const hit = entries.find((row) => row.pack.diagnosticCode === diagnosticCode)
  if (!hit) return
  hit.lastAttemptAt = Date.now()
  writeRaw(entries)
}

export function clearFeedbackLocateOutboxForTests(): void {
  localStorage.removeItem(STORAGE_KEY)
}