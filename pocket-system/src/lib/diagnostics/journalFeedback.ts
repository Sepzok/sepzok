import { redactText } from './redact.ts'
import type { IssueKind, IssueLevel, IssueRecord } from './issueJournal.ts'
import type { UserFeedbackPrefill } from './screenshotFeedback.ts'

export interface FeedbackJournalIssue {
  id: string
  ts: number
  kind: IssueKind
  level: IssueLevel
  appId?: string
  appName?: string
  message: string
  stack?: string
  formatted?: string
  tags: string[]
  count: number
}

const MAX_JOURNAL_ISSUES = 30
const MAX_MESSAGE_CHARS = 1200
const MAX_STACK_CHARS = 2400
const MAX_FORMATTED_CHARS = 3200
const MAX_TAGS = 12

function clip(raw: string | undefined, max: number): string | undefined {
  if (!raw) return undefined
  const clean = redactText(String(raw)).trim()
  if (!clean) return undefined
  return clean.length > max ? `${clean.slice(0, max - 1)}…` : clean
}

export function buildFeedbackJournalIssues(
  records: readonly IssueRecord[],
): FeedbackJournalIssue[] {
  const out: FeedbackJournalIssue[] = []
  const seen = new Set<string>()
  for (const record of records) {
    if (!record?.id || seen.has(record.id)) continue
    seen.add(record.id)
    const message = clip(record.message, MAX_MESSAGE_CHARS) ?? ''
    const stack = clip(record.stack, MAX_STACK_CHARS)
    const formatted = clip(record.formatted, MAX_FORMATTED_CHARS)
    out.push({
      id: record.id,
      ts: Number.isFinite(record.ts) ? record.ts : Date.now(),
      kind: record.kind,
      level: record.level,
      ...(record.appId ? { appId: record.appId } : {}),
      ...(record.appName ? { appName: redactText(record.appName).slice(0, 120) } : {}),
      message,
      ...(stack ? { stack } : {}),
      ...(formatted ? { formatted } : {}),
      tags: Array.isArray(record.tags)
        ? record.tags.slice(0, MAX_TAGS).map((tag) => redactText(String(tag)).slice(0, 60))
        : [],
      count: Number.isFinite(record.count) && record.count > 0 ? Math.floor(record.count) : 1,
    })
    if (out.length >= MAX_JOURNAL_ISSUES) break
  }
  return out
}

export function capFeedbackJournalIssues(
  issues: readonly FeedbackJournalIssue[],
  serialize: (next: FeedbackJournalIssue[]) => string,
  maxBytes: number,
): FeedbackJournalIssue[] {
  let next = issues.slice()
  const encoder = new TextEncoder()
  while (next.length > 0 && encoder.encode(serialize(next)).length > maxBytes) {
    next = next.slice(0, -1)
  }
  return next
}

export function toggleJournalSelection(
  selectedIds: readonly string[],
  id: string,
): string[] {
  if (!id) return selectedIds.slice()
  if (selectedIds.includes(id)) {
    return selectedIds.filter((item) => item !== id)
  }
  return [...selectedIds, id]
}

export function toggleJournalSelectAll(
  selectedIds: readonly string[],
  visibleIds: readonly string[],
): string[] {
  if (visibleIds.length === 0) return selectedIds.slice()
  const selectedSet = new Set(selectedIds)
  const allVisibleSelected = visibleIds.every((id) => selectedSet.has(id))
  if (allVisibleSelected) {
    const visibleSet = new Set(visibleIds)
    return selectedIds.filter((id) => !visibleSet.has(id))
  }
  const next = selectedIds.slice()
  for (const id of visibleIds) {
    if (!selectedSet.has(id)) {
      selectedSet.add(id)
      next.push(id)
    }
  }
  return next
}

export function pruneJournalSelection(
  selectedIds: readonly string[],
  existingIds: readonly string[],
): string[] {
  if (selectedIds.length === 0) return []
  const existingSet = new Set(existingIds)
  return selectedIds.filter((id) => existingSet.has(id))
}

export function resolveSingleJournalAppId(
  records: readonly Pick<IssueRecord, 'appId'>[],
): string | undefined {
  let appId: string | undefined
  for (const record of records) {
    const candidate = record.appId?.trim()
    if (!candidate) return undefined
    if (!appId) {
      appId = candidate
    } else if (appId !== candidate) {
      return undefined
    }
  }
  return appId
}

export function buildJournalFeedbackPrefill(
  records: readonly IssueRecord[],
  t: (key: string, params?: Record<string, string | number>) => string,
): UserFeedbackPrefill {
  const first = records[0]
  const summary = first
    ? redactText(first.message || '').replace(/\s+/g, ' ').trim().slice(0, 120)
    : ''
  const message =
    records.length <= 1
      ? t('settings.diagnostics.journal.feedbackPrefillSingle', {
          summary: summary || t('settings.diagnostics.journal.noDetail'),
        })
      : t('settings.diagnostics.journal.feedbackPrefillMulti', {
          count: records.length,
          summary: summary || t('settings.diagnostics.journal.noDetail'),
        })
  return {
    category: 'problem',
    message,
  }
}
