/**
 * LAN discovery beacon — anonymous_id + short_code (never display_name).
 * Browser cannot join UDP multicast; native shells and Node hosts call startDiscover.
 */

import type { DiscoverBeacon } from '../../../src/lib/replicaBridge.ts'
import {
  isWireShortCode,
  legacyAnonymousIdFromOrigin,
  shortCodeFromAnonymousId,
} from './anonymousLabel.ts'

export const OAP_DISCOVER_GROUP = '239.255.77.77'
export const OAP_DISCOVER_PORT = 48777

export type { DiscoverBeacon }

export function encodeBeacon(origin: string, anonymousId: string): string {
  const anon = String(anonymousId || '').trim()
  if (!anon) throw new Error('anonymous_id required')
  const short_code = shortCodeFromAnonymousId(anon)
  return JSON.stringify({
    protocol: 'open-app',
    version: 1,
    origin: origin.replace(/\/$/, ''),
    anonymous_id: anon,
    short_code,
  } satisfies DiscoverBeacon)
}

export function parseBeacon(text: string): DiscoverBeacon | null {
  try {
    const o = JSON.parse(text) as Record<string, unknown>
    if (o.protocol !== 'open-app') return null
    if (o.version !== 1) return null
    if (typeof o.origin !== 'string' || !/^https?:\/\//.test(o.origin)) return null
    // Ignore legacy display_name if present.
    let anonymous_id =
      typeof o.anonymous_id === 'string' ? o.anonymous_id.trim() : ''
    const origin = o.origin.replace(/\/$/, '')
    if (!anonymous_id) {
      anonymous_id = legacyAnonymousIdFromOrigin(origin)
    }
    const wire =
      typeof o.short_code === 'string' ? o.short_code.trim() : ''
    const short_code = isWireShortCode(wire)
      ? wire
      : shortCodeFromAnonymousId(anonymous_id)
    return {
      protocol: 'open-app',
      version: 1,
      origin,
      anonymous_id,
      short_code,
    }
  } catch {
    return null
  }
}
