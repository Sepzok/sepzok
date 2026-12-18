import { isNativeShell } from '../a2hs.ts'
import { LLM_IMAGE_MAX_COUNT } from '../llm/messageContent.ts'
import {
  PICK_PURPOSE_LIMITS,
  PickImageError,
  pickImageFiles,
  pickedImageFromDataUrl,
  resolvePickPurpose,
  type PickImageMode,
} from '../pickImageFiles.ts'
import { canHostScanQr, hostScanQr } from './hostQrScan.ts'

/** Host picker after postMessage: native shell always; browser top window for dev parity. */
export function canHostMediaPick(): boolean {
  try {
    if (isNativeShell()) return true
    if (typeof window === 'undefined') return false
    return window.top === window
  } catch {
    return false
  }
}

export type MediaBridgeRequest = {
  source: 'sepzok-media'
  type: 'request'
  id: number
  method: string
  params?: Record<string, unknown>
}

const MEDIA_BRIDGE_METHODS = new Set([
  'getCapabilities',
  'pick',
  'ingest',
  'scanQr',
])

export function isMediaBridgeRequest(data: unknown): data is MediaBridgeRequest {
  if (!data || typeof data !== 'object') return false
  const d = data as MediaBridgeRequest
  return (
    d.source === 'sepzok-media' &&
    d.type === 'request' &&
    typeof d.id === 'number' &&
    typeof d.method === 'string' &&
    MEDIA_BRIDGE_METHODS.has(d.method)
  )
}

const HOST_INPUT_ID = 'pocket-host-media-pick'

function hostPickInput(): HTMLInputElement {
  let el = document.getElementById(HOST_INPUT_ID) as HTMLInputElement | null
  if (!el) {
    el = document.createElement('input')
    el.id = HOST_INPUT_ID
    el.type = 'file'
    el.tabIndex = -1
    el.setAttribute('aria-hidden', 'true')
    el.style.cssText =
      'position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);border:0;opacity:0'
    document.body.appendChild(el)
  }
  return el
}

export async function handleMediaBridgeRequest(
  req: MediaBridgeRequest,
): Promise<unknown> {
  if (req.method === 'getCapabilities') {
    return {
      camera: true,
      album: true,
      /** Light app wires paste/drop DOM; host normalizes via ingest. */
      ingest: true,
      paste: true,
      drop: true,
      scanQr: canHostScanQr(),
      purposes: ['display', 'send', 'llm'],
      displayMaxBytes: PICK_PURPOSE_LIMITS.display.maxBytes,
      sendMaxBytes: PICK_PURPOSE_LIMITS.send.maxBytes,
      llmMaxBytes: PICK_PURPOSE_LIMITS.llm.maxBytes,
    }
  }
  if (req.method === 'scanQr') {
    return hostScanQr()
  }
  if (req.method === 'pick') {
    const params = req.params ?? {}
    const source: PickImageMode =
      params.source === 'camera' ? 'camera' : 'album'
    const rawMax = typeof params.maxCount === 'number' ? params.maxCount : 1
    const maxCount =
      source === 'camera' ? 1 : Math.min(9, Math.max(1, Math.floor(rawMax)))
    const purpose = resolvePickPurpose(params.purpose ?? 'display')
    const images = await pickImageFiles({
      mode: source,
      inputEl: hostPickInput(),
      maxCount,
      purpose,
      // Album: Photo Picker does not need READ_MEDIA_IMAGES; a lingering
      // `prompt` would throw and never open the chooser.
      requestPermission: source === 'camera',
    })
    return {
      images: images.map((img) => ({
        dataUrl: img.dataUrl,
        mime: img.mime,
        name: img.name,
      })),
    }
  }
  if (req.method === 'ingest') {
    return hostIngestImages(req.params ?? {})
  }
  throw new Error(`unknown media method: ${req.method}`)
}

/** Normalize paste / drop / in-app data URLs with the same purpose limits as pick. */
async function hostIngestImages(
  params: Record<string, unknown>,
): Promise<{ images: Array<{ dataUrl: string; mime: string; name?: string }> }> {
  const purpose = resolvePickPurpose(params.purpose ?? 'llm')
  const rawMax = typeof params.maxCount === 'number' ? params.maxCount : 1
  const maxCount = Math.min(
    LLM_IMAGE_MAX_COUNT,
    Math.max(1, Math.floor(rawMax)),
  )

  type InItem = { dataUrl: string; name?: string }
  const items: InItem[] = []

  const listed = params.images
  if (Array.isArray(listed)) {
    for (const row of listed) {
      if (!row || typeof row !== 'object') continue
      const dataUrl = (row as { dataUrl?: unknown }).dataUrl
      if (typeof dataUrl !== 'string' || !dataUrl.startsWith('data:image/')) {
        continue
      }
      const name = (row as { name?: unknown }).name
      items.push({
        dataUrl,
        name: typeof name === 'string' && name.trim() ? name.trim() : undefined,
      })
    }
  }

  const urls = params.dataUrls
  if (Array.isArray(urls)) {
    for (const url of urls) {
      if (typeof url === 'string' && url.startsWith('data:image/')) {
        items.push({ dataUrl: url })
      }
    }
  }

  if (!items.length) {
    const hadPayload =
      (Array.isArray(listed) && listed.length > 0) ||
      (Array.isArray(urls) && urls.length > 0)
    if (hadPayload) {
      throw new PickImageError('请粘贴或拖入图片文件')
    }
    return { images: [] }
  }

  const limited = items.slice(0, maxCount)
  const images: Array<{ dataUrl: string; mime: string; name?: string }> = []
  for (const item of limited) {
    const img = await pickedImageFromDataUrl(
      item.dataUrl,
      item.name || 'paste.png',
      purpose,
    )
    if (!img) {
      throw new PickImageError('图片无效，请换一张 JPG 或 PNG')
    }
    images.push({
      dataUrl: img.dataUrl,
      mime: img.mime,
      name: img.name,
    })
  }
  return { images }
}
