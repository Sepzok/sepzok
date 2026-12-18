import {
  requestHostPermission,
  type HostPermissionStatus,
} from './hostPermissions'
import {
  downscaleImageDataUrl,
  type DownscaleImageOptions,
} from './llm/downscaleImageDataUrl.ts'
import {
  assertImageDataUrlFormat,
  estimateDataUrlBytes,
  LLM_IMAGE_MAX_BYTES,
  LLM_IMAGE_MAX_COUNT,
} from './llm/messageContent.ts'

export type PickImageMode = 'album' | 'camera'

/** Local preview / chat bubble vs share vs LLM egress. */
export type PickImagePurpose = 'display' | 'send' | 'llm'

export type PickPurposeLimits = {
  maxEdge: number
  jpegQuality: number
  maxBytes: number
  skipBelowBytes: number
}

export const PICK_PURPOSE_LIMITS: Record<PickImagePurpose, PickPurposeLimits> = {
  display: {
    maxEdge: 2560,
    jpegQuality: 0.86,
    maxBytes: 16 * 1024 * 1024,
    skipBelowBytes: 1.5 * 1024 * 1024,
  },
  send: {
    maxEdge: 1920,
    jpegQuality: 0.82,
    maxBytes: 8 * 1024 * 1024,
    skipBelowBytes: 800 * 1024,
  },
  llm: {
    maxEdge: 1536,
    jpegQuality: 0.82,
    maxBytes: LLM_IMAGE_MAX_BYTES,
    skipBelowBytes: 400 * 1024,
  },
}

export function resolvePickPurpose(raw: unknown): PickImagePurpose {
  if (raw === 'display' || raw === 'send' || raw === 'llm') return raw
  return 'llm'
}

export type PickedImage = {
  id: string
  mime: string
  dataUrl: string
  name?: string
}

export class PickImageError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'PickImageError'
  }
}

/** Phone camera originals often exceed the 4MB LLM cap; shrink first. */
export const PICK_IMAGE_RAW_MAX_BYTES = 32 * 1024 * 1024

export function assertReadableImageFile(file: File): void {
  if (!file.type.startsWith('image/')) {
    throw new PickImageError('请选择图片文件')
  }
  if (
    file.type === 'image/heic' ||
    file.type === 'image/heif' ||
    /\.heic$/i.test(file.name) ||
    /\.heif$/i.test(file.name)
  ) {
    throw new PickImageError('暂不支持 HEIC/HEIF，请改用 JPG 或 PNG')
  }
  if (file.size === 0) {
    throw new PickImageError('图片文件为空，请重试')
  }
  if (file.size > PICK_IMAGE_RAW_MAX_BYTES) {
    throw new PickImageError('图片过大，请换一张较小的照片')
  }
}

/** Delay before treating window focus (no change) as cancel — Android WebView races change. */
export const PICK_INPUT_FOCUS_CANCEL_MS = 1500

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result)
      else reject(new PickImageError('读取图片失败'))
    }
    reader.onerror = () => reject(new PickImageError('读取图片失败'))
    reader.readAsDataURL(file)
  })
}

function mimeFromDataUrl(dataUrl: string, fallback = 'image/jpeg'): string {
  const m = /^data:(image\/[a-z0-9.+-]+);/i.exec(dataUrl)
  if (m?.[1]) return m[1]
  if (dataUrl.startsWith('data:image/jpeg') || dataUrl.startsWith('data:image/jpg')) {
    return 'image/jpeg'
  }
  if (dataUrl.startsWith('data:image/png')) return 'image/png'
  if (dataUrl.startsWith('data:image/webp')) return 'image/webp'
  return fallback
}

function tooLargeMessage(purpose: PickImagePurpose, maxBytes: number): string {
  if (purpose === 'llm') return '图片过大（压缩后仍超过约 4MB）'
  const mb = Math.max(1, Math.round(maxBytes / (1024 * 1024)))
  return `图片过大（压缩后仍超过约 ${mb}MB）`
}

/** Validate + downscale. LLM purpose keeps the 4MB egress cap; display does not. */
async function normalizePickedDataUrl(
  dataUrl: string,
  options?: {
    purpose?: PickImagePurpose
    downscale?: DownscaleImageOptions
  },
): Promise<{
  dataUrl: string
  mime: string
}> {
  const purpose = resolvePickPurpose(options?.purpose)
  const limits = PICK_PURPOSE_LIMITS[purpose]
  assertImageDataUrlFormat(dataUrl)
  const before = estimateDataUrlBytes(dataUrl)
  const downscale: DownscaleImageOptions = {
    maxEdge: limits.maxEdge,
    jpegQuality: limits.jpegQuality,
    skipBelowBytes: limits.skipBelowBytes,
    ...options?.downscale,
  }
  let next = await downscaleImageDataUrl(dataUrl, downscale)
  assertImageDataUrlFormat(next)
  if (estimateDataUrlBytes(next) > limits.maxBytes) {
    next = await downscaleImageDataUrl(dataUrl, {
      ...downscale,
      maxEdge: Math.min(downscale.maxEdge ?? limits.maxEdge, 1280),
      jpegQuality: Math.min(downscale.jpegQuality ?? limits.jpegQuality, 0.72),
      skipBelowBytes: 0,
    })
    assertImageDataUrlFormat(next)
  }
  if (estimateDataUrlBytes(next) > limits.maxBytes) {
    throw new PickImageError(tooLargeMessage(purpose, limits.maxBytes))
  }
  if (next === dataUrl || estimateDataUrlBytes(next) >= before) {
    return { dataUrl, mime: mimeFromDataUrl(dataUrl) }
  }
  return { dataUrl: next, mime: mimeFromDataUrl(next, 'image/jpeg') }
}

async function filesFromInput(inputEl: HTMLInputElement): Promise<File[]> {
  return new Promise((resolve, reject) => {
    let settled = false
    const finish = (files: File[]) => {
      if (settled) return
      settled = true
      inputEl.removeEventListener('change', onChange)
      window.removeEventListener('focus', onFocus)
      resolve(files)
    }
    const onChange = () => {
      const list = inputEl.files ? Array.from(inputEl.files) : []
      finish(list)
    }
    const onFocus = () => {
      // Cancel path: some browsers fire focus without change.
      // Keep delay long enough that Android album/camera change can win the race.
      window.setTimeout(() => {
        if (!settled) finish([])
      }, PICK_INPUT_FOCUS_CANCEL_MS)
    }
    inputEl.addEventListener('change', onChange, { once: true })
    window.addEventListener('focus', onFocus, { once: true })
    try {
      inputEl.click()
    } catch (err) {
      settled = true
      inputEl.removeEventListener('change', onChange)
      window.removeEventListener('focus', onFocus)
      reject(
        err instanceof Error
          ? err
          : new PickImageError('无法打开图片选择器'),
      )
    }
  })
}

/**
 * Request host permission (Android shell) then open the given file input.
 * Desktop / unsupported → proceed to system file picker.
 */
export async function pickImageFiles(options: {
  mode: PickImageMode
  inputEl: HTMLInputElement
  /** Remaining slots (default LLM_IMAGE_MAX_COUNT). */
  maxCount?: number
  /** display = album/camera UI; send = share; llm = Studio / model egress (default). */
  purpose?: PickImagePurpose
  /** Override Studio LLM downscale (feedback uses a tighter budget). */
  downscale?: DownscaleImageOptions
  /**
   * Album Photo Picker / onShowFileChooser does not need media_images.
   * Default true for Studio attach; pocket.media album passes false.
   */
  requestPermission?: boolean
}): Promise<PickedImage[]> {
  const { mode, inputEl } = options
  const maxCount = options.maxCount ?? LLM_IMAGE_MAX_COUNT
  const requestPermission = options.requestPermission !== false
  const purpose = resolvePickPurpose(options.purpose)

  if (requestPermission) {
    if (mode === 'album') {
      const status: HostPermissionStatus =
        await requestHostPermission('media_images')
      if (status === 'prompt') {
        throw new PickImageError('需允许访问照片才能从相册选图')
      }
    } else {
      const status: HostPermissionStatus = await requestHostPermission('camera')
      if (status === 'prompt') {
        throw new PickImageError('需允许使用相机才能拍照上传')
      }
    }
  }

  if (mode === 'camera') {
    inputEl.setAttribute('accept', 'image/*')
    inputEl.setAttribute('capture', 'environment')
    inputEl.removeAttribute('multiple')
  } else {
    inputEl.setAttribute('accept', 'image/*')
    inputEl.removeAttribute('capture')
    if (maxCount > 1) inputEl.setAttribute('multiple', '')
    else inputEl.removeAttribute('multiple')
  }

  inputEl.value = ''
  const files = await filesFromInput(inputEl)
  if (!files.length) return []

  const limited = files.slice(0, Math.max(1, maxCount))
  const out: PickedImage[] = []
  for (const file of limited) {
    out.push(await pickedImageFromFile(file, { purpose, downscale: options.downscale }))
  }
  return out
}

/** Read image files from a paste / drop FileList without permission prompts. */
export async function imagesFromFileList(
  fileList: FileList | File[],
  maxCount = LLM_IMAGE_MAX_COUNT,
  purpose: PickImagePurpose = 'llm',
): Promise<PickedImage[]> {
  const files = Array.from(fileList)
    .filter((f) => f.type.startsWith('image/'))
    .slice(0, maxCount)
  if (!files.length) return []
  const out: PickedImage[] = []
  for (const file of files) {
    out.push(await pickedImageFromFile(file, { purpose }))
  }
  return out
}

async function pickedImageFromFile(
  file: File,
  options?: {
    purpose?: PickImagePurpose
    downscale?: DownscaleImageOptions
  },
): Promise<PickedImage> {
  assertReadableImageFile(file)
  const rawUrl = await readFileAsDataUrl(file)
  let normalized: { dataUrl: string; mime: string }
  try {
    normalized = await normalizePickedDataUrl(rawUrl, options)
  } catch (err) {
    throw new PickImageError(err instanceof Error ? err.message : '图片无效')
  }
  return {
    id: `img_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    mime: normalized.mime || file.type || 'image/jpeg',
    dataUrl: normalized.dataUrl,
    name: file.name || undefined,
  }
}

/** Studio attach from a host screenshot data URL (same downscale as album). */
export async function pickedImageFromDataUrl(
  dataUrl: string,
  name = 'screenshot.jpg',
  purpose: PickImagePurpose = 'llm',
): Promise<PickedImage | null> {
  try {
    const normalized = await normalizePickedDataUrl(dataUrl, { purpose })
    return {
      id: `img_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      mime: normalized.mime,
      dataUrl: normalized.dataUrl,
      name,
    }
  } catch {
    return null
  }
}
