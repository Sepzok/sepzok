/**
 * Core entry for linked peers, the linked catalog, and the linked home.
 * Types live here. The host unit registers the implementation from install().
 * Importing this module does not register anything.
 */
import { createElement, type ComponentType, type ReactElement } from 'react'
import type { SettingsPage } from './settingsNav.ts'

export const LINKED_UNAVAILABLE = 'node.linked unavailable'

export type LinkedInfoChrome = {
  title: string
  /** Status under the name. Omit when the name is enough. */
  subtitle?: string
  /** Short peer code uses monospace. */
  titleMono?: boolean
  hasPairedPeers?: boolean
}

export type LinkedPageMeta = {
  pageCount: number
  pageIndex: number
  pageSize: number
  setPageIndex: (n: number) => void
}

export type LinkedPeerMenuChrome = {
  layout: 'grid' | 'list'
  onLayoutChange: (layout: 'grid' | 'list') => void
}

export type LinkedHomePanelProps = {
  deviceFilter?: string
  mineNodeOrigin?: string
  chromeOnly?: boolean
  sheetHost?: boolean
  focusPeerOrigin?: string
  focusPeerLabel?: string
  active?: boolean
  onOpenApp?: (id: string) => void
  onEditApp?: (id: string) => void
  onCreate?: () => void
  onDiscover?: () => void
  onGoSettings?: () => void
  onMessage?: (msg: string) => void
  onError?: (msg: string) => void
  onPairedPeersChange?: (peers: Array<{ origin: string; label: string }>) => void
  onPageMeta?: (meta: LinkedPageMeta) => void
  onInfoChrome?: (chrome: LinkedInfoChrome | null) => void
  onPeerMenuLayout?: (chrome: LinkedPeerMenuChrome | null) => void
}

export type LinkedSetupOfferInput = {
  dismissed?: boolean
  paired?: boolean
  query?: string | null
  forceQuery?: boolean
}

export type LinkedSetupSheetProps = {
  onOpenSettings: (page: SettingsPage) => void
  onGoLinkedHome?: () => void
  onScannedTransfer: (joinText: string) => void
  onSkip: () => void
  onDone: () => void
  onMessage?: (msg: string) => void
}

export type LinkedBridge = {
  LinkedHomePanel: ComponentType<LinkedHomePanelProps>
  LinkedSetupSheet: ComponentType<LinkedSetupSheetProps>
  DshLinkedAdminApp: ComponentType
  DshLinkedRailApp: ComponentType
  requestLinkedConnectOther: () => void
  requestLinkedDiscoverSelf: () => void
  shouldOfferLinkedSetupAtCreate: (input?: LinkedSetupOfferInput) => Promise<boolean>
}

let installed: LinkedBridge | null = null

export function currentLinkedBridge(): LinkedBridge | null {
  return installed
}

export function registerLinkedBridge(bridge: LinkedBridge): () => void {
  installed = bridge
  return () => {
    if (installed === bridge) installed = null
  }
}

function missing(): Error {
  return new Error(LINKED_UNAVAILABLE)
}

export function LinkedHomePanel(props: LinkedHomePanelProps): ReactElement | null {
  const Panel = currentLinkedBridge()?.LinkedHomePanel
  if (!Panel) return null
  return createElement(Panel, props)
}

export function LinkedSetupSheet(props: LinkedSetupSheetProps): ReactElement | null {
  const Sheet = currentLinkedBridge()?.LinkedSetupSheet
  if (!Sheet) return null
  return createElement(Sheet, props)
}

export function requestLinkedConnectOther(): void {
  const bridge = currentLinkedBridge()
  if (!bridge) throw missing()
  bridge.requestLinkedConnectOther()
}

export function requestLinkedDiscoverSelf(): void {
  const bridge = currentLinkedBridge()
  if (!bridge) throw missing()
  bridge.requestLinkedDiscoverSelf()
}

export async function shouldOfferLinkedSetupAtCreate(
  input?: LinkedSetupOfferInput,
): Promise<boolean> {
  const bridge = currentLinkedBridge()
  if (!bridge) return false
  return bridge.shouldOfferLinkedSetupAtCreate(input)
}
