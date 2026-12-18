/**
 * Host chrome that belongs to a node plugin.
 * Plugins register implementations. A missing slot renders nothing.
 */
import {
  createElement,
  useEffect,
  useState,
  useSyncExternalStore,
  type ComponentType,
  type ReactElement,
} from 'react'
import type { PocketApp } from '../types.ts'
import type { PeerSpaceSurface } from './mineBridge.ts'
import type { SpaceMenuRow } from './mineBridge.ts'
import type { HomeDeviceRow } from './home/homeDeviceRow.ts'

export type MineJoinConfirmTarget = {
  deviceId: string
  suggestedName: string
  origin?: string
  anonymousId?: string
}

export type HostNodeMessageProps = {
  onMessage?: (msg: string) => void
  onError?: (msg: string) => void
}

export type HomeDeviceMenuSurfaceProps = {
  rows: HomeDeviceRow[]
  currentId: HomeDeviceRow['id'] | string
  onSelect: (row: HomeDeviceRow) => void
  onRemove?: (row: HomeDeviceRow) => void
  pendingProposalCount?: number
  onOpenProposalInbox?: () => void
  placement?: 'dock' | 'toolbar'
}

export type MinePeerMenuGridSurfaceProps = {
  menus: SpaceMenuRow[]
  menuStack: string[]
  layout: 'grid' | 'list'
  emptyLabel: string
  onOpenFolder: (menuId: string) => void
  onOpenLeaf?: (menuId: string) => void
  spaceId?: string | null
  spacePath?: string | null
  peerOrigin?: string | null
  workspaceSlot?: string | null
}

export type MineShareScopeSurfaceProps = {
  app: PocketApp
  onClose: () => void
}

export type PeerSpaceSurfaceProps = {
  surface: PeerSpaceSurface
  onBack: () => void
}

export type MineJoinConfirmSurfaceProps = {
  target: MineJoinConfirmTarget
  onCancel: () => void
  onConfirm: (name: string) => void
  busy?: boolean
}

type Translate = (key: string, vars?: Record<string, string | number>) => string

type ProbeResult =
  | { ok: true; [k: string]: unknown }
  | { ok: false; error: string }

type HomeDeviceMenuRowsOpts = {
  localName: string
  pairedOthers: Array<{ origin: string; label: string }>
}

type CurrentHomeDeviceOpts = {
  homeScope: 'mine' | 'linked'
  minePeerOrigin: string
  linkedPeerOrigin: string
  localName: string
  pairedOthers: Array<{ origin: string; label: string }>
}

type RemoveHomeDeviceDeps = {
  forgetPeer?: (origin: string) => void
  setMinePeer?: (origin: string, mine: boolean) => void
  replicaAvailable?: () => boolean
  getDevice?: (deviceId: string) => { origin?: string; deviceId: string } | null
  removeDevice?: (deviceId: string) => void
}

type RemoveHomeDeviceResult = {
  ok: boolean
  origin?: string
  deviceId?: string
}

type PeerMicConsumeOpts = {
  rpc: (body: Record<string, unknown>) => Promise<{
    ok: boolean
    body: Record<string, unknown>
  }>
  sessionId: string
  sinceByte: number
  onChunk: (pcmBase64: string, sampleRate: number) => void
}

export type HostNodeSurfaceSet = {
  MineDevicePickModal?: ComponentType
  MineSlotSwitchBar?: ComponentType
  MineSensorConsentModal?: ComponentType
  SessionDataConsentModal?: ComponentType
  consumePeerMicSnapshot?: (
    opts: PeerMicConsumeOpts,
  ) => Promise<{ sinceByte: number; forwarded: boolean }>
  hostProbeMineEnv?: (
    action: string,
    body?: Record<string, unknown>,
  ) => Promise<ProbeResult>
  PeerSpaceSurfaceView?: ComponentType<PeerSpaceSurfaceProps>
  MineClaimHostBridge?: ComponentType<HostNodeMessageProps>
  MineShareScopeModal?: ComponentType<MineShareScopeSurfaceProps>
  shareToMineMenuLabel?: (app: PocketApp, t: Translate) => string
  MinePeerMenuGrid?: ComponentType<MinePeerMenuGridSurfaceProps>
  DshMineAdminApp?: ComponentType
  DshMineRailApp?: ComponentType
  hostProbeMineDevices?: (
    action: string,
    body?: Record<string, unknown>,
  ) => ProbeResult
  MineJoinConfirmModal?: ComponentType<MineJoinConfirmSurfaceProps>
  PairOfferHostBridge?: ComponentType<HostNodeMessageProps>
  HomeDeviceMenu?: ComponentType<HomeDeviceMenuSurfaceProps>
  buildHomeDeviceMenuRows?: (opts: HomeDeviceMenuRowsOpts) => HomeDeviceRow[]
  markOfflineDeviceRows?: (
    rows: HomeDeviceRow[],
    offlineOrigins: ReadonlySet<string>,
  ) => HomeDeviceRow[]
  currentHomeDeviceRow?: (opts: CurrentHomeDeviceOpts) => HomeDeviceRow
  removeHomeDevice?: (
    row: HomeDeviceRow,
    deps?: RemoveHomeDeviceDeps,
  ) => RemoveHomeDeviceResult
}

let surfaces: HostNodeSurfaceSet = {}
let epoch = 0
const listeners = new Set<() => void>()

function emit(): void {
  epoch += 1
  for (const listener of listeners) listener()
}

export function hostNodeSurfaceEpoch(): number {
  return epoch
}

export function subscribeHostNodeSurfaces(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function readHostNodeSurface<K extends keyof HostNodeSurfaceSet>(
  key: K,
): HostNodeSurfaceSet[K] | null {
  return surfaces[key] ?? null
}

export function registerHostNodeSurfaces(
  part: HostNodeSurfaceSet,
): () => void {
  const keys = Object.keys(part) as (keyof HostNodeSurfaceSet)[]
  const previous: HostNodeSurfaceSet = {}
  for (const key of keys) {
    previous[key] = surfaces[key] as never
  }
  surfaces = { ...surfaces, ...part }
  emit()
  return () => {
    const next: HostNodeSurfaceSet = { ...surfaces }
    for (const key of keys) {
      if (next[key] !== part[key]) continue
      if (previous[key] === undefined) delete next[key]
      else next[key] = previous[key] as never
    }
    surfaces = next
    emit()
  }
}

export function resetHostNodeSurfacesForTests(): void {
  surfaces = {}
  emit()
}

export function useHostNodeSurface<K extends keyof HostNodeSurfaceSet>(
  key: K,
): HostNodeSurfaceSet[K] | null {
  return useSyncExternalStore(
    subscribeHostNodeSurfaces,
    () => readHostNodeSurface(key),
    () => null,
  )
}

export function lazyHostSurface<P extends object>(
  load: () => Promise<ComponentType<P>>,
): ComponentType<P> {
  function LazySurface(props: P): ReactElement | null {
    const [View, setView] = useState<ComponentType<P> | null>(null)
    const [failed, setFailed] = useState<Error | null>(null)
    useEffect(() => {
      let gone = false
      void load().then(
        (Next) => {
          if (!gone) setView(() => Next)
        },
        (err: unknown) => {
          if (!gone) setFailed(err instanceof Error ? err : new Error(String(err)))
        },
      )
      return () => {
        gone = true
      }
    }, [])
    if (failed) throw failed
    return View ? createElement(View, props) : null
  }
  return LazySurface
}

function mounted<P extends object>(
  key: keyof HostNodeSurfaceSet,
): (props: P) => ReactElement | null {
  function Surface(props: P): ReactElement | null {
    const View = useHostNodeSurface(key) as ComponentType<P> | null
    if (!View) return null
    return createElement(View, props)
  }
  Surface.displayName = key
  return Surface
}

export const MineDevicePickModal = mounted('MineDevicePickModal')
export const MineSlotSwitchBar = mounted('MineSlotSwitchBar')
export const MineSensorConsentModal = mounted('MineSensorConsentModal')
export const SessionDataConsentModal = mounted('SessionDataConsentModal')
export const PeerSpaceSurfaceView = mounted<PeerSpaceSurfaceProps>(
  'PeerSpaceSurfaceView',
)
export const MineClaimHostBridge = mounted<HostNodeMessageProps>(
  'MineClaimHostBridge',
)
export const MineShareScopeModal = mounted<MineShareScopeSurfaceProps>(
  'MineShareScopeModal',
)
export const MinePeerMenuGrid = mounted<MinePeerMenuGridSurfaceProps>(
  'MinePeerMenuGrid',
)
export const MineJoinConfirmModal = mounted<MineJoinConfirmSurfaceProps>(
  'MineJoinConfirmModal',
)
export const PairOfferHostBridge = mounted<HostNodeMessageProps>(
  'PairOfferHostBridge',
)
export const HomeDeviceMenu = mounted<HomeDeviceMenuSurfaceProps>(
  'HomeDeviceMenu',
)

export function shareToMineMenuLabel(
  app: PocketApp,
  t: Translate,
): string | null {
  return surfaces.shareToMineMenuLabel?.(app, t) ?? null
}

export function buildHomeDeviceMenuRows(
  opts: HomeDeviceMenuRowsOpts,
): HomeDeviceRow[] {
  return surfaces.buildHomeDeviceMenuRows?.(opts) ?? []
}

export function markOfflineDeviceRows(
  rows: HomeDeviceRow[],
  offlineOrigins: ReadonlySet<string>,
): HomeDeviceRow[] {
  return surfaces.markOfflineDeviceRows?.(rows, offlineOrigins) ?? rows
}

export function currentHomeDeviceRow(opts: CurrentHomeDeviceOpts): HomeDeviceRow {
  return (
    surfaces.currentHomeDeviceRow?.(opts) ?? {
      id: 'local',
      kind: 'local',
      name: opts.localName,
    }
  )
}

export function removeHomeDevice(
  row: HomeDeviceRow,
  deps?: RemoveHomeDeviceDeps,
): RemoveHomeDeviceResult {
  return surfaces.removeHomeDevice?.(row, deps) ?? { ok: false }
}

export function hostNodeSurfaceElement<K extends keyof HostNodeSurfaceSet>(
  key: K,
  props: object,
): ReactElement | null {
  const View = readHostNodeSurface(key) as ComponentType<object> | null
  if (!View) return null
  return createElement(View, props)
}
