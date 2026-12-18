/**
 * Top home info-bar notice channel for tips / asks.
 */
import { clipBubbleText } from '../studio/speechBubble.ts'

export const HOME_INFO_NOTICES_KEY = 'sepzok.home.infoNotices'
export const HOME_INFO_NOTICE_EVENT = 'sepzok-home-info-notice'

export const HOME_INFO_AUTO_DISMISS_DEFAULT_MS = 8_000
export const HOME_INFO_AUTO_DISMISS_MAX_MS = 600_000

export type HomeInfoNotice = {
  id: string
  appId: string
  text: string
  tag?: string
  createdAt: number
  autoDismissMs: number
  unread: boolean
}

export type HomeInfoSayInput = {
  text: string
  autoDismissMs?: number
  tag?: string
}

export type HomeInfoNoticeChange = {
  kind: 'publish' | 'clear' | 'read'
  appId: string
  notice?: HomeInfoNotice
}

let seq = 0
function nextId(): string {
  seq += 1
  return `home-info-${Date.now()}-${seq}`
}

function readStore(): HomeInfoNotice[] {
  try {
    const raw = sessionStorage.getItem(HOME_INFO_NOTICES_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw) as unknown
    if (!Array.isArray(parsed)) return []
    return parsed.filter(isStoredNotice)
  } catch {
    return []
  }
}

function writeStore(rows: HomeInfoNotice[]): void {
  try {
    sessionStorage.setItem(HOME_INFO_NOTICES_KEY, JSON.stringify(rows))
  } catch {
    /* ignore quota */
  }
}

function isStoredNotice(value: unknown): value is HomeInfoNotice {
  if (!value || typeof value !== 'object') return false
  const row = value as HomeInfoNotice
  return (
    typeof row.id === 'string' &&
    typeof row.appId === 'string' &&
    typeof row.text === 'string' &&
    typeof row.createdAt === 'number' &&
    typeof row.autoDismissMs === 'number' &&
    typeof row.unread === 'boolean'
  )
}

function emitChange(change: HomeInfoNoticeChange): void {
  if (typeof window === 'undefined') return
  window.dispatchEvent(
    new CustomEvent<HomeInfoNoticeChange>(HOME_INFO_NOTICE_EVENT, {
      detail: change,
    }),
  )
}

function normalizeTag(tag: unknown): string | undefined {
  if (typeof tag !== 'string') return undefined
  const trimmed = tag.trim()
  if (!trimmed || trimmed.length > 64) return undefined
  return trimmed
}

function normalizeAutoDismissMs(value: unknown): number {
  if (value == null) return HOME_INFO_AUTO_DISMISS_DEFAULT_MS
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return HOME_INFO_AUTO_DISMISS_DEFAULT_MS
  }
  const n = Math.floor(value)
  if (n < 0) return HOME_INFO_AUTO_DISMISS_DEFAULT_MS
  if (n === 0) return 0
  return Math.min(n, HOME_INFO_AUTO_DISMISS_MAX_MS)
}

export function normalizeHomeInfoSayInput(input: unknown): HomeInfoSayInput {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw new Error('需要 { text }')
  }
  const rec = input as Record<string, unknown>
  if (typeof rec.text !== 'string') throw new Error('text 须为字符串')
  const text = clipBubbleText(rec.text)
  if (!text) throw new Error('text 不能为空')
  return {
    text,
    autoDismissMs: normalizeAutoDismissMs(rec.autoDismissMs),
    tag: normalizeTag(rec.tag),
  }
}

/** Latest unread notice for the info bar (any app). */
export function readLatestHomeInfoNotice(): HomeInfoNotice | null {
  const rows = readStore()
    .filter((m) => m.unread)
    .sort((a, b) => b.createdAt - a.createdAt)
  return rows[0] ?? null
}

export function listHomeInfoNotices(appId?: string): HomeInfoNotice[] {
  const rows = readStore()
  if (!appId) return rows.slice()
  return rows.filter((m) => m.appId === appId)
}

export function publishHomeInfoNotice(
  appId: string,
  input: HomeInfoSayInput | unknown,
  now = Date.now(),
): HomeInfoNotice {
  const normalized = normalizeHomeInfoSayInput(input)
  const rows = readStore()
  const tag = normalized.tag
  const withoutDup =
    tag != null
      ? rows.filter((m) => !(m.appId === appId && m.tag === tag))
      : rows
  const notice: HomeInfoNotice = {
    id: nextId(),
    appId,
    text: normalized.text,
    tag,
    createdAt: now,
    autoDismissMs: normalized.autoDismissMs ?? HOME_INFO_AUTO_DISMISS_DEFAULT_MS,
    unread: true,
  }
  writeStore([...withoutDup, notice])
  emitChange({ kind: 'publish', appId, notice })
  return notice
}

export function clearHomeInfoNotices(appId: string, tag?: string): number {
  const rows = readStore()
  const next = rows.filter((m) => {
    if (m.appId !== appId) return true
    if (tag == null) return false
    return m.tag !== tag
  })
  const removed = rows.length - next.length
  if (removed > 0) {
    writeStore(next)
    emitChange({ kind: 'clear', appId })
  }
  return removed
}

export function markHomeInfoNoticeRead(id: string): void {
  const rows = readStore()
  let changed = false
  let hit: HomeInfoNotice | undefined
  const next = rows.map((row) => {
    if (row.id !== id || !row.unread) return row
    changed = true
    hit = { ...row, unread: false }
    return hit
  })
  if (!changed || !hit) return
  writeStore(next)
  emitChange({ kind: 'read', appId: hit.appId, notice: hit })
}

export function subscribeHomeInfoNotices(
  fn: (change: HomeInfoNoticeChange) => void,
): () => void {
  if (typeof window === 'undefined') return () => {}
  const handler = (event: Event) => {
    const detail = (event as CustomEvent<HomeInfoNoticeChange>).detail
    if (detail) fn(detail)
  }
  window.addEventListener(HOME_INFO_NOTICE_EVENT, handler)
  return () => window.removeEventListener(HOME_INFO_NOTICE_EVENT, handler)
}

/** Test helper */
export function resetHomeInfoNoticesForTests(): void {
  try {
    sessionStorage.removeItem(HOME_INFO_NOTICES_KEY)
  } catch {
    /* ignore */
  }
  seq = 0
}
