/**
 * Core entry for nearby package transfer: UI and receive intent routing.
 * Types live in transferTypes.ts. The host unit registers the implementation from install().
 * Importing this module does not register anything.
 */
import {
  createElement,
  useSyncExternalStore,
  type ComponentType,
  type ReactElement,
} from 'react'
import { capabilityOn } from './capability/query.ts'
import type { PocketApp } from '../types'

export {
  TRANSFER_JOIN_TEXT_PREFIX,
  TRANSFER_MDNS_SERVICE,
  TRANSFER_MAX_PACKAGE_BYTES,
  TRANSFER_MAX_FILE_BYTES,
  TRANSFER_MAX_DESKTOP_FILE_BYTES,
  type TransferKind,
  type NearbyPickApp,
  type NearbyPickSource,
  type NearbyFileItem,
  type NearbyPeer,
  type TransferJoinPayload,
  type IncomingOfferPayload,
  type StartSendResult,
  type JoinReceiveResult,
  type PackageTransferNativeEvent,
} from './transferTypes.ts'

export const TRANSFER_UNAVAILABLE = 'nearby.transfer unavailable'

export type NearbyTransferPanelProps = {
  apps: PocketApp[]
  onInstalled: () => Promise<void> | void
  onMessage?: (msg: string) => void
  onError?: (msg: string) => void
}

export type TransferBridge = {
  NearbyTransferPanel: ComponentType<NearbyTransferPanelProps>
  setNearbyReceiveIntent: (joinText: string) => void
  cancelNearbyTransfer: () => Promise<void>
}

let installed: TransferBridge | null = null
const bridgeListeners = new Set<() => void>()

function emitTransferBridge(): void {
  for (const listener of [...bridgeListeners]) listener()
}

export function currentTransferBridge(): TransferBridge | null {
  return installed
}

/**
 * Whether this build ships nearby package transfer. It is a compile-time fact
 * (the capability is baked per channel), so it is known at first paint. The
 * bridge itself registers later, from startHostPluginRuntime() at boot idle;
 * layout that depends on "is there a nearby entry" reads this, and only the
 * enabled state follows the bridge.
 */
export function nearbyTransferShipped(): boolean {
  return capabilityOn('nearby.transfer')
}

export function subscribeTransferBridge(listener: () => void): () => void {
  bridgeListeners.add(listener)
  return () => {
    bridgeListeners.delete(listener)
  }
}

/** Live bridge for render paths: re-renders when the unit registers or leaves. */
export function useTransferBridge(): TransferBridge | null {
  return useSyncExternalStore(subscribeTransferBridge, currentTransferBridge)
}

export function registerTransferBridge(bridge: TransferBridge): () => void {
  installed = bridge
  emitTransferBridge()
  return () => {
    if (installed === bridge) {
      installed = null
      emitTransferBridge()
    }
  }
}

export function NearbyTransferPanel(props: NearbyTransferPanelProps): ReactElement | null {
  const Panel = useTransferBridge()?.NearbyTransferPanel
  if (!Panel) return null
  return createElement(Panel, props)
}

export function setNearbyReceiveIntent(joinText: string): void {
  const bridge = currentTransferBridge()
  if (!bridge) return
  bridge.setNearbyReceiveIntent(joinText)
}

export async function cancelNearbyTransfer(): Promise<void> {
  const bridge = currentTransferBridge()
  if (!bridge) {
    throw new Error(TRANSFER_UNAVAILABLE)
  }
  await bridge.cancelNearbyTransfer()
}
