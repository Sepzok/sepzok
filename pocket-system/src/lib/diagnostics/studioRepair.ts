/**
 * Studio → official Ops repair pack.
 * Same intake path as user feedback (/v1/diagnostics/intake).
 * First send requires an explicit local grant (app source goes to official Ops).
 */

import type { PocketApp } from '../../types.ts'
import { t } from '../i18n/runtime.ts'
import {
  downscaleImageDataUrl,
  type DownscaleImageOptions,
} from '../llm/downscaleImageDataUrl.ts'
import { redactText } from './redact.ts'
import {
  isRepairScreenshotEnough,
  longEdge,
  readDevicePixelSize,
  repairImageMaxEdge,
  type PixelSize,
} from './repairImageFit.ts'
import { hostStorageGet, hostStorageRemove, hostStorageSet } from '../hostStorage.ts'
import {
  classifyCodePackFile,
  isCodePackImagePayload,
  summarizeCodePackFiles,
  utf8ByteLength,
  type CodePackOmitReason,
  type CodePackOmittedFile,
  type CodePackFileSummary,
} from './codePackGate.ts'
import type { FeedbackSessionSnapshot } from './feedbackSession.ts'
import {
  clipFeedbackMessage,
  normalizeFeedbackImage,
  USER_FEEDBACK_IMAGE_JPEG_QUALITY,
  USER_FEEDBACK_IMAGE_MAX,
  USER_FEEDBACK_IMAGE_SKIP_BYTES,
  validateFeedbackMessage,
  type UserFeedbackImage,
} from './userFeedback.ts'
import {
  detectDiagnosticPlatform,
  diagnosticChannelId,
} from './diagnosticContext.ts'

export const STUDIO_REPAIR_FORMAT = 'pocket-studio-repair-v1' as const
export const STUDIO_REPAIR_SOURCE = 'studio-repair' as const
export const STUDIO_REPAIR_CATEGORY = 'repair' as const

const AUTH_KEY = 'sepzok.studio.officialRepairAuthorized'

/** Stay under cloud maxDiagnosticBytes (2MB default) with envelope room. */
export const STUDIO_REPAIR_PACK_MAX_BYTES = 1_500_000
const CREATE_PROMPT_MAX = 2000
const ERROR_MAX = 8
const ERROR_LINE_MAX = 300

export type StudioRepairOmitReason = CodePackOmitReason
export type StudioRepairOmittedFile = CodePackOmittedFile
export type StudioRepairFileSummary = CodePackFileSummary

export {
  classifyCodePackFile as classifyRepairFile,
  isCodePackImagePayload as isRepairImagePayload,
  summarizeCodePackFiles as summarizeStudioRepairFiles,
  utf8ByteLength,
}

export type OfficialRepairGate =
  | { ok: true }
  | { ok: false; reason: 'login' | 'offline' }

export interface StudioRepairPack {
  format: typeof STUDIO_REPAIR_FORMAT
  exportedAt: string
  pocketVersion: string
  platform: string
  channelId: string
  source: typeof STUDIO_REPAIR_SOURCE
  category: typeof STUDIO_REPAIR_CATEGORY
  message: string
  app: {
    id: string
    name: string
    description: string
    entry: string
    createPrompt?: string
    requestedCapabilities?: PocketApp['requestedCapabilities']
    files: Record<string, string>
  }
  omittedFiles: StudioRepairOmittedFile[]
  includedFileCount: number
  errors: string[]
  screenshot: UserFeedbackImage | null
  images: UserFeedbackImage[]
  /** Optional creation-session projection (user checked attach). */
  session?: FeedbackSessionSnapshot
}

export function isOfficialRepairAuthorized(): boolean {
  try {
    if (typeof localStorage === 'undefined') return false
    return hostStorageGet(AUTH_KEY) === '1'
  } catch {
    return false
  }
}

export function setOfficialRepairAuthorized(enabled: boolean): void {
  if (typeof localStorage === 'undefined') {
    throw new Error('localStorage unavailable')
  }
  if (enabled) hostStorageSet(AUTH_KEY, '1')
  else hostStorageRemove(AUTH_KEY)
}

export function resolveOfficialRepairGate(opts: {
  loggedIn: boolean
  profile: string
  apiBase: string | null
}): OfficialRepairGate {
  const base = (opts.apiBase || '').trim()
  if (opts.profile === 'offline' || !base) return { ok: false, reason: 'offline' }
  if (!opts.loggedIn) return { ok: false, reason: 'login' }
  return { ok: true }
}

function clipErrors(raw: string[] | undefined): string[] {
  const out: string[] = []
  for (const item of raw || []) {
    const line = redactText(String(item || '')).trim().slice(0, ERROR_LINE_MAX)
    if (!line) continue
    out.push(line)
    if (out.length >= ERROR_MAX) break
  }
  return out
}

function collectImages(options: {
  screenshotDataUrl?: string | null
  imageDataUrls?: string[]
}): UserFeedbackImage[] {
  const out: UserFeedbackImage[] = []
  const seen = new Set<string>()
  for (const item of [options.screenshotDataUrl, ...(options.imageDataUrls ?? [])]) {
    const img = normalizeFeedbackImage(item)
    if (!img || seen.has(img.dataUrl)) continue
    seen.add(img.dataUrl)
    out.push(img)
    if (out.length >= USER_FEEDBACK_IMAGE_MAX) break
  }
  return out
}

function serializeRepairPack(pack: StudioRepairPack): string {
  return JSON.stringify(pack)
}

function dropLargestIncluded(
  files: Record<string, string>,
  omitted: StudioRepairOmittedFile[],
): boolean {
  const entries = Object.entries(files)
  if (!entries.length) return false
  const images = entries.filter(([path, text]) =>
    isCodePackImagePayload(path, text),
  )
  const pool = images.length ? images : entries
  let largestPath = ''
  let largestBytes = -1
  for (const [path, text] of pool) {
    const bytes = utf8ByteLength(text)
    if (bytes > largestBytes) {
      largestBytes = bytes
      largestPath = path
    }
  }
  if (!largestPath) return false
  omitted.push({ path: largestPath, bytes: largestBytes, reason: 'budget' })
  delete files[largestPath]
  return true
}

export function repairImageDownscaleOptions(input?: {
  device?: PixelSize
  image?: PixelSize
}): DownscaleImageOptions {
  const device = input?.device ?? readDevicePixelSize()
  return {
    maxEdge: repairImageMaxEdge({ device, image: input?.image }),
    jpegQuality: USER_FEEDBACK_IMAGE_JPEG_QUALITY,
    skipBelowBytes: USER_FEEDBACK_IMAGE_SKIP_BYTES,
  }
}

async function probeRepairImageSize(
  dataUrl: string,
  probe?: DownscaleImageOptions['probeSize'],
): Promise<PixelSize | null> {
  if (probe) return probe(dataUrl)
  if (typeof Image === 'undefined') return null
  try {
    const img = new Image()
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve()
      img.onerror = () => reject(new Error('probe'))
      img.src = dataUrl
    })
    return {
      width: img.naturalWidth || img.width || 1,
      height: img.naturalHeight || img.height || 1,
    }
  } catch {
    return null
  }
}

/** Compress a repair attach only when this phone still needs more / fewer pixels. */
export async function prepareRepairImage(
  dataUrl: string,
  options: DownscaleImageOptions & { device?: PixelSize } = {},
): Promise<{ dataUrl: string; enough: boolean }> {
  const device = options.device ?? readDevicePixelSize()
  const image = await probeRepairImageSize(dataUrl, options.probeSize)
  const enough = image ? isRepairScreenshotEnough({ device, image }) : true
  const maxEdge = enough && image
    ? longEdge(image)
    : repairImageMaxEdge({ device, ...(image ? { image } : {}) })
  const next = await downscaleImageDataUrl(dataUrl, {
    ...repairImageDownscaleOptions({ device, image: image ?? undefined }),
    maxEdge,
    ...options,
  })
  return { dataUrl: next, enough }
}

async function prepareRepairFile(
  path: string,
  raw: string,
  downscale?: DownscaleImageOptions,
): Promise<string> {
  if (isCodePackImagePayload(path, raw) && /^data:image\//i.test(raw.trim())) {
    return downscaleImageDataUrl(raw, {
      ...repairImageDownscaleOptions(),
      ...downscale,
    })
  }
  return redactText(raw)
}

export async function buildStudioRepairPack(options: {
  app: Pick<
    PocketApp,
    | 'id'
    | 'name'
    | 'description'
    | 'entry'
    | 'files'
    | 'createPrompt'
    | 'requestedCapabilities'
  >
  message: string
  screenshotDataUrl?: string | null
  imageDataUrls?: string[]
  errors?: string[]
  downscale?: DownscaleImageOptions
  session?: FeedbackSessionSnapshot
}): Promise<StudioRepairPack> {
  const message = clipFeedbackMessage(options.message)
  const summary = summarizeCodePackFiles(options.app.files)
  const files: Record<string, string> = {}
  for (const row of summary.included) {
    const raw = options.app.files?.[row.path]
    if (typeof raw !== 'string') continue
    files[row.path] = await prepareRepairFile(row.path, raw, options.downscale)
  }
  const omitted = summary.omitted.slice()
  const images = collectImages({
    screenshotDataUrl: options.screenshotDataUrl,
    imageDataUrls: options.imageDataUrls,
  })
  const createPrompt = redactText(String(options.app.createPrompt || ''))
    .trim()
    .slice(0, CREATE_PROMPT_MAX)

  const pack: StudioRepairPack = {
    format: STUDIO_REPAIR_FORMAT,
    exportedAt: new Date().toISOString(),
    pocketVersion: '1.0.0',
    platform: detectDiagnosticPlatform(),
    channelId: diagnosticChannelId(),
    source: STUDIO_REPAIR_SOURCE,
    category: STUDIO_REPAIR_CATEGORY,
    message,
    app: {
      id: String(options.app.id || ''),
      name: String(options.app.name || '').trim(),
      description: redactText(String(options.app.description || '')).trim(),
      entry: String(options.app.entry || ''),
      ...(createPrompt ? { createPrompt } : {}),
      ...(options.app.requestedCapabilities?.length
        ? { requestedCapabilities: options.app.requestedCapabilities }
        : {}),
      files,
    },
    omittedFiles: omitted,
    includedFileCount: Object.keys(files).length,
    errors: clipErrors(options.errors),
    screenshot: images[0] ?? null,
    images,
    ...(options.session ? { session: options.session } : {}),
  }

  while (
    utf8ByteLength(serializeRepairPack(pack)) > STUDIO_REPAIR_PACK_MAX_BYTES &&
    Object.keys(pack.app.files).length
  ) {
    if (!dropLargestIncluded(pack.app.files, pack.omittedFiles)) break
    pack.includedFileCount = Object.keys(pack.app.files).length
  }
  // Prefer keeping code; drop oldest session messages if still over budget.
  while (
    options.session &&
    pack.session?.messages?.length &&
    utf8ByteLength(serializeRepairPack(pack)) > STUDIO_REPAIR_PACK_MAX_BYTES
  ) {
    pack.session = {
      ...pack.session,
      messages: pack.session.messages.slice(1),
      messageCount: Math.max(0, (pack.session.messageCount || 1) - 1),
      truncated: true,
    }
  }
  return pack
}

export function validateStudioRepairSend(options: {
  message: string
  includedFileCount: number
}): { ok: true } | { ok: false; error: string } {
  const messageCheck = validateFeedbackMessage(options.message)
  if (messageCheck.ok === false) return messageCheck
  if (options.includedFileCount <= 0) {
    return { ok: false, error: t('studio.repair.err.noFiles') }
  }
  return { ok: true }
}

export function studioRepairPackOverLimit(pack: StudioRepairPack): boolean {
  return utf8ByteLength(serializeRepairPack(pack)) > STUDIO_REPAIR_PACK_MAX_BYTES
}
