/**
 * Studio operation chrome ids (host plugins on ui.studioChrome).
 * Product chrome is the create sheet top bar.
 */
import { hostStorageGet, hostStorageSet } from '../hostStorage.ts'

export const STUDIO_CHROME_IDS = ['studio-chrome-rail'] as const

export type StudioChromeId = (typeof STUDIO_CHROME_IDS)[number]

/** Storage default; StudioView does not mount a floating chrome. */
export const DEFAULT_STUDIO_CHROME_ID: StudioChromeId = 'studio-chrome-rail'
export const STUDIO_CHROME_KEY = 'sepzok.studio.chrome.v1'
export const STUDIO_CHROME_CHANGE_EVENT = 'pocket-studio-chrome-change'

export function isStudioChromeId(value: string): value is StudioChromeId {
  return (STUDIO_CHROME_IDS as readonly string[]).includes(value)
}

export function loadStudioChromeId(): StudioChromeId {
  try {
    const raw = hostStorageGet(STUDIO_CHROME_KEY)
    if (raw && isStudioChromeId(raw)) return raw
  } catch {
    /* ignore */
  }
  return DEFAULT_STUDIO_CHROME_ID
}

export function saveStudioChromeId(id: string): void {
  const next = isStudioChromeId(id) ? id : DEFAULT_STUDIO_CHROME_ID
  try {
    hostStorageSet(STUDIO_CHROME_KEY, next)
  } catch {
    /* ignore */
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent(STUDIO_CHROME_CHANGE_EVENT, { detail: { id: next } }),
    )
  }
}

export function subscribeStudioChromeId(
  callback: (id: StudioChromeId) => void,
): () => void {
  if (typeof window === 'undefined') return () => {}
  const handler = () => callback(loadStudioChromeId())
  window.addEventListener(STUDIO_CHROME_CHANGE_EVENT, handler)
  window.addEventListener('storage', handler)
  return () => {
    window.removeEventListener(STUDIO_CHROME_CHANGE_EVENT, handler)
    window.removeEventListener('storage', handler)
  }
}
