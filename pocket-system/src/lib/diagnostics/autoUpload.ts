/**
 * Auto-upload single journal issues when experience-improve + auto-upload + consent.
 * Fire-and-forget; local journal is the source of truth.
 * Only improvement-signal whitelist (errors / crashes / critical kinds).
 */

import { canAutoUploadDiagnostics } from '../cloud/serviceProfile.ts'
import { cloudSubmitDiagnostic, hasDiagnosticConsent } from '../cloud/index.ts'
import { newId } from '../id.ts'
import { recordCloudUpload } from './cloudUploadLedger.ts'
import { buildDiagnosticPack } from './diagnosticPack.ts'
import type { IssueKind, IssueRecord } from './issueJournal.ts'
import { isIssuePendingUpload, markIssuesUploaded } from './uploadCursor.ts'

export const AUTO_UPLOAD_DEDUP_MS = 60_000
export const AUTO_UPLOAD_MAX_PER_HOUR = 10

/** Kinds that may auto-upload when level is error (or crash-tagged). */
export const AUTO_UPLOAD_KIND_WHITELIST: ReadonlySet<IssueKind> = new Set([
  'preview_runtime',
  'app_runtime',
  'agent_loop',
  'gateway',
  'cloud',
  'host',
  'shell',
  'lan',
  'share',
  'harness',
])

type SubmitFn = (pack: unknown) => Promise<{ id?: string } | void>

type AutoUploadDeps = {
  canUpload: () => boolean
  hasConsent: () => boolean
  submit: SubmitFn
  now: () => number
  recordUpload: typeof recordCloudUpload
}

const defaultDeps = (): AutoUploadDeps => ({
  canUpload: () => canAutoUploadDiagnostics(),
  hasConsent: () => hasDiagnosticConsent(),
  submit: async (pack) => cloudSubmitDiagnostic(pack),
  now: () => Date.now(),
  recordUpload: recordCloudUpload,
})

let deps: AutoUploadDeps = defaultDeps()
const lastByKey = new Map<string, number>()
const uploadTimestamps: number[] = []

function dedupKey(record: IssueRecord): string {
  return `${record.kind}|${record.message.slice(0, 120)}`
}

function pruneHourWindow(now: number): void {
  const cutoff = now - 3_600_000
  while (uploadTimestamps.length && uploadTimestamps[0]! < cutoff) {
    uploadTimestamps.shift()
  }
}

/** Test hook: override gates / submit / clock. */
export function __setAutoUploadDepsForTests(
  partial: Partial<AutoUploadDeps> | null,
): void {
  deps = partial ? { ...defaultDeps(), ...partial } : defaultDeps()
}

/** Test hook: clear dedup / rate-limit state. */
export function __resetAutoUploadStateForTests(): void {
  lastByKey.clear()
  uploadTimestamps.length = 0
}

/**
 * Improvement-signal whitelist for auto-upload.
 * Skips shell_debug / perf noise; requires error/fatal-class level or crash tag.
 */
export function isAutoUploadEligibleIssue(record: IssueRecord): boolean {
  if (record.tags.includes('shell_debug') || record.tags.includes('perf')) {
    return false
  }
  if (record.level === 'debug' || record.level === 'info') return false
  if (record.tags.includes('crash')) return true
  if (record.level !== 'error' && record.level !== 'warning') return false
  // warning only for crash-like / agent failures already covered; keep error primary
  if (record.level === 'warning' && !record.tags.includes('crash')) {
    return false
  }
  return AUTO_UPLOAD_KIND_WHITELIST.has(record.kind)
}

/**
 * Schedule a best-effort single-issue diagnostic upload.
 * Skips when gates fail, whitelist misses, dedup cooldown hits, or hourly cap reached.
 */
export function maybeAutoUploadIssue(record: IssueRecord): void {
  if (!isAutoUploadEligibleIssue(record)) return
  if (!deps.canUpload() || !deps.hasConsent()) return
  if (!isIssuePendingUpload(record)) return

  const now = deps.now()
  const key = dedupKey(record)
  const last = lastByKey.get(key)
  if (last != null && now - last < AUTO_UPLOAD_DEDUP_MS) return

  pruneHourWindow(now)
  if (uploadTimestamps.length >= AUTO_UPLOAD_MAX_PER_HOUR) return

  lastByKey.set(key, now)
  uploadTimestamps.push(now)
  const correlationId = newId('corr')

  void (async () => {
    try {
      const pack = buildDiagnosticPack({ issues: [record] })
      const result = await deps.submit(pack)
      markIssuesUploaded([record])
      const cloudId =
        result && typeof result === 'object' && typeof result.id === 'string'
          ? result.id
          : undefined
      deps.recordUpload({
        channel: 'diagnostic_auto',
        cloudId,
        correlationId,
        appId: record.appId,
        appName: record.appName,
        categories: ['errors', 'diagnostic'],
        summary: record.message.slice(0, 160),
        fingerprint: key,
      })
    } catch {
      /* offline / consent race — local journal already kept */
    }
  })()
}
