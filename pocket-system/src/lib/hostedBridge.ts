/**
 * Core entry for hosted nodes: the owner_bind scan list and the hosted lab.
 * Types live here. The host unit registers the implementation from install().
 * Importing this module does not register anything.
 */
import { createElement, type ComponentType, type ReactElement } from 'react'
import type { MineDevice } from './mineBridge.ts'

export const HOSTED_UNAVAILABLE = 'node.hosted unavailable'

export type OfficialNodesScanSectionProps = {
  scanBusy?: boolean
  showScanCard?: boolean
  offlineOrigins?: ReadonlySet<string>
  onScan?: () => void
  onRemoved?: () => void
  onOpenNode?: (device: MineDevice) => void
}

export type HostedBridge = {
  OfficialNodesScanSection: ComponentType<OfficialNodesScanSectionProps>
  DshSaasLabApp: ComponentType
}

let installed: HostedBridge | null = null

export function currentHostedBridge(): HostedBridge | null {
  return installed
}

export function registerHostedBridge(bridge: HostedBridge): () => void {
  installed = bridge
  return () => {
    if (installed === bridge) installed = null
  }
}

export function OfficialNodesScanSection(
  props: OfficialNodesScanSectionProps,
): ReactElement | null {
  const View = currentHostedBridge()?.OfficialNodesScanSection
  if (!View) return null
  return createElement(View, props)
}

export function DshSaasLabApp(): ReactElement | null {
  const View = currentHostedBridge()?.DshSaasLabApp
  if (!View) return null
  return createElement(View)
}
