import type { ReplicaDiscoverChannels } from '../../../src/lib/replicaBridge.ts'

export type DiscoverChannelKey = 'ble' | 'lan'

/** Channel value as shown in the UI: a missing flag counts as on. */
export function discoverChannelOn(
  current: ReplicaDiscoverChannels | undefined,
  channel: DiscoverChannelKey,
): boolean {
  return current?.[channel] !== false
}

/**
 * Full channel pair to send after flipping one switch. The other channel keeps
 * its current value. Turning both off is allowed; the native layer owns the fallback.
 */
export function discoverChannelsAfterToggle(
  current: ReplicaDiscoverChannels | undefined,
  channel: DiscoverChannelKey,
  next: boolean,
): ReplicaDiscoverChannels {
  return {
    ble: channel === 'ble' ? next : discoverChannelOn(current, 'ble'),
    lan: channel === 'lan' ? next : discoverChannelOn(current, 'lan'),
  }
}
