/**
 * On-device log of feedback the user already sent or shared.
 * Text only — never persist screenshot data URLs.
 */

import { newId } from '../id.ts'
import { t } from '../i18n/runtime.ts'
import { hostStorageGet, hostStorageRemove, hostStorageSet } from '../hostStorage.ts'
import {
  isSentFeedbackCategory,
  isUserFeedbackSource,
  type SentFeedbackCategory,
  type UserFeedbackSendPath,
  type UserFeedbackSource,
} from './userFeedback.ts'
import { resolveFeedbackListTitle } from './feedbackListTitle.ts'

export const SENT_FEEDBACK_STORAGE_KEY = 'sepzok.userFeedback.sent.v1'
export const SENT_FEEDBACK_MAX = 50

export interface SentFeedbackRecord {
  id: string
  sentAt: number
  category: SentFeedbackCategory
  /** List headline; never the category label. */
  title?: string
  message: string
  source: UserFeedbackSource
  path: UserFeedbackSendPath
  imageCount: number
  /** Official intake id (`diag_…`) when the server returned one. */
  cloudId?: string
  /** Studio / library 送修 target app; used to write the transcript. */
  appId?: string
}

type Listener = () => void
const listeners = new Set<Listener>()

function notify(): void {
  for (const fn of listeners) {
    try {
      fn()
    } catch {
      /* listeners must not break send */
    }
  }
}

export function subscribeSentFeedback(fn: Listener): () => void {
  listeners.add(fn)
  return () => {
    listeners.delete(fn)
  }
}

function normalizeRecord(raw: unknown): SentFeedbackRecord | null {
  if (!raw || typeof raw !== 'object') return null
  const r = raw as Record<string, unknown>
  if (typeof r.id !== 'string' || !r.id) return null
  if (typeof r.sentAt !== 'number' || !Number.isFinite(r.sentAt)) return null
  if (!isSentFeedbackCategory(r.category)) return null
  if (typeof r.message !== 'string' || !r.message.trim()) return null
  if (!isUserFeedbackSource(r.source)) return null
  if (r.path !== 'official' && r.path !== 'local') return null
  const cloudId =
    typeof r.cloudId === 'string' && /^diag_[a-z0-9]+$/i.test(r.cloudId)
      ? r.cloudId
      : undefined
  const imageCount =
    typeof r.imageCount === 'number' && r.imageCount > 0
      ? Math.min(99, Math.floor(r.imageCount))
      : 0
  return {
    id: r.id,
    sentAt: r.sentAt,
    category: r.category,
    ...(typeof r.title === 'string' && r.title.trim()
      ? { title: r.title.trim() }
      : {}),
    message: r.message,
    source: r.source,
    path: r.path,
    imageCount,
    ...(cloudId ? { cloudId } : {}),
    ...(typeof r.appId === 'string' && r.appId.trim()
      ? { appId: r.appId.trim() }
      : {}),
  }
}

function readAll(): SentFeedbackRecord[] {
  try {
    if (typeof localStorage === 'undefined') return []
    const raw = hostStorageGet(SENT_FEEDBACK_STORAGE_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw) as unknown
    if (!Array.isArray(parsed)) return []
    return parsed
      .map(normalizeRecord)
      .filter((row): row is SentFeedbackRecord => row !== null)
  } catch {
    return []
  }
}

function writeAll(items: SentFeedbackRecord[]): boolean {
  try {
    if (typeof localStorage === 'undefined') return false
    hostStorageSet(SENT_FEEDBACK_STORAGE_KEY, JSON.stringify(items))
    notify()
    return true
  } catch {
    return false
  }
}

export function listSentFeedback(): SentFeedbackRecord[] {
  return readAll().sort((a, b) => b.sentAt - a.sentAt)
}

export function sentFeedbackCount(): number {
  return readAll().length
}

export function recordSentFeedback(
  pack: {
    category?: string
    title?: string
    message: string
    source?: string
    images?: unknown[]
    session?: { appName?: string }
  },
  path: UserFeedbackSendPath,
  now = Date.now(),
  extras: { cloudId?: string; appId?: string } = {},
): SentFeedbackRecord | null {
  const message = String(pack.message || '').trim()
  if (!message) return null
  const cloudId =
    typeof extras.cloudId === 'string' && /^diag_[a-z0-9]+$/i.test(extras.cloudId)
      ? extras.cloudId
      : undefined
  const appId =
    typeof extras.appId === 'string' && extras.appId.trim()
      ? extras.appId.trim()
      : undefined
  const title = resolveFeedbackListTitle({
    title: pack.title,
    sessionAppName: pack.session?.appName,
    message,
  })
  const record: SentFeedbackRecord = {
    id: newId('fb'),
    sentAt: now,
    category: isSentFeedbackCategory(pack.category) ? pack.category : 'other',
    ...(title ? { title } : {}),
    message,
    source: isUserFeedbackSource(pack.source) ? pack.source : 'settings',
    path,
    imageCount: Array.isArray(pack.images) ? pack.images.length : 0,
    ...(cloudId ? { cloudId } : {}),
    ...(appId ? { appId } : {}),
  }
  const next = [record, ...readAll().filter((row) => row.id !== record.id)].slice(
    0,
    SENT_FEEDBACK_MAX,
  )
  if (!writeAll(next)) return null
  return record
}

export function sentFeedbackDoneKey(
  path: UserFeedbackSendPath,
  saved: boolean,
):
  | 'settings.userFeedback.msg.officialSent'
  | 'settings.userFeedback.msg.officialSentNoLog'
  | 'settings.userFeedback.msg.exported'
  | 'settings.userFeedback.msg.exportedNoLog' {
  if (path === 'official') {
    return saved
      ? 'settings.userFeedback.msg.officialSent'
      : 'settings.userFeedback.msg.officialSentNoLog'
  }
  return saved
    ? 'settings.userFeedback.msg.exported'
    : 'settings.userFeedback.msg.exportedNoLog'
}

export function clearSentFeedback(): void {
  if (typeof localStorage === 'undefined') {
    throw new Error(t('errors.diagnostics.localStorageClear'))
  }
  hostStorageRemove(SENT_FEEDBACK_STORAGE_KEY)
  notify()
}
