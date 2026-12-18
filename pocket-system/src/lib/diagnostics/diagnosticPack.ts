import type { ChatMessage } from '../../types.ts'
import { t } from '../i18n/runtime.ts'
import {
  issueJournalStorageBytes,
  listIssues,
  topFrameName,
  type IssueRecord,
} from './issueJournal.ts'
import { getHostMainThreadRing } from './hostMainThread.ts'
import { getHostPagePerfRing } from './hostPagePerf.ts'
import { getHostLoadTrace } from './hostLoadTrace.ts'
import {
  getCachedApkVersion,
  getShellDebugRing,
  hostRuntimeProbe,
} from './shellDebug.ts'
import { getLastCrashIngest, peekNativeCrashPayload } from './nativeCrash.ts'
import { redactDeep, redactText } from './redact.ts'
import type { SessionDiagnostics } from '../llm/sessionDiagnostics.ts'
import { readLlmUserTurn } from '../llm/llmUserTurn.ts'
import { readSpeechDiagnosticSnapshot } from './speechDiagnosticSnapshot.ts'
import {
  readHostBackdropPaintReport,
  type BackdropPaintReport,
} from '../hostBackdropPaint.ts'
import { listPendingIssues } from './uploadCursor.ts'
import { isWebhookConfigured } from './webhookSettings.ts'
import {
  detectDiagnosticPlatform,
  diagnosticChannelId,
} from './diagnosticContext.ts'

export const DIAGNOSTIC_PACK_FORMAT = 'pocket-diagnostic-v1' as const
/** Full journals (esp. shell breadcrumbs) OOM the installed-app share/upload path. */
export const DIAGNOSTIC_PACK_MAX_ISSUES = 40
export const DIAGNOSTIC_PACK_STACK_MAX = 800
export const DIAGNOSTIC_PACK_MESSAGE_MAX = 400
/** Redacted user turn sent to the model (not the chat bubble). */
export const DIAGNOSTIC_LLM_USER_TURN_MAX = 4000

export interface DiagnosticPackOptions {
  issues?: IssueRecord[]
  appFilterId?: string
  includeAppMeta?: boolean
  includeTranscript?: boolean
  app?: {
    id: string
    name: string
    entry?: string
    description?: string
  }
  messages?: ChatMessage[]
  sessionDiagnostics?: SessionDiagnostics | null
  llmUserTurn?: string
  /** When true, pack notes gateway audit was requested but not embedded (local-only opt-in later). */
  includeGatewayAuditPlaceholder?: boolean
  /**
   * `pending` = issues not yet uploaded (or with a newer count/ts).
   * Official send uses this; local file export stays `all`.
   */
  issueScope?: 'all' | 'pending'
}

export interface DiagnosticTopError {
  key: string
  count: number
  sampleMessage: string
}

export interface DiagnosticPack {
  format: typeof DIAGNOSTIC_PACK_FORMAT
  exportedAt: string
  pocketVersion: string
  platform: string
  channelId: string
  userAgent: string
  webhookConfigured: boolean
  summary: {
    issueCount: number
    topErrors: DiagnosticTopError[]
    timeRange: { from: number | null; to: number | null }
  }
  issues: IssueRecord[]
  appMeta?: {
    id: string
    name: string
    entry?: string
    description?: string
  }
  transcript?: Array<{ role: string; content: string }>
  /** Redacted current user turn sent to the model (tails included; no system prompt). */
  llmUserTurn?: string
  gatewayAudit?: { included: false; reason: string }
  /** Last backdrop-paint probe result for this WebView major (null until one ran). */
  backdropPaint?: BackdropPaintReport | null
  /** Compact on-device nav/memory probe for settings jank (not a journal dump). */
  debugProbe?: {
    apk?: string
    journalKB?: number
    hist?: number
    usedMB?: number
    pssMB?: number
    availMB?: number
    totalMB?: number
    lowMem?: number
    ring: Array<{ phase: string; ts: number; data?: Record<string, unknown> }>
    tasks?: Array<{
      kind: string
      name: string
      at: number
      waitMs?: number
      runMs?: number
      data?: Record<string, unknown>
    }>
    pagePerf?: Array<{
      via: string
      from: string
      to: string
      totalMs: number
      inputDelay?: number
      longtasks: number
      longtaskMs?: number
      marks?: Record<string, number>
      work?: Record<string, { n: number; total: number; max: number }>
      workLabel?: string
      after?: string
    }>
    loadTrace?: Array<{
      name: string
      t: number
      wall: number
      dur?: number
      data?: Record<string, unknown>
    }>
    backWaitMs?: number
    lastCrash?: { kind: string; message: string; ts?: number }
    crashIngest?: { hadFile: boolean; wrote: boolean; kinds: string[]; at: number }
    speech?: import('./speechDiagnosticSnapshot.ts').SpeechDiagnosticSnapshot
  }
}

function aggregateTopErrors(issues: IssueRecord[], limit = 8): DiagnosticTopError[] {
  const map = new Map<string, DiagnosticTopError>()
  for (const issue of issues) {
    const frame = topFrameName(issue.stack)
    const key = `${issue.message.slice(0, 120)}|${frame}`
    const n = issue.count ?? 1
    const cur = map.get(key)
    if (cur) {
      cur.count += n
    } else {
      map.set(key, {
        key,
        count: n,
        sampleMessage: issue.message.slice(0, 240),
      })
    }
  }
  return [...map.values()].sort((a, b) => b.count - a.count).slice(0, limit)
}

/** Shared with user feedback / locate packs (installed APK when known). */
export function readDiagnosticPocketVersion(): string {
  const apk = getCachedApkVersion().trim()
  if (apk) return apk
  try {
    // package.json version is mirrored here for diagnostics (keep in sync manually).
    return '1.0.0'
  } catch {
    return 'unknown'
  }
}

function pocketVersion(): string {
  return readDiagnosticPocketVersion()
}

function selectIssuesForPack(issues: IssueRecord[]): IssueRecord[] {
  const ranked = issues.slice().sort((a, b) => {
    const aCrash = a.tags?.includes('crash') ? 0 : 1
    const bCrash = b.tags?.includes('crash') ? 0 : 1
    if (aCrash !== bCrash) return aCrash - bCrash
    const aBreadcrumb = a.tags?.includes('shell_debug') ? 1 : 0
    const bBreadcrumb = b.tags?.includes('shell_debug') ? 1 : 0
    if (aBreadcrumb !== bBreadcrumb) return aBreadcrumb - bBreadcrumb
    return b.ts - a.ts
  })
  return ranked.slice(0, DIAGNOSTIC_PACK_MAX_ISSUES)
}

export function buildDiagnosticPack(
  options: DiagnosticPackOptions = {},
): DiagnosticPack {
  const listed =
    options.issues ??
    listIssues(options.appFilterId ? { appId: options.appFilterId } : undefined)
  const allIssues =
    options.issueScope === 'pending' ? listPendingIssues(listed) : listed
  const issues = selectIssuesForPack(allIssues)

  const times = allIssues.map((i) => i.ts)
  const pack: DiagnosticPack = {
    format: DIAGNOSTIC_PACK_FORMAT,
    exportedAt: new Date().toISOString(),
    pocketVersion: pocketVersion(),
    platform: detectDiagnosticPlatform(),
    channelId: diagnosticChannelId(),
    userAgent:
      typeof navigator !== 'undefined'
        ? redactText(navigator.userAgent || '').slice(0, 300)
        : '',
    webhookConfigured: isWebhookConfigured(),
    summary: {
      issueCount: allIssues.length,
      topErrors: aggregateTopErrors(issues),
      timeRange: {
        from: times.length ? Math.min(...times) : null,
        to: times.length ? Math.max(...times) : null,
      },
    },
    issues: issues.map((i) => ({
      ...i,
      message: redactText(i.message).slice(0, DIAGNOSTIC_PACK_MESSAGE_MAX),
      stack: i.stack
        ? redactText(i.stack).slice(0, DIAGNOSTIC_PACK_STACK_MAX)
        : undefined,
      formatted: i.formatted
        ? redactText(i.formatted).slice(0, DIAGNOSTIC_PACK_STACK_MAX)
        : undefined,
    })),
  }
  const probe = hostRuntimeProbe()
  const journalBytes = issueJournalStorageBytes()
  const lastCrash = peekNativeCrashPayload()
  pack.debugProbe = {
    apk: getCachedApkVersion() || undefined,
    journalKB:
      journalBytes >= 0 ? Math.round(journalBytes / 1024) : probe.journalKB,
    hist: probe.hist,
    usedMB: probe.usedMB,
    pssMB: probe.pssMB,
    availMB: probe.availMB,
    totalMB: probe.totalMB,
    lowMem: probe.lowMem,
    backWaitMs: probe.backWaitMs,
    lastCrash: lastCrash
      ? {
          kind: lastCrash.kind,
          message: lastCrash.message.slice(0, 200),
          ts: lastCrash.ts,
        }
      : undefined,
    crashIngest: getLastCrashIngest() || undefined,
    ring: getShellDebugRing()
      .slice(-12)
      .map((row) => ({
        phase: row.phase,
        ts: row.ts,
        data: row.data,
      })),
    tasks: getHostMainThreadRing()
      .slice(-24)
      .map((row) => ({
        kind: row.kind,
        name: row.name,
        at: row.at,
        waitMs: row.waitMs,
        runMs: row.runMs,
        data: row.data,
      })),
    pagePerf: getHostPagePerfRing()
      .slice(-8)
      .map((row) => ({
        via: row.via,
        from: row.from,
        to: row.to,
        totalMs: row.totalMs,
        inputDelay: row.inputDelay,
        longtasks: row.longtasks.length,
        longtaskMs: row.longtasks.reduce((sum, item) => sum + item.ms, 0),
        marks: row.marks,
        work: row.work,
        workLabel: row.workLabel,
        after: row.longtasks[0]?.after,
      })),
    loadTrace: getHostLoadTrace()
      .slice(-40)
      .map((row) => ({
        name: row.name,
        t: row.t,
        wall: row.wall,
        dur: row.dur,
        data: row.data,
      })),
  }
  if (detectDiagnosticPlatform() === 'android') {
    pack.debugProbe.speech = readSpeechDiagnosticSnapshot()
  }
  pack.backdropPaint = readHostBackdropPaintReport()

  if (options.includeAppMeta && options.app) {
    pack.appMeta = {
      id: options.app.id,
      name: options.app.name,
      entry: options.app.entry,
      description: options.app.description
        ? redactText(options.app.description).slice(0, 500)
        : undefined,
    }
  }

  if (options.includeTranscript && options.messages?.length) {
    const recent = options.messages.slice(-20)
    pack.transcript = recent.map((m) => ({
      role: m.role,
      content: redactText(String(m.content || '')).slice(0, 500),
    }))
  }

  const rawTurn =
    options.llmUserTurn ||
    options.sessionDiagnostics?.llmUserTurn ||
    readLlmUserTurn()
  if (rawTurn?.trim()) {
    pack.llmUserTurn = redactText(rawTurn).slice(0, DIAGNOSTIC_LLM_USER_TURN_MAX)
  }

  if (options.includeGatewayAuditPlaceholder) {
    pack.gatewayAudit = {
      included: false,
      reason: t('errors.diagnostics.auditExportNote'),
    }
  }

  return redactDeep(pack) as DiagnosticPack
}

export function serializeDiagnosticPack(pack: DiagnosticPack): string {
  return JSON.stringify(pack)
}
