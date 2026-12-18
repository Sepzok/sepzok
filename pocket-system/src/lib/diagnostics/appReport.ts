/**
 * Host-owned light-app report pack (生成 / 运行 / 库 / 打包模板).
 * Same intake as user feedback; not written into generated app HTML.
 */

import type { PocketApp } from '../../types.ts'
import type { AppOrigin } from '../officialTemplates/types.ts'
import { t } from '../i18n/runtime.ts'
import { redactText } from './redact.ts'
import {
  clipFeedbackMessage,
  collectImagesForPack,
  ensureImagesFit,
  resolveUserFeedbackSendPath,
  USER_FEEDBACK_IMAGE_MAX,
  USER_FEEDBACK_MESSAGE_MAX,
  USER_FEEDBACK_PACK_MAX_BYTES,
  type UserFeedbackImage,
  type UserFeedbackSendPath,
} from './userFeedback.ts'
import {
  detectDiagnosticPlatform,
  diagnosticChannelId,
} from './diagnosticContext.ts'

export const APP_REPORT_FORMAT = 'sepzok-app-report-v1' as const
export const GENERATION_REPORT_FORMAT = 'generation_report' as const
export const APP_REPORT_SOURCE = 'app-report' as const

export const APP_REPORT_CATEGORIES = [
  'generation',
  'illegal',
  'fraud',
  'rights',
  'other',
] as const
export type AppReportCategory = (typeof APP_REPORT_CATEGORIES)[number]

export const APP_REPORT_SURFACES = [
  'studio',
  'run',
  'library',
  'player',
] as const
export type AppReportSurface = (typeof APP_REPORT_SURFACES)[number]

export const APP_REPORT_PROVENANCES = ['official', 'builtin', 'self'] as const
export type AppReportProvenance = (typeof APP_REPORT_PROVENANCES)[number]

export function isAppReportCategory(value: unknown): value is AppReportCategory {
  return (
    typeof value === 'string' &&
    (APP_REPORT_CATEGORIES as readonly string[]).includes(value)
  )
}

export function isAppReportSurface(value: unknown): value is AppReportSurface {
  return (
    typeof value === 'string' &&
    (APP_REPORT_SURFACES as readonly string[]).includes(value)
  )
}

export function appReportProvenance(
  origin: AppOrigin | undefined,
): AppReportProvenance {
  if (!origin) return 'self'
  if (origin.type === 'official-trial') {
    return origin.source === 'builtin' ? 'builtin' : 'official'
  }
  if (origin.type === 'official-copy' || origin.type === 'legacy-preset') {
    return 'official'
  }
  return 'self'
}

export function appReportFileNames(files: PocketApp['files'] | undefined): string[] {
  return Object.keys(files || {})
    .filter((name) => name.trim())
    .sort((a, b) => a.localeCompare(b))
    .slice(0, 40)
}

export type AppReportSendPath = UserFeedbackSendPath

export const APP_REPORT_INTENTS = ['report', 'trace'] as const
export type AppReportIntent = (typeof APP_REPORT_INTENTS)[number]

export type AppReportDraft = {
  intent?: AppReportIntent
  message?: string
  detail?: string
}

export const APP_REPORT_DETAIL_MAX = 4000

export function isAppReportIntent(value: unknown): value is AppReportIntent {
  return (
    typeof value === 'string' &&
    (APP_REPORT_INTENTS as readonly string[]).includes(value)
  )
}

export function clipAppReportDetail(raw: string | undefined): string {
  return redactText(String(raw || '')).trim().slice(0, APP_REPORT_DETAIL_MAX)
}

export function resolveAppReportSendPath(opts: {
  cloudEnabled: boolean
  loggedIn: boolean
  apiBase: string | null
  profile: string
}): AppReportSendPath {
  return resolveUserFeedbackSendPath(opts)
}

export function validateAppReportForm(input: {
  category: AppReportCategory
  message: string
}): { ok: true; message: string } | { ok: false; error: string } {
  const message = clipFeedbackMessage(input.message)
  if (input.category === 'other' && !message) {
    return { ok: false, error: t('studio.report.reasonRequired') }
  }
  return {
    ok: true,
    message: message || t(`studio.report.category.${input.category}`),
  }
}

export interface AppReportPack {
  format: typeof APP_REPORT_FORMAT
  exportedAt: string
  pocketVersion: string
  platform: string
  channelId: string
  source: typeof APP_REPORT_SOURCE
  surface: AppReportSurface
  category: AppReportCategory
  message: string
  app: {
    id: string
    name: string
    provenance: AppReportProvenance
    fileNames: string[]
  }
  screenshot: UserFeedbackImage | null
  images: UserFeedbackImage[]
  /** Process / tool dump for official intake; not shown as the user note. */
  detail?: string
  intent?: AppReportIntent
}

export function buildAppReportPack(input: {
  app: Pick<PocketApp, 'id' | 'name' | 'origin' | 'files'>
  surface: AppReportSurface
  category: AppReportCategory
  message: string
  imageDataUrls?: string[]
  detail?: string
  intent?: AppReportIntent
}): AppReportPack {
  const category = isAppReportCategory(input.category) ? input.category : 'other'
  const checked = validateAppReportForm({
    category,
    message: input.message,
  })
  const message = checked.ok
    ? checked.message
    : t(`studio.report.category.${category}`)
  const images = collectImagesForPack({ imageDataUrls: input.imageDataUrls })
  const detail = clipAppReportDetail(input.detail)
  const pack: AppReportPack = {
    format: APP_REPORT_FORMAT,
    exportedAt: new Date().toISOString(),
    pocketVersion: '1.0.0',
    platform: detectDiagnosticPlatform(),
    channelId: diagnosticChannelId(),
    source: APP_REPORT_SOURCE,
    surface: isAppReportSurface(input.surface) ? input.surface : 'run',
    category,
    message,
    app: {
      id: String(input.app.id || '').slice(0, 80),
      name: redactText(String(input.app.name || '')).slice(0, 80),
      provenance: appReportProvenance(input.app.origin),
      fileNames: appReportFileNames(input.app.files),
    },
    screenshot: images[0] ?? null,
    images,
    ...(detail ? { detail } : {}),
    ...(isAppReportIntent(input.intent) ? { intent: input.intent } : {}),
  }
  return ensureImagesFit(pack, USER_FEEDBACK_PACK_MAX_BYTES, serializeAppReportPack)
}

export function serializeAppReportPack(pack: AppReportPack): string {
  return JSON.stringify(pack)
}

/** Legacy Studio reporter → same intake as the host report modal. */
export function wrapGenerationReportPack(input: {
  appId?: string
  appName?: string
  reason?: string
}): AppReportPack {
  return buildAppReportPack({
    app: {
      id: input.appId || '',
      name: input.appName || '',
      files: {},
    },
    surface: 'studio',
    category: 'generation',
    message: input.reason || '',
  })
}

export const APP_REPORT_IMAGE_MAX = USER_FEEDBACK_IMAGE_MAX
export const APP_REPORT_MESSAGE_MAX = USER_FEEDBACK_MESSAGE_MAX

export type OpenAppReportOpts = {
  app: PocketApp
  surface: AppReportSurface
  draft?: AppReportDraft
}

type OpenHandler = (opts: OpenAppReportOpts) => void
let openHandler: OpenHandler | null = null

export function bindAppReportHost(handler: OpenHandler): () => void {
  openHandler = handler
  return () => {
    if (openHandler === handler) openHandler = null
  }
}

export function requestOpenAppReport(opts: OpenAppReportOpts): void {
  openHandler?.(opts)
}
