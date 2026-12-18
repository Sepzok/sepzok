import type {
  ReplicaDiscoverChannels,
  ReplicaDiscoverMode,
  ReplicaDiscoverTransport,
} from '../../../src/lib/replicaBridge.ts'

export type {
  ReplicaDiscoverChannels,
  ReplicaDiscoverMode,
  ReplicaDiscoverTransport,
}

export function parseDiscoverMode(raw: unknown): ReplicaDiscoverMode | null {
  if (raw === 'ble' || raw === 'lan_multicast' || raw === 'scan_only') return raw
  return null
}

export function parseDiscoverTransport(
  raw: unknown,
): ReplicaDiscoverTransport | null {
  if (raw === 'ble' || raw === 'lan_multicast') return raw
  return null
}

/**
 * Prefer explicit discover_ble / discover_lan; else map exclusive transport.
 * Missing both channels with missing transport → both on (maximal discover).
 */
export function parseDiscoverChannels(
  body: Record<string, unknown>,
): ReplicaDiscoverChannels {
  const hasBle = Object.prototype.hasOwnProperty.call(body, 'discover_ble')
  const hasLan = Object.prototype.hasOwnProperty.call(body, 'discover_lan')
  if (hasBle || hasLan) {
    return {
      ble: body.discover_ble !== false,
      lan: body.discover_lan !== false,
    }
  }
  const transport = parseDiscoverTransport(body.discover_transport)
  if (transport === 'lan_multicast') return { ble: false, lan: true }
  if (transport === 'ble') return { ble: true, lan: false }
  return { ble: true, lan: true }
}

/** i18n key for a known mode; missing/unknown → null (no fake label). */
export function discoverModeI18nKey(
  mode: ReplicaDiscoverMode | null | undefined,
): string | null {
  if (mode === 'ble') return 'chrome.home.discoverModeBle'
  if (mode === 'lan_multicast') return 'chrome.home.discoverModeLan'
  if (mode === 'scan_only') return 'chrome.home.discoverModeScan'
  return null
}

/**
 * Pure mapping mirror of native discover_mode with optional transport prefer.
 * Prefer BLE when advertising; LAN when preferred or BLE unavailable; else scan.
 */
export function resolveDiscoverMode(opts: {
  bleAvailable: boolean
  bleAdvertising: boolean
  running: boolean
  transport?: ReplicaDiscoverTransport | null
  channels?: ReplicaDiscoverChannels | null
}): ReplicaDiscoverMode {
  const channels = opts.channels
  if (channels) {
    if (channels.ble && opts.bleAvailable && opts.bleAdvertising) return 'ble'
    if (channels.lan && opts.running) return 'lan_multicast'
    if (channels.ble || channels.lan) {
      if (opts.running) return 'lan_multicast'
      return 'scan_only'
    }
    return 'scan_only'
  }
  const transport = opts.transport ?? null
  if (transport === 'lan_multicast') {
    return opts.running ? 'lan_multicast' : 'scan_only'
  }
  if (transport === 'ble' || transport == null) {
    if (opts.bleAvailable && opts.bleAdvertising) return 'ble'
    if (opts.running) return 'lan_multicast'
    return 'scan_only'
  }
  return 'scan_only'
}
