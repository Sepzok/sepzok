/** Host ↔ sandboxed preview capture (postMessage; no allow-same-origin). */

import { captureVisibleFromNative } from '../diagnostics/screenshotFeedback.ts'

export const PREVIEW_CAPTURE_HOST_SOURCE = 'sepzok-host'
export const PREVIEW_CAPTURE_TYPE = 'preview-capture'
export const PREVIEW_CAPTURE_PREVIEW_SOURCE = 'sepzok-preview'
export const PREVIEW_CAPTURE_RESULT_TYPE = 'preview-capture-result'

export const PREVIEW_CAPTURE_TIMEOUT_MS = 4000
/** Junk / 1×1 placeholders. Real preview JPEGs are larger. */
export const CAPTURE_MIN_BYTES = 800
/** Luma variance below this is treated as a blank foreignObject / white frame. */
export const CAPTURE_BLANK_LUMA_VARIANCE = 12

/** Capture while the agent is waiting for feedback; not while it is still writing. */
export function canStartStudioCapture(opts: {
  busy: boolean
  captureBusy: boolean
  captureImage: boolean
}): boolean {
  return !opts.busy && !opts.captureBusy && !opts.captureImage
}

export function isPreviewCaptureRequest(data: unknown): data is { id: number } {
  if (!data || typeof data !== 'object') return false
  const row = data as { source?: unknown; type?: unknown; id?: unknown }
  return (
    row.source === PREVIEW_CAPTURE_HOST_SOURCE &&
    row.type === PREVIEW_CAPTURE_TYPE &&
    typeof row.id === 'number' &&
    Number.isFinite(row.id)
  )
}

export function parsePreviewCaptureResult(
  data: unknown,
): { id: number; dataUrl: string | null } | null {
  if (!data || typeof data !== 'object') return null
  const row = data as {
    source?: unknown
    type?: unknown
    id?: unknown
    dataUrl?: unknown
  }
  if (
    row.source !== PREVIEW_CAPTURE_PREVIEW_SOURCE ||
    row.type !== PREVIEW_CAPTURE_RESULT_TYPE ||
    typeof row.id !== 'number' ||
    !Number.isFinite(row.id)
  ) {
    return null
  }
  if (typeof row.dataUrl !== 'string') return { id: row.id, dataUrl: null }
  const url = row.dataUrl.trim()
  return {
    id: row.id,
    dataUrl: url.startsWith('data:image/') ? url : null,
  }
}

export function capturePayloadBytes(dataUrl: string): number {
  const comma = dataUrl.indexOf(',')
  const b64 = comma >= 0 ? dataUrl.slice(comma + 1) : dataUrl
  return Math.floor((b64.length * 3) / 4)
}

export function captureLumaVariance(
  data: Uint8ClampedArray,
  stride = 16,
): number {
  let n = 0
  let sum = 0
  let sum2 = 0
  const step = Math.max(1, stride) * 4
  for (let i = 0; i + 3 < data.length; i += step) {
    const y = 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2]
    sum += y
    sum2 += y * y
    n += 1
  }
  if (n < 8) return 0
  const mean = sum / n
  return sum2 / n - mean * mean
}

export function captureLooksBlank(data: Uint8ClampedArray): boolean {
  return captureLumaVariance(data) < CAPTURE_BLANK_LUMA_VARIANCE
}

export function waitAnimationFrames(
  count: number,
  raf: (cb: FrameRequestCallback) => number = requestAnimationFrame,
): Promise<void> {
  const n = Math.max(0, Math.floor(count))
  return new Promise((resolve) => {
    const step = (left: number) => {
      if (left <= 0) {
        resolve()
        return
      }
      raf(() => step(left - 1))
    }
    step(n)
  })
}

export async function sampleCapturePixels(
  dataUrl: string,
): Promise<Uint8ClampedArray | null> {
  if (typeof document === 'undefined' || typeof Image === 'undefined') {
    return null
  }
  return new Promise((resolve) => {
    const img = new Image()
    img.onload = () => {
      try {
        const w = Math.max(1, Math.min(64, img.naturalWidth || img.width || 1))
        const h = Math.max(1, Math.min(64, img.naturalHeight || img.height || 1))
        const canvas = document.createElement('canvas')
        canvas.width = w
        canvas.height = h
        const ctx = canvas.getContext('2d')
        if (!ctx) {
          resolve(null)
          return
        }
        ctx.drawImage(img, 0, 0, w, h)
        resolve(ctx.getImageData(0, 0, w, h).data)
      } catch {
        resolve(null)
      }
    }
    img.onerror = () => resolve(null)
    img.src = dataUrl
  })
}

export async function acceptCaptureDataUrl(
  dataUrl: string | null,
  opts?: { sample?: (url: string) => Promise<Uint8ClampedArray | null> },
): Promise<string | null> {
  if (!dataUrl || !dataUrl.startsWith('data:image/')) return null
  if (capturePayloadBytes(dataUrl) < CAPTURE_MIN_BYTES) return null
  const sample = opts?.sample ?? sampleCapturePixels
  const pixels = await sample(dataUrl)
  if (!pixels) return null
  if (captureLooksBlank(pixels)) return null
  return dataUrl
}

/**
 * Create preview portals the iframe into the create pane, so it is not under
 * `.studio-preview-host`. Prefer that pane, then the in-tree host.
 */
export const STUDIO_PREVIEW_IFRAME_SELECTORS = [
  '.studio-create-preview-pane iframe.preview-frame',
  '.studio-preview-host iframe.preview-frame',
  '.preview-float-host iframe.preview-frame',
] as const

export function findStudioPreviewIframe(
  query: (sel: string) => HTMLIFrameElement | null = (sel) =>
    typeof document === 'undefined'
      ? null
      : document.querySelector<HTMLIFrameElement>(sel),
): HTMLIFrameElement | null {
  for (const sel of STUDIO_PREVIEW_IFRAME_SELECTORS) {
    const el = query(sel)
    if (el) return el
  }
  return null
}

export function requestIframePreviewCapture(
  iframe: HTMLIFrameElement,
  timeoutMs = PREVIEW_CAPTURE_TIMEOUT_MS,
): Promise<string | null> {
  const win = iframe.contentWindow
  if (!win) return Promise.resolve(null)
  const id = Date.now() + Math.random()
  return new Promise((resolve) => {
    let done = false
    const finish = (url: string | null) => {
      if (done) return
      done = true
      window.removeEventListener('message', onMessage)
      window.clearTimeout(timer)
      resolve(url)
    }
    const onMessage = (event: MessageEvent) => {
      if (event.source !== win) return
      const parsed = parsePreviewCaptureResult(event.data)
      if (!parsed || parsed.id !== id) return
      finish(parsed.dataUrl)
    }
    const timer = window.setTimeout(() => finish(null), timeoutMs)
    window.addEventListener('message', onMessage)
    try {
      win.postMessage(
        {
          source: PREVIEW_CAPTURE_HOST_SOURCE,
          type: PREVIEW_CAPTURE_TYPE,
          id,
        },
        '*',
      )
    } catch {
      finish(null)
    }
  })
}

export async function captureStudioPreview(opts?: {
  iframe?: HTMLIFrameElement | null
  hide?: HTMLElement[]
}): Promise<string | null> {
  const iframe = opts?.iframe ?? findStudioPreviewIframe()
  if (iframe) {
    const shot = await acceptCaptureDataUrl(
      await requestIframePreviewCapture(iframe),
    )
    if (shot) return shot
  }
  const hide =
    opts?.hide ??
    Array.from(
      document.querySelectorAll<HTMLElement>('[data-pocket-studio-chrome]'),
    )
  const prev = hide.map((el) => {
    const visibility = el.style.visibility
    el.style.visibility = 'hidden'
    return { el, visibility }
  })
  try {
    await waitAnimationFrames(2)
    return acceptCaptureDataUrl(captureVisibleFromNative())
  } finally {
    for (const row of prev) row.el.style.visibility = row.visibility
  }
}
