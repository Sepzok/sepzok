/**
 * Host publishes create-floor data. The light-app package paints it.
 * The host does not register companion pages.
 */
import {
  createContext,
  useCallback,
  useContext,
  useSyncExternalStore,
  type ReactNode,
} from 'react'
import type { IdeaBenchOverlay } from '../../components/CreateIdeaWorkbench.tsx'
import type { KeptIdea } from '../createGuide/ideaKeep.ts'
import type { CreatePageId } from './createSurfaces.ts'
import type { StudioPluginHost } from './studioPluginHost.ts'

export type IdeaBenchModel = {
  locale: 'zh-CN' | 'en'
  overlay: IdeaBenchOverlay
  kitBody: ReactNode
  kitTags: readonly string[]
  keeps: readonly KeptIdea[]
  cardTitle: string
  cardBody: string
  cardMix: string
  /** Visible failure on the idea spot. Does not replace the card. */
  notice: string
  loading: boolean
  busy: boolean
  labels: {
    refresh: string
    changeDirection: string
    expand: string
    collapse: string
    expandCard: string
    notes: string
    notesClose: string
    idle: string
    more: string
    execute: string
    discard: string
    keep: string
    fork: string
    kit: string
    keepList: string
    emptyKeep: string
    loading: string
    scopePicks: string
    clearScope: string
    leavesDone: string
    levelBack: string
    descendantPicked: string
  }
  notesOpen: boolean
  active: boolean
  onToggleNotes: () => void
  onScopeChange: (scopeIds: string[]) => void
  onChangeDirection: () => void
  onDiscard: () => void
  onKeep: () => void
  onExecute: () => void
  onFork: () => void
  onOpenKit: () => void
  onOpenKeeps: () => void
  onKeepExecute: (id: string) => void
  onKeepDiscard: (id: string) => void
}

export type IdeaFloorModel = {
  iterateScope: boolean
  showIdeaScope: boolean
  ideaScopeOpen: boolean
  /** Inspire board or scope supplement is open (idea page has surface content). */
  ideaSurfaceActive: boolean
  scope: ReactNode
  inspireLabel: string
  inspireDisabled: boolean
  onOpenInspire: () => void
  bench: IdeaBenchModel | null
}

export type PlanFloorModel = {
  body: ReactNode
}

export type HistoryFloorModel = {
  body: ReactNode
}

export type CreateFloorsSnapshot = {
  idea: IdeaFloorModel | null
  plan: PlanFloorModel | null
  history: HistoryFloorModel | null
  preview: ReactNode
  previewReady: boolean
  foot: ReactNode
  /** Host create page. The package opens the matching stage. */
  requestedPage: CreatePageId
  onDismissPage: () => void
  onRequestPage: (page: CreatePageId) => void
}

const EMPTY_FLOORS: CreateFloorsSnapshot = {
  idea: null,
  plan: null,
  history: null,
  preview: null,
  previewReady: false,
  foot: null,
  requestedPage: 'process',
  onDismissPage: () => {},
  onRequestPage: () => {},
}

const snapshots = new Map<StudioPluginHost, CreateFloorsSnapshot>()
const listeners = new Map<StudioPluginHost, Set<() => void>>()

const StudioSessionContext = createContext<StudioPluginHost | null>(null)

/** The one foreground session. Page chrome outside the provider reads this. */
let foregroundHost: StudioPluginHost | null = null

export function bindForegroundSessionHost(host: StudioPluginHost): void {
  foregroundHost = host
}

/** Drop the foreground pointer only when it still names this session. */
export function clearForegroundSessionHost(host: StudioPluginHost): void {
  if (foregroundHost === host) foregroundHost = null
}

export function resolveStudioSessionHost(
  fromContext: StudioPluginHost | null,
): StudioPluginHost {
  if (fromContext) return fromContext
  if (foregroundHost) return foregroundHost
  throw new Error('创作会话尚未就绪')
}

export function StudioSessionProvider({
  host,
  children,
}: {
  host: StudioPluginHost
  children: ReactNode
}) {
  return (
    <StudioSessionContext.Provider value={host}>{children}</StudioSessionContext.Provider>
  )
}

export function useStudioSessionHost(): StudioPluginHost {
  return resolveStudioSessionHost(useContext(StudioSessionContext))
}

function emit(host: StudioPluginHost): void {
  const set = listeners.get(host)
  if (!set) return
  for (const fn of set) fn()
}

/** Visible to children rendered later in the same commit. Does not notify. */
export function assignCreateFloors(host: StudioPluginHost, next: CreateFloorsSnapshot): void {
  snapshots.set(host, next)
}

export function emitCreateFloors(host: StudioPluginHost): void {
  emit(host)
}

export function publishCreateFloors(host: StudioPluginHost, next: CreateFloorsSnapshot): void {
  snapshots.set(host, next)
  emit(host)
}

export function subscribeCreateFloors(host: StudioPluginHost, fn: () => void): () => void {
  let set = listeners.get(host)
  if (!set) {
    set = new Set()
    listeners.set(host, set)
  }
  set.add(fn)
  return () => {
    set?.delete(fn)
    if (set && set.size === 0) listeners.delete(host)
  }
}

export function getCreateFloors(host: StudioPluginHost): CreateFloorsSnapshot {
  return snapshots.get(host) ?? EMPTY_FLOORS
}

/** Drop this session's snapshot so a closed session does not stay in the map. */
export function releaseCreateFloors(host: StudioPluginHost): void {
  snapshots.delete(host)
  listeners.delete(host)
}

export function useCreateFloors(): CreateFloorsSnapshot {
  const host = useStudioSessionHost()
  const subscribe = useCallback(
    (fn: () => void) => subscribeCreateFloors(host, fn),
    [host],
  )
  const get = useCallback(() => getCreateFloors(host), [host])
  return useSyncExternalStore(subscribe, get, get)
}

/** Workspace / account switch: drop create-floor snapshots; keep subscriber sets. */
export function clearCreateFloorsForWorkspaceSwitch(): void {
  const hosts = new Set<StudioPluginHost>([
    ...snapshots.keys(),
    ...listeners.keys(),
  ])
  snapshots.clear()
  foregroundHost = null
  for (const host of hosts) emit(host)
}

export function resetCreateFloorsForTests(): void {
  snapshots.clear()
  listeners.clear()
  foregroundHost = null
}
