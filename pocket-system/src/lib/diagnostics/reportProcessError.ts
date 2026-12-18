/**
 * Unified entry for host process failures → journal (+ auto-upload).
 * Login-debug keeps its own upload path and must not call this for network upload.
 */

import {
  recordIssue,
  type IssueKind,
  type IssueLevel,
  type IssueRecord,
} from './issueJournal.ts'
import { maybeAutoUploadIssue } from './autoUpload.ts'

export type ReportProcessErrorContext = {
  kind: IssueKind
  level?: IssueLevel
  appId?: string
  appName?: string
  tags?: string[]
  stack?: string
  formatted?: string
  /** When true, skip auto-upload (e.g. already uploaded elsewhere). Default false. */
  skipAutoUpload?: boolean
}

function technicalText(err: unknown): string {
  if (err instanceof Error) return err.message || err.name || 'Error'
  return String(err ?? '')
}

/** Pure Abort / user-stop — do not journal or auto-upload. */
export function isAbortLike(err: unknown): boolean {
  if (err instanceof DOMException && err.name === 'AbortError') return true
  if (err instanceof Error && err.name === 'AbortError') return true
  const raw = technicalText(err).trim()
  if (!raw) return false
  return /^(aborted?|已停止|stopped)\.?$/i.test(raw)
}

/**
 * Record a process error. Returns the journal record, or null if skipped (empty/Abort).
 */
export function reportProcessError(
  err: unknown,
  ctx: ReportProcessErrorContext,
): IssueRecord | null {
  if (isAbortLike(err)) return null
  const detail = technicalText(err).trim()
  if (!detail) return null

  const record = recordIssue({
    kind: ctx.kind,
    level: ctx.level ?? 'error',
    appId: ctx.appId,
    appName: ctx.appName,
    message: detail,
    stack: ctx.stack ?? (err instanceof Error ? err.stack : undefined),
    formatted: ctx.formatted,
    tags: ctx.tags ?? ['process'],
  })

  if (ctx.skipAutoUpload !== true) {
    maybeAutoUploadIssue(record)
  }
  return record
}
