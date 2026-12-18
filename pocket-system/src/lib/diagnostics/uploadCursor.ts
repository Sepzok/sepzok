/**
 * Remember which journal issues already reached Sepzok / official intake.
 * Manual send and auto-upload share this so neither re-dumps the whole log.
 */

import type { IssueRecord } from './issueJournal.ts'
import { hostStorageGet, hostStorageRemove, hostStorageSet } from '../hostStorage.ts'

export const UPLOADED_ISSUES_STORAGE_KEY = 'sepzok.diagnostics.uploaded.v1'

type UploadedMark = {
  count: number
  ts: number
}

type UploadedStore = {
  v: 1
  marks: Record<string, UploadedMark>
}

function emptyStore(): UploadedStore {
  return { v: 1, marks: {} }
}

function readStore(): UploadedStore {
  try {
    if (typeof localStorage === 'undefined') return emptyStore()
    const raw = hostStorageGet(UPLOADED_ISSUES_STORAGE_KEY)
    if (!raw) return emptyStore()
    const parsed = JSON.parse(raw) as Partial<UploadedStore>
    if (parsed?.v !== 1 || !parsed.marks || typeof parsed.marks !== 'object') {
      return emptyStore()
    }
    const marks: Record<string, UploadedMark> = {}
    for (const [id, mark] of Object.entries(parsed.marks)) {
      if (!id || !mark || typeof mark !== 'object') continue
      const count = Number(mark.count)
      const ts = Number(mark.ts)
      if (!Number.isFinite(count) || count < 1 || !Number.isFinite(ts)) continue
      marks[id] = { count: Math.floor(count), ts: Math.floor(ts) }
    }
    return { v: 1, marks }
  } catch {
    return emptyStore()
  }
}

function writeStore(store: UploadedStore): void {
  if (typeof localStorage === 'undefined') return
  try {
    hostStorageSet(UPLOADED_ISSUES_STORAGE_KEY, JSON.stringify(store))
  } catch {
    /* quota — next send may retry the same pending rows */
  }
}

export function isIssuePendingUpload(issue: IssueRecord): boolean {
  const mark = readStore().marks[issue.id]
  if (!mark) return true
  const count = issue.count ?? 1
  return count > mark.count || issue.ts > mark.ts
}

export function listPendingIssues(issues: IssueRecord[]): IssueRecord[] {
  return issues.filter(isIssuePendingUpload)
}

export function markIssuesUploaded(issues: IssueRecord[]): void {
  if (!issues.length) return
  const store = readStore()
  for (const issue of issues) {
    if (!issue?.id) continue
    store.marks[issue.id] = {
      count: issue.count ?? 1,
      ts: issue.ts,
    }
  }
  writeStore(store)
}

export function clearUploadedIssueMarks(): void {
  if (typeof localStorage === 'undefined') return
  try {
    hostStorageRemove(UPLOADED_ISSUES_STORAGE_KEY)
  } catch {
    /* ignore */
  }
}
