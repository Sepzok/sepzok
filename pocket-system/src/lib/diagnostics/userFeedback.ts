/**
 * User-written feedback pack (not the diagnostic journal export).
 * Official send still goes through /v1/diagnostics/intake with this format tag.
 */

import { t } from '../i18n/runtime.ts'
import {
  downscaleImageDataUrl,
  type DownscaleImageOptions,
} from '../llm/downscaleImageDataUrl.ts'
import { capLlmTraceForFeedback } from '../llm/agentEventLog.ts'
import {
  capFeedbackSessionMessages,
  type FeedbackSessionSnapshot,
} from './feedbackSession.ts'
import { redactText } from './redact.ts'
import { isWebhookConfigured } from './webhookSettings.ts'
import { resolveFeedbackListTitle } from './feedbackListTitle.ts'
import {
  detectDiagnosticPlatform,
  diagnosticChannelId,
} from './diagnosticContext.ts'
import { readDiagnosticPocketVersion } from './diagnosticPack.ts'
import type { FeedbackDiagnosticSurface } from './feedbackDiagnosticSurface.ts'
import type { FeedbackLocateIntent } from './feedbackLocatePack.ts'
import {
  capFeedbackJournalIssues,
  type FeedbackJournalIssue,
} from './journalFeedback.ts'

export const USER_FEEDBACK_FORMAT = 'pocket-user-feedback-v1' as const

export const USER_FEEDBACK_CATEGORIES = ['problem', 'idea', 'other'] as const
export type UserFeedbackCategory = (typeof USER_FEEDBACK_CATEGORIES)[number]

/** On-device / mine-list categories. `repair` is Studio 送修, not a feedback-form chip. */
export const SENT_FEEDBACK_CATEGORIES = [
  ...USER_FEEDBACK_CATEGORIES,
  'repair',
  'generation',
  'illegal',
  'fraud',
  'rights',
] as const
export type SentFeedbackCategory = (typeof SENT_FEEDBACK_CATEGORIES)[number]

/**
 * Report categories for an AI reply the user wants reviewed (举报 path).
 * They ride the same pack format as the general form; the form shows them only
 * when a caller opens the report flow, so 遇到问题 / 建议 / 其他 stay the default chips.
 */
export const USER_FEEDBACK_REPORT_CATEGORIES = [
  'generation',
  'illegal',
  'fraud',
  'rights',
  'other',
] as const
export type UserFeedbackReportCategory =
  (typeof USER_FEEDBACK_REPORT_CATEGORIES)[number]

export type UserFeedbackPackCategory =
  | UserFeedbackCategory
  | UserFeedbackReportCategory

export const USER_FEEDBACK_SOURCES = [
  'settings',
  'screenshot',
  'capture',
  'studio-repair',
  'app-report',
  'session',
  'journal',
] as const
export type UserFeedbackSource = (typeof USER_FEEDBACK_SOURCES)[number]

export const USER_FEEDBACK_MESSAGE_MAX = 2000
export const USER_FEEDBACK_IMAGE_MAX = 3
/** Keep packs under the installed-app share bridge (~384KB). */
export const USER_FEEDBACK_PACK_MAX_BYTES = 360_000
/** Feedback shots stay smaller than Studio LLM attaches. */
export const USER_FEEDBACK_IMAGE_MAX_EDGE = 720
export const USER_FEEDBACK_IMAGE_JPEG_QUALITY = 0.7
export const USER_FEEDBACK_IMAGE_SKIP_BYTES = 80 * 1024

export type UserFeedbackImageMime = 'image/jpeg' | 'image/png' | 'image/webp'

export interface UserFeedbackImage {
  mime: UserFeedbackImageMime
  dataUrl: string
}

export interface UserFeedbackPack {
  format: typeof USER_FEEDBACK_FORMAT
  exportedAt: string
  pocketVersion: string
  platform: string
  channelId: string
  userAgent: string
  webhookConfigured: boolean
  source: UserFeedbackSource
  category: UserFeedbackPackCategory
  /** List headline: app name or message prefix. Never the category. */
  title?: string
  message: string
  /** First attached image (compat with v1 readers). */
  screenshot: UserFeedbackImage | null
  images: UserFeedbackImage[]
  session?: FeedbackSessionSnapshot
  journalIssues?: FeedbackJournalIssue[]
  diagnosticCode?: string
  diagnosticSurface?: FeedbackDiagnosticSurface
  diagnosticIntent?: FeedbackLocateIntent
}

export interface BuildUserFeedbackOptions {
  category: UserFeedbackPackCategory
  message: string
  source: UserFeedbackSource
  screenshotDataUrl?: string | null
  imageDataUrls?: string[]
  session?: FeedbackSessionSnapshot
  journalIssues?: readonly FeedbackJournalIssue[]
  diagnosticCode?: string
  diagnosticSurface?: FeedbackDiagnosticSurface
  diagnosticIntent?: FeedbackLocateIntent
}

export function isUserFeedbackCategory(
  value: unknown,
): value is UserFeedbackCategory {
  return (
    typeof value === 'string' &&
    (USER_FEEDBACK_CATEGORIES as readonly string[]).includes(value)
  )
}

export function isUserFeedbackPackCategory(
  value: unknown,
): value is UserFeedbackPackCategory {
  return (
    isUserFeedbackCategory(value) ||
    (typeof value === 'string' &&
      (USER_FEEDBACK_REPORT_CATEGORIES as readonly string[]).includes(value))
  )
}

export function isSentFeedbackCategory(
  value: unknown,
): value is SentFeedbackCategory {
  return (
    typeof value === 'string' &&
    (SENT_FEEDBACK_CATEGORIES as readonly string[]).includes(value)
  )
}

export function isUserFeedbackSource(value: unknown): value is UserFeedbackSource {
  return (
    typeof value === 'string' &&
    (USER_FEEDBACK_SOURCES as readonly string[]).includes(value)
  )
}

export function clipFeedbackMessage(raw: string): string {
  return redactText(String(raw || '')).trim().slice(0, USER_FEEDBACK_MESSAGE_MAX)
}

export function validateFeedbackMessage(raw: string): { ok: true } | { ok: false; error: string } {
  const message = clipFeedbackMessage(raw)
  if (!message) {
    return { ok: false, error: t('settings.userFeedback.err.messageRequired') }
  }
  return { ok: true }
}

export function estimateDataUrlBytes(dataUrl: string): number {
  const comma = dataUrl.indexOf(',')
  const b64 = comma >= 0 ? dataUrl.slice(comma + 1) : dataUrl
  return Math.ceil((b64.length * 3) / 4)
}

function pocketVersion(): string {
  return readDiagnosticPocketVersion()
}

function mimeFromDataUrl(raw: string): UserFeedbackImageMime {
  if (raw.startsWith('data:image/png')) return 'image/png'
  if (raw.startsWith('data:image/webp')) return 'image/webp'
  return 'image/jpeg'
}

export async function prepareFeedbackImage(
  dataUrl: string,
  options: DownscaleImageOptions = {},
): Promise<string> {
  return downscaleImageDataUrl(dataUrl, {
    maxEdge: USER_FEEDBACK_IMAGE_MAX_EDGE,
    jpegQuality: USER_FEEDBACK_IMAGE_JPEG_QUALITY,
    skipBelowBytes: USER_FEEDBACK_IMAGE_SKIP_BYTES,
    ...options,
  })
}

export function feedbackImageDownscaleOptions(): DownscaleImageOptions {
  return {
    maxEdge: USER_FEEDBACK_IMAGE_MAX_EDGE,
    jpegQuality: USER_FEEDBACK_IMAGE_JPEG_QUALITY,
    skipBelowBytes: USER_FEEDBACK_IMAGE_SKIP_BYTES,
  }
}

export function normalizeFeedbackImage(
  raw: string | null | undefined,
): UserFeedbackImage | null {
  if (!raw || typeof raw !== 'string') return null
  const trimmed = raw.trim()
  if (!trimmed.startsWith('data:image/')) return null
  if (trimmed.length < 32) return null
  return { mime: mimeFromDataUrl(trimmed), dataUrl: trimmed }
}

export function collectImagesForPack(options: {
  screenshotDataUrl?: string | null
  imageDataUrls?: string[]
}): UserFeedbackImage[] {
  const raw = [
    options.screenshotDataUrl,
    ...(options.imageDataUrls ?? []),
  ]
  const out: UserFeedbackImage[] = []
  const seen = new Set<string>()
  for (const item of raw) {
    const img = normalizeFeedbackImage(item)
    if (!img || seen.has(img.dataUrl)) continue
    seen.add(img.dataUrl)
    out.push(img)
    if (out.length >= USER_FEEDBACK_IMAGE_MAX) break
  }
  return out
}

function collectImages(options: BuildUserFeedbackOptions): UserFeedbackImage[] {
  return collectImagesForPack(options)
}

export function buildUserFeedbackPack(
  options: BuildUserFeedbackOptions,
): UserFeedbackPack {
  const category = isUserFeedbackPackCategory(options.category)
    ? options.category
    : 'other'
  const source = isUserFeedbackSource(options.source) ? options.source : 'settings'
  const message = clipFeedbackMessage(options.message)
  const images = collectImages(options)
  const pack: UserFeedbackPack = {
    format: USER_FEEDBACK_FORMAT,
    exportedAt: new Date().toISOString(),
    pocketVersion: pocketVersion(),
    platform: detectDiagnosticPlatform(),
    channelId: diagnosticChannelId(),
    userAgent:
      typeof navigator !== 'undefined'
        ? redactText(navigator.userAgent || '').slice(0, 300)
        : '',
    webhookConfigured: isWebhookConfigured(),
    source,
    category,
    title: resolveFeedbackListTitle({
      sessionAppName: options.session?.appName,
      message,
    }),
    message,
    screenshot: images[0] ?? null,
    images,
    ...(options.session ? { session: options.session } : {}),
    ...(options.journalIssues?.length
      ? { journalIssues: options.journalIssues.slice() }
      : {}),
    ...(options.diagnosticCode ? { diagnosticCode: options.diagnosticCode } : {}),
    ...(options.diagnosticSurface
      ? { diagnosticSurface: options.diagnosticSurface }
      : {}),
    ...(options.diagnosticIntent
      ? { diagnosticIntent: options.diagnosticIntent }
      : {}),
  }
  return ensurePackFits(pack)
}

export function ensureImagesFit<T extends { images: UserFeedbackImage[]; screenshot: UserFeedbackImage | null }>(
  pack: T,
  maxBytes: number,
  serialize: (next: T) => string,
): T {
  let images = pack.images?.length
    ? pack.images.slice()
    : pack.screenshot
      ? [pack.screenshot]
      : []
  let next = { ...pack, images, screenshot: images[0] ?? null }
  while (
    new TextEncoder().encode(serialize(next)).length > maxBytes &&
    images.length
  ) {
    images = images.slice(0, -1)
    next = { ...pack, images, screenshot: images[0] ?? null }
  }
  return next
}

export function ensurePackFits(pack: UserFeedbackPack): UserFeedbackPack {
  const session = pack.session
    ? capFeedbackSessionMessages(
        pack.session,
        (next) =>
          serializeUserFeedbackPack({
            ...pack,
            session: next,
          }),
        USER_FEEDBACK_PACK_MAX_BYTES,
      )
    : undefined
  const withTrace =
    session?.llmTrace && pack.session?.llmTrace
      ? {
          ...pack,
          session: {
            ...session,
            llmTrace: capLlmTraceForFeedback(
              {
                sessionId: session.sessionId,
                detailLevel: session.llmTrace.detailLevel,
                updatedAt: session.endedAt,
                nextSeq: session.llmTrace.calls.at(-1)?.seq ?? 0,
                prefix: session.llmTrace.prefix,
                prefixHash: session.llmTrace.prefixHash,
                events:
                  session.llmTrace.events ||
                  session.llmTrace.calls.map((call) => ({
                    seq: call.seq,
                    kind: call.kind,
                    at: call.at,
                    payload: call.payload,
                  })),
              },
              (next) =>
                serializeUserFeedbackPack({
                  ...pack,
                  session: { ...session, llmTrace: next },
                }),
              USER_FEEDBACK_PACK_MAX_BYTES,
            ),
          },
        }
      : session
        ? { ...pack, session }
        : pack
  const withJournal = withTrace.journalIssues?.length
    ? (() => {
        const capped = capFeedbackJournalIssues(
          withTrace.journalIssues,
          (next) =>
            serializeUserFeedbackPack({
              ...withTrace,
              journalIssues: next,
            }),
          USER_FEEDBACK_PACK_MAX_BYTES,
        )
        if (capped.length === 0) {
          const rest = { ...withTrace }
          delete rest.journalIssues
          return rest
        }
        return { ...withTrace, journalIssues: capped }
      })()
    : withTrace
  return ensureImagesFit(
    withJournal,
    USER_FEEDBACK_PACK_MAX_BYTES,
    serializeUserFeedbackPack,
  )
}

export function serializeUserFeedbackPack(pack: UserFeedbackPack): string {
  return JSON.stringify(pack)
}

export type UserFeedbackSendPath = 'official' | 'login' | 'local'

export function resolveUserFeedbackSendPath(opts: {
  cloudEnabled: boolean
  loggedIn: boolean
  apiBase: string | null
  profile: string
}): UserFeedbackSendPath {
  if (!opts.cloudEnabled) return 'local'
  const base = (opts.apiBase || '').trim()
  if (opts.profile === 'offline' || !base) return 'local'
  if (!opts.loggedIn) return 'login'
  return 'official'
}

/** Never return empty — the send modal treats '' as "no error". */
export function formatFeedbackSendError(err: unknown): string {
  if (err instanceof Error) {
    const msg = err.message.trim()
    if (msg) return msg
    return t('settings.userFeedback.err.sendFailed')
  }
  const raw = String(err ?? '').trim()
  if (raw && raw !== '[object Object]') return raw
  return t('settings.userFeedback.err.sendFailed')
}
