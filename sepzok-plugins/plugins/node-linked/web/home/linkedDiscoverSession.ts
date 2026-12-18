import type { ReplicaDiscoverChannels } from '../../../../src/lib/replicaBridge.ts'

/** Channels used while Connect / Find-me sheets are open (no user toggles). */
export function openSessionDiscoverChannels(): ReplicaDiscoverChannels {
  return { ble: true, lan: true }
}

/** LAN-only when BLE permission / ensure failed — still listen + expose. */
export function lanOnlyDiscoverChannels(): ReplicaDiscoverChannels {
  return { ble: false, lan: true }
}

/** True when either product sheet keeps the nearby session armed. */
export function isLinkedDiscoverSessionActive(opts: {
  connectOpen: boolean
  discoverSelfOpen: boolean
}): boolean {
  return opts.connectOpen || opts.discoverSelfOpen
}
