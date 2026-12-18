import { PEER_FRAME_SANDBOX, PEER_FRAME_REFERRER_POLICY } from '../../../../src/lib/mineBridge.ts'
export { PEER_FRAME_SANDBOX, PEER_FRAME_REFERRER_POLICY }
import type { PeerSpaceSurface } from '../../../../src/lib/mineBridge.ts'
export type { PeerSpaceSurface } from '../../../../src/lib/mineBridge.ts'
/**
 * Phone host: open a peer space-menu leaf on the Session Views 运行席.
 * Memory-only (not persisted) — same lifetime as SV mobile seats.
 */



/** Origin of the page that hosts the app; empty when there is no page (tests, Node). */
export function currentHostOrigin(): string {
  return typeof location === 'undefined' ? '' : location.origin
}

/**
 * Address a peer may ask the phone to show. The frame keeps `allow-same-origin`
 * so the peer page uses its own origin and storage. Only absolute http(s)
 * addresses on another origin qualify: `javascript:`, `data:`, `blob:`,
 * relative paths and the host's own origin would run with the host's storage.
 * Returns the normalized address, or null when the address must not be framed.
 */

/**
 * A readable location means the framed document is the host origin
 * (`allow-same-origin` made it readable). Cross-origin peer pages throw
 * before this runs. `about:blank` during startup is not a host page.
 */
export function peerFrameLoadedHostPage(
  location: { href?: string; origin?: string } | null | undefined,
  hostOrigin: string,
): boolean {
  if (!location || !hostOrigin) return false
  const href = location.href || ''
  if (!href || href === 'about:blank') return false
  return location.origin === hostOrigin
}

export function peerFrameUrl(raw: string, hostOrigin: string): string | null {
  let url: URL
  try {
    url = new URL(String(raw).trim())
  } catch {
    return null
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return null
  if (url.username || url.password) return null
  if (hostOrigin && url.origin === hostOrigin) return null
  return url.href
}

let surface: PeerSpaceSurface | null = null
const listeners = new Set<() => void>()

function emit() {
  for (const listener of listeners) listener()
}

export function getPeerSpaceSurface(): PeerSpaceSurface | null {
  return surface
}

export function subscribePeerSpaceSurface(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function setPeerSpaceSurface(next: PeerSpaceSurface): void {
  surface = next
  emit()
}

export function clearPeerSpaceSurface(): void {
  if (!surface) return
  surface = null
  emit()
}

export function resetPeerSpaceSurfaceForTests(): void {
  surface = null
  emit()
}
