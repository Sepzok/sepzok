import { hostStorageGet, hostStorageRemove, hostStorageSet } from './hostStorage.ts'
import {
  isWallpaperCoverCrop,
  rasterizeWallpaperCrop,
  type WallpaperCoverCrop,
} from './hostWallpaperCrop.ts'
import {
  HOST_WALLPAPER_DEFAULT_PRESET_ID,
  HOST_WALLPAPER_DESKTOP_SOFT_PRISM_SRC,
  HOST_WALLPAPER_PRESET_KEY,
  hostWallpaperPresetById,
  isHostWallpaperPresetId,
  resolveHostWallpaperPresetId,
  type HostWallpaperPresetId,
} from './hostWallpaperPresets.ts'
import {
  sampleHostWallpaperTone,
  type HostWallpaperTone,
} from './hostWallpaperTone.ts'

export {
  HOST_WALLPAPER_BUNDLED_SOFT_PRISM_PATH,
  HOST_WALLPAPER_DEFAULT_PRESET_ID,
  HOST_WALLPAPER_DEFAULT_SRC,
  HOST_WALLPAPER_DESKTOP_SOFT_PRISM_SRC,
  HOST_WALLPAPER_PRESETS,
  HOST_WALLPAPER_PRESET_KEY,
  hostWallpaperPresetById,
  hostedWallpaperUrl,
  isHostWallpaperPresetId,
  resolveHostWallpaperPresetId,
} from './hostWallpaperPresets.ts'
export type { HostWallpaperPreset, HostWallpaperPresetId } from './hostWallpaperPresets.ts'

/** Host chrome wallpaper: a user photo, gradient or image preset behind the launcher. */

export const HOST_WALLPAPER_KEY = 'sepzok.hostWallpaper.v1'
export const HOST_WALLPAPER_CHANGE_EVENT = 'pocket-host-wallpaper-change'
export const HOST_WALLPAPER_IDB_NAME = 'pocket-host-wallpaper-v1'
export const HOST_WALLPAPER_IDB_STORE = 'image'
export const HOST_WALLPAPER_IDB_KEY = 'current'
/** Bundled default is a clear light wash; glass glyphs follow this tone. */
export const HOST_WALLPAPER_DEFAULT_TONE: HostWallpaperTone = 'light'

export type HostWallpaperMeta = {
  updatedAt: number
  name?: string
  crop?: WallpaperCoverCrop
}

export type HostWallpaperBlobStore = {
  get(): Promise<Blob | null>
  set(blob: Blob): Promise<void>
  clear(): Promise<void>
}

let blobStore: HostWallpaperBlobStore = createIdbWallpaperBlobStore()
let currentObjectUrl: string | null = null
let currentDesktopObjectUrl: string | null = null
let desktopHydrateInFlight: Promise<void> | null = null
/** Shared preset bytes for settings thumbs + chrome hydrate (separate object URLs). */
const presetBlobBySrc = new Map<string, Blob>()
/** Settings-grid object URLs; never revoke from chrome layer helpers. */
const presetThumbUrlBySrc = new Map<string, string>()
const presetResolveInFlight = new Map<string, Promise<string | null>>()

export function createMemoryWallpaperBlobStore(
  initial: Blob | null = null,
): HostWallpaperBlobStore {
  let blob = initial
  return {
    async get() {
      return blob
    },
    async set(next) {
      blob = next
    },
    async clear() {
      blob = null
    },
  }
}

export function setHostWallpaperBlobStoreForTests(
  store: HostWallpaperBlobStore | null,
): void {
  blobStore = store ?? createIdbWallpaperBlobStore()
}

function createIdbWallpaperBlobStore(): HostWallpaperBlobStore {
  const open = (): Promise<IDBDatabase> =>
    new Promise((resolve, reject) => {
      if (typeof indexedDB === 'undefined') {
        reject(new Error('indexedDB-unavailable'))
        return
      }
      const req = indexedDB.open(HOST_WALLPAPER_IDB_NAME, 1)
      req.onupgradeneeded = () => {
        const db = req.result
        if (!db.objectStoreNames.contains(HOST_WALLPAPER_IDB_STORE)) {
          db.createObjectStore(HOST_WALLPAPER_IDB_STORE)
        }
      }
      req.onsuccess = () => resolve(req.result)
      req.onerror = () =>
        reject(req.error || new Error('wallpaper-idb-open'))
    })

  return {
    async get() {
      try {
        const db = await open()
        try {
          const value = await new Promise<Blob | null>((resolve, reject) => {
            const tx = db.transaction(HOST_WALLPAPER_IDB_STORE, 'readonly')
            const req = tx.objectStore(HOST_WALLPAPER_IDB_STORE).get(
              HOST_WALLPAPER_IDB_KEY,
            )
            req.onsuccess = () => {
              resolve(req.result instanceof Blob ? req.result : null)
            }
            req.onerror = () =>
              reject(req.error || new Error('wallpaper-idb-get'))
          })
          return value
        } finally {
          db.close()
        }
      } catch {
        return null
      }
    },
    async set(blob) {
      const db = await open()
      try {
        await new Promise<void>((resolve, reject) => {
          const tx = db.transaction(HOST_WALLPAPER_IDB_STORE, 'readwrite')
          tx.oncomplete = () => resolve()
          tx.onerror = () => reject(tx.error || new Error('wallpaper-idb-set'))
          tx.objectStore(HOST_WALLPAPER_IDB_STORE).put(blob, HOST_WALLPAPER_IDB_KEY)
        })
      } finally {
        db.close()
      }
    },
    async clear() {
      try {
        const db = await open()
        try {
          await new Promise<void>((resolve, reject) => {
            const tx = db.transaction(HOST_WALLPAPER_IDB_STORE, 'readwrite')
            tx.oncomplete = () => resolve()
            tx.onerror = () =>
              reject(tx.error || new Error('wallpaper-idb-clear'))
            tx.objectStore(HOST_WALLPAPER_IDB_STORE).delete(HOST_WALLPAPER_IDB_KEY)
          })
        } finally {
          db.close()
        }
      } catch {
        /* ignore missing db */
      }
    },
  }
}

export function loadHostWallpaperMeta(): HostWallpaperMeta | null {
  try {
    const raw = hostStorageGet(HOST_WALLPAPER_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as unknown
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return null
    }
    const row = parsed as { updatedAt?: unknown; name?: unknown; crop?: unknown }
    if (typeof row.updatedAt !== 'number' || !Number.isFinite(row.updatedAt)) {
      return null
    }
    return {
      updatedAt: row.updatedAt,
      ...(typeof row.name === 'string' && row.name.trim()
        ? { name: row.name.trim() }
        : {}),
      ...(isWallpaperCoverCrop(row.crop) ? { crop: row.crop } : {}),
    }
  } catch {
    return null
  }
}

export function hasHostWallpaper(): boolean {
  return loadHostWallpaperMeta() != null
}

export function readHostWallpaperPresetId(): HostWallpaperPresetId {
  return resolveHostWallpaperPresetId(hostStorageGet(HOST_WALLPAPER_PRESET_KEY))
}

export function readHostWallpaperPreset() {
  return hostWallpaperPresetById(readHostWallpaperPresetId())
}

function writeHostWallpaperPresetId(id: HostWallpaperPresetId): void {
  if (id === HOST_WALLPAPER_DEFAULT_PRESET_ID) {
    hostStorageRemove(HOST_WALLPAPER_PRESET_KEY)
    return
  }
  hostStorageSet(HOST_WALLPAPER_PRESET_KEY, id)
}

export async function applyHostWallpaperPreset(
  id: HostWallpaperPresetId,
): Promise<void> {
  if (!isHostWallpaperPresetId(id)) {
    throw new Error('壁纸无效')
  }
  clearHostWallpaperMeta()
  await blobStore.clear()
  writeHostWallpaperPresetId(id)
  // Keep the current layer until the new blob is ready so the default wash
  // does not flash underneath. hydrate retries; only then fall back.
  const painted = await hydrateHostWallpaperPreset()
  if (!painted) applyHostWallpaperLayer(null)
  await hydrateDesktopHostWallpaper()
  dispatchWallpaperChange()
}

function writeHostWallpaperMeta(meta: HostWallpaperMeta): void {
  hostStorageSet(HOST_WALLPAPER_KEY, JSON.stringify(meta))
}

function clearHostWallpaperMeta(): void {
  try {
    hostStorageRemove(HOST_WALLPAPER_KEY)
  } catch {
    /* ignore */
  }
}

export function blobFromImageDataUrl(dataUrl: string): Blob {
  const match = /^data:(image\/[a-z0-9.+-]+);base64,([a-z0-9+/]+=*)$/i.exec(
    dataUrl.trim(),
  )
  if (!match) {
    throw new Error('壁纸文件无效')
  }
  const mime = match[1]
  const binary = atob(match[2])
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i)
  }
  return new Blob([bytes], { type: mime })
}

export function peekHostWallpaperObjectUrl(): string | null {
  return currentObjectUrl
}

function revokeCurrentObjectUrl(): void {
  if (!currentObjectUrl) return
  try {
    URL.revokeObjectURL(currentObjectUrl)
  } catch {
    /* ignore */
  }
  currentObjectUrl = null
}

export function applyHostWallpaperLayer(
  objectUrl: string | null,
  tone: HostWallpaperTone = 'light',
): void {
  if (objectUrl && !objectUrl.startsWith('blob:')) {
    throw new Error('壁纸地址无效')
  }
  if (currentObjectUrl && currentObjectUrl !== objectUrl) {
    revokeCurrentObjectUrl()
  }
  currentObjectUrl = objectUrl
  paintHostWallpaperCss(
    objectUrl,
    objectUrl ? tone : readHostWallpaperPreset().tone,
  )
}

async function applyDisplayWallpaper(display: Blob): Promise<void> {
  const tone = await sampleHostWallpaperTone(display)
  // A preset may have replaced this photo during crop or tone sampling.
  if (!hasHostWallpaper()) return
  applyHostWallpaperLayer(URL.createObjectURL(display), tone)
}

function paintHostWallpaperCss(
  objectUrl: string | null,
  tone: HostWallpaperTone,
): void {
  if (typeof document === 'undefined') return
  const root = document.documentElement
  const preset = readHostWallpaperPreset()
  const src = objectUrl ?? preset.src
  // Remote URL: data-host-wallpaper=default + preset.fallback solid until
  // fetch→blob (WKWebView often refuses Content-Disposition:attachment).
  // Blob ready: data-host-wallpaper=1 — no underlayer (avoids flashing a
  // mismatched hard-coded wash during menu folder drill).
  root.dataset.hostWallpaper = objectUrl ? '1' : 'default'
  root.dataset.hostWallpaperTone = tone
  if (src) {
    root.style.setProperty('--host-wallpaper', `url("${src}")`)
  } else if (preset.gradient) {
    root.style.setProperty('--host-wallpaper', preset.gradient)
  } else {
    root.style.removeProperty('--host-wallpaper')
  }
  if (objectUrl) {
    root.style.removeProperty('--host-wallpaper-fallback')
  } else {
    root.style.setProperty('--host-wallpaper-fallback', preset.fallback)
  }
}

/**
 * CloudBase static hosting returns Content-Disposition: attachment. Safari /
 * WKWebView often will not paint that URL as a CSS background-image or <img>.
 * Fetch the bytes and use a blob: URL instead (same path as user photos).
 */
async function fetchPresetWallpaperBlob(src: string): Promise<Blob> {
  const url = src.trim()
  if (!url) throw new Error('壁纸地址无效')
  const res = await fetch(url, {
    mode: 'cors',
    credentials: 'omit',
    cache: 'force-cache',
  })
  if (!res.ok) {
    throw new Error(`壁纸下载失败 ${res.status}`)
  }
  const blob = await res.blob()
  if (blob.size === 0) {
    throw new Error('壁纸文件无效')
  }
  if (blob.type.startsWith('image/')) return blob
  const lower = src.toLowerCase()
  const mime = lower.endsWith('.jpg') || lower.endsWith('.jpeg')
    ? 'image/jpeg'
    : 'image/png'
  return new Blob([blob], { type: mime })
}

function revokePresetThumbCache(): void {
  for (const objectUrl of presetThumbUrlBySrc.values()) {
    try {
      URL.revokeObjectURL(objectUrl)
    } catch {
      /* ignore */
    }
  }
  presetThumbUrlBySrc.clear()
  presetBlobBySrc.clear()
  presetResolveInFlight.clear()
}

/**
 * Settings thumbnails: resolve a hosted preset into a blob: URL. Chrome hydrate
 * keeps a separate object URL from the same cached Blob so revoke stays isolated.
 */
export async function resolveHostWallpaperPresetObjectUrl(
  src: string,
): Promise<string | null> {
  const url = src.trim()
  if (!url) return null
  if (url.startsWith('blob:')) return url
  if (typeof fetch !== 'function' || typeof URL === 'undefined') return null
  const cached = presetThumbUrlBySrc.get(url)
  if (cached) return cached
  let inflight = presetResolveInFlight.get(url)
  if (!inflight) {
    inflight = (async () => {
      try {
        const blob = await fetchPresetWallpaperBlob(url)
        presetBlobBySrc.set(url, blob)
        const objectUrl = URL.createObjectURL(blob)
        presetThumbUrlBySrc.set(url, objectUrl)
        return objectUrl
      } catch {
        return null
      } finally {
        presetResolveInFlight.delete(url)
      }
    })()
    presetResolveInFlight.set(url, inflight)
  }
  return inflight
}

/** Paint a local gradient directly or resolve an image preset into a blob URL. */
export async function hydrateHostWallpaperPreset(): Promise<boolean> {
  if (hasHostWallpaper()) return true
  const preset = readHostWallpaperPreset()
  if (preset.gradient) {
    applyHostWallpaperLayer(null)
    return true
  }
  if (typeof fetch !== 'function' || typeof URL === 'undefined') return false
  const src = preset.src.trim()
  if (!src) return false
  let lastErr: unknown = null
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      let blob = presetBlobBySrc.get(src)
      if (!blob) {
        blob = await fetchPresetWallpaperBlob(src)
        presetBlobBySrc.set(src, blob)
      }
      // The user can switch away while the startup image is downloading.
      if (hasHostWallpaper() || readHostWallpaperPresetId() !== preset.id) return true
      // Chrome-owned URL — do not reuse the settings thumb URL (separate revoke).
      const objectUrl = URL.createObjectURL(blob)
      if (currentObjectUrl && currentObjectUrl !== objectUrl) {
        revokeCurrentObjectUrl()
      }
      currentObjectUrl = objectUrl
      paintHostWallpaperCss(objectUrl, preset.tone)
      dispatchWallpaperChange()
      return true
    } catch (err) {
      lastErr = err
      if (attempt < 2) {
        await new Promise((resolve) => setTimeout(resolve, 400 * (attempt + 1)))
      }
    }
  }
  void lastErr
  return false
}

function revokeDesktopObjectUrl(): void {
  if (!currentDesktopObjectUrl) return
  try {
    URL.revokeObjectURL(currentDesktopObjectUrl)
  } catch {
    /* ignore */
  }
  currentDesktopObjectUrl = null
}

function clearDesktopHostWallpaperLayer(): void {
  revokeDesktopObjectUrl()
  if (typeof document === 'undefined') return
  delete document.documentElement.dataset.hostWallpaperDesktop
  document.documentElement.style.removeProperty('--host-wallpaper-desktop')
}

/** Mac shell or DSH desktop embed — large canvas, not phone-only. */
export function isDesktopHostWallpaperSurface(): boolean {
  if (typeof document === 'undefined') return false
  const cl = document.documentElement?.classList
  if (!cl || typeof cl.contains !== 'function') return false
  return cl.contains('dsh-desktop-embed') || cl.contains('mac-shell')
}

/**
 * Cover a wide desktop stage with a 2560×1440 soft wash instead of the phone
 * soft-prism PNG (which looks soft when upscaled). Phone live still uses
 * `--host-wallpaper`.
 */
export async function hydrateDesktopHostWallpaper(): Promise<void> {
  if (!isDesktopHostWallpaperSurface()) {
    clearDesktopHostWallpaperLayer()
    return
  }
  if (hasHostWallpaper()) {
    clearDesktopHostWallpaperLayer()
    return
  }
  if (readHostWallpaperPresetId() !== HOST_WALLPAPER_DEFAULT_PRESET_ID) {
    clearDesktopHostWallpaperLayer()
    return
  }
  if (typeof fetch !== 'function' || typeof URL === 'undefined') return
  if (!HOST_WALLPAPER_DESKTOP_SOFT_PRISM_SRC.trim()) {
    clearDesktopHostWallpaperLayer()
    return
  }
  if (desktopHydrateInFlight) return desktopHydrateInFlight
  desktopHydrateInFlight = (async () => {
    try {
      const blob = await fetchPresetWallpaperBlob(
        HOST_WALLPAPER_DESKTOP_SOFT_PRISM_SRC,
      )
      if (hasHostWallpaper() || readHostWallpaperPresetId() !== HOST_WALLPAPER_DEFAULT_PRESET_ID) return
      const objectUrl = URL.createObjectURL(blob)
      if (currentDesktopObjectUrl && currentDesktopObjectUrl !== objectUrl) {
        revokeDesktopObjectUrl()
      }
      currentDesktopObjectUrl = objectUrl
      const root = document.documentElement
      root.dataset.hostWallpaperDesktop = '1'
      root.style.setProperty('--host-wallpaper-desktop', `url("${objectUrl}")`)
      dispatchWallpaperChange()
    } catch {
      /* Keep phone JPG on the canvas until hosting has the desktop asset. */
    } finally {
      desktopHydrateInFlight = null
    }
  })()
  return desktopHydrateInFlight
}

function dispatchWallpaperChange(): void {
  if (typeof window === 'undefined') return
  window.dispatchEvent(new CustomEvent(HOST_WALLPAPER_CHANGE_EVENT))
}

export async function saveHostWallpaper(input: {
  blob: Blob
  name?: string
  crop?: WallpaperCoverCrop
}): Promise<void> {
  if (!(input.blob instanceof Blob) || input.blob.size === 0) {
    throw new Error('壁纸文件无效')
  }
  await blobStore.set(input.blob)
  const crop = isWallpaperCoverCrop(input.crop) ? input.crop : undefined
  const meta: HostWallpaperMeta = {
    updatedAt: Date.now(),
    ...(input.name?.trim() ? { name: input.name.trim() } : {}),
    ...(crop ? { crop } : {}),
  }
  writeHostWallpaperMeta(meta)
  const display = crop
    ? await rasterizeWallpaperCrop(input.blob, crop)
    : input.blob
  await applyDisplayWallpaper(display)
  dispatchWallpaperChange()
}

export async function loadHostWallpaperSource(): Promise<{
  blob: Blob
  meta: HostWallpaperMeta
} | null> {
  const meta = loadHostWallpaperMeta()
  if (!meta) return null
  const blob = await blobStore.get()
  if (!blob) return null
  return { blob, meta }
}

export async function clearHostWallpaper(): Promise<void> {
  clearHostWallpaperMeta()
  await blobStore.clear()
  writeHostWallpaperPresetId(HOST_WALLPAPER_DEFAULT_PRESET_ID)
  applyHostWallpaperLayer(null)
  await hydrateHostWallpaperPreset()
  await hydrateDesktopHostWallpaper()
  dispatchWallpaperChange()
}

export async function installHostWallpaperRuntime(): Promise<void> {
  const meta = loadHostWallpaperMeta()
  if (!meta) {
    await blobStore.clear()
    applyHostWallpaperLayer(null)
    await hydrateHostWallpaperPreset()
    await hydrateDesktopHostWallpaper()
    return
  }
  const blob = await blobStore.get()
  if (!hasHostWallpaper()) return
  if (!blob) {
    clearHostWallpaperMeta()
    applyHostWallpaperLayer(null)
    await hydrateHostWallpaperPreset()
    await hydrateDesktopHostWallpaper()
    dispatchWallpaperChange()
    return
  }
  clearDesktopHostWallpaperLayer()
  const display = meta.crop
    ? await rasterizeWallpaperCrop(blob, meta.crop)
    : blob
  await applyDisplayWallpaper(display)
  dispatchWallpaperChange()
}

export function subscribeHostWallpaper(callback: () => void): () => void {
  if (typeof window === 'undefined') return () => {}
  const handler = () => callback()
  window.addEventListener(HOST_WALLPAPER_CHANGE_EVENT, handler)
  window.addEventListener('storage', handler)
  return () => {
    window.removeEventListener(HOST_WALLPAPER_CHANGE_EVENT, handler)
    window.removeEventListener('storage', handler)
  }
}

export function resetHostWallpaperRuntimeForTests(): void {
  revokeCurrentObjectUrl()
  revokePresetThumbCache()
  clearDesktopHostWallpaperLayer()
  desktopHydrateInFlight = null
  blobStore = createIdbWallpaperBlobStore()
  hostStorageRemove(HOST_WALLPAPER_PRESET_KEY)
  if (typeof document !== 'undefined') {
    delete document.documentElement.dataset.hostWallpaper
    delete document.documentElement.dataset.hostWallpaperTone
    document.documentElement.style.removeProperty('--host-wallpaper')
  }
}
