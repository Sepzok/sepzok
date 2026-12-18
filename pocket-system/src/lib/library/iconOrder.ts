import { hostStorageGet, hostStorageRemove, hostStorageSet } from '../hostStorage.ts'
import {
  sortAppsOldestFirst,
  type AppScreenSortable,
} from './appScreenPager.ts'

export const LAUNCHER_ICON_ORDER_KEY = 'sepzok.launcher.iconOrder'

const listeners = new Set<() => void>()
let snapshot: string[] = []

function notify(): void {
  for (const fn of listeners) {
    try {
      fn()
    } catch {
      /* ignore */
    }
  }
}

function setSnapshot(next: string[]): string[] {
  if (snapshot.length === next.length && snapshot.every((id, i) => id === next[i])) {
    return snapshot
  }
  snapshot = next
  return snapshot
}

export function subscribeIconOrder(fn: () => void): () => void {
  listeners.add(fn)
  return () => {
    listeners.delete(fn)
  }
}

export function parseIconOrder(raw: unknown): string[] {
  if (!Array.isArray(raw)) return []
  const seen = new Set<string>()
  const out: string[] = []
  for (const id of raw) {
    if (typeof id !== 'string') continue
    const trimmed = id.trim()
    if (!trimmed || seen.has(trimmed)) continue
    seen.add(trimmed)
    out.push(trimmed)
  }
  return out
}

export function loadIconOrder(): string[] {
  try {
    const raw = hostStorageGet(LAUNCHER_ICON_ORDER_KEY)
    if (!raw) return setSnapshot([])
    return setSnapshot(parseIconOrder(JSON.parse(raw) as unknown))
  } catch {
    return setSnapshot([])
  }
}

/** @returns false when storage write failed. Empty list removes the key. */
export function saveIconOrder(ids: readonly string[]): boolean {
  const next = parseIconOrder(ids)
  try {
    if (next.length === 0) {
      hostStorageRemove(LAUNCHER_ICON_ORDER_KEY)
    } else {
      hostStorageSet(LAUNCHER_ICON_ORDER_KEY, JSON.stringify(next))
    }
    const ok =
      next.length === 0
        ? loadIconOrder().length === 0
        : loadIconOrder().join('\0') === next.join('\0')
    if (ok) {
      setSnapshot(next)
      notify()
      void import('../homeSnapshot.ts').then((m) => m.rewriteHomeSnapshotIcons())
      void import('../durableStore/libraryChrome.ts').then((m) =>
        m.schedulePersistLibraryChrome(),
      )
    }
    return ok
  } catch {
    return false
  }
}

export function sortAppsByIconOrder<T extends AppScreenSortable>(
  apps: readonly T[],
  orderIds: readonly string[] = loadIconOrder(),
): T[] {
  if (apps.length <= 1) return [...apps]
  const order = parseIconOrder(orderIds)
  if (order.length === 0) return sortAppsOldestFirst(apps)
  const rank = new Map(order.map((id, index) => [id, index]))
  const hits: T[] = []
  const leftovers: T[] = []
  for (const app of apps) {
    if (rank.has(app.id)) hits.push(app)
    else leftovers.push(app)
  }
  hits.sort((a, b) => (rank.get(a.id) ?? 0) - (rank.get(b.id) ?? 0))
  return [...hits, ...sortAppsOldestFirst(leftovers)]
}

/**
 * Compact remaining ids, then splice parked at `index`.
 * `index` is among remaining real apps (0 = front, remaining.length = append).
 */
export function insertParkedAt(
  order: readonly string[],
  parkedId: string,
  index: number,
): string[] {
  const parked = parkedId.trim()
  if (!parked) return parseIconOrder(order)
  const rest = parseIconOrder(order).filter((id) => id !== parked)
  const at = Number.isFinite(index) ? Math.trunc(index) : rest.length
  const clamped = Math.max(0, Math.min(rest.length, at))
  return [...rest.slice(0, clamped), parked, ...rest.slice(clamped)]
}

export function saveIconOrderAfterPlace<T extends AppScreenSortable>(
  apps: readonly T[],
  parkedId: string,
  index: number,
): boolean {
  const current = sortAppsByIconOrder(apps).map((app) => app.id)
  return saveIconOrder(insertParkedAt(current, parkedId, index))
}

export type IconOrderSlot = {
  kind: 'slot'
  id: string
  index: number
}

export type IconOrderHole = {
  kind: 'hole'
  id: 'hole'
  index: number
}

/**
 * Insert index among remaining apps. Occupied cells split left/right;
 * a hole keeps its index; pad slots and draft append. Peek panes return null.
 */
export function resolveRepositionHit(input: {
  paneSide?: string | null
  kind: string
  appIndex: number
  remainingCount: number
  fractionX: number
}): number | null {
  if (input.paneSide === 'before' || input.paneSide === 'after') return null
  const remaining = Math.max(0, Math.trunc(input.remainingCount))
  const at = Math.max(0, Math.trunc(input.appIndex))
  if (input.kind === 'app') {
    if (!(input.fractionX >= 0.5)) return Math.min(remaining, at)
    return Math.min(remaining, at + 1)
  }
  if (input.kind === 'hole') return Math.min(remaining, at)
  if (input.kind === 'slot' || input.kind === 'draft') return remaining
  return null
}

/** Pad the last page with empty drop slots. A full last page gets an extra empty page. */
export function padIconOrderSlots<T extends { id: string }>(
  cells: readonly T[],
  pageSize: number,
): Array<T | IconOrderSlot> {
  const size = Math.max(1, Math.trunc(pageSize))
  const remainder = cells.length % size
  const padCount = remainder === 0 ? size : size - remainder
  const out: Array<T | IconOrderSlot> = [...cells]
  for (let i = 0; i < padCount; i += 1) {
    const index = cells.length + i
    out.push({ kind: 'slot', id: `slot:${index}`, index })
  }
  return out
}

/** Splice a vacancy among remaining apps so occupants shift instead of being replaced. */
export function cellsWithSqueezeHole<T extends { id: string; kind?: string }>(
  packed: readonly T[],
  insertIndex: number,
  pageSize: number,
): Array<T | IconOrderHole | IconOrderSlot> {
  const apps: T[] = []
  const rest: T[] = []
  for (const cell of packed) {
    if (cell.kind === 'app') apps.push(cell)
    else rest.push(cell)
  }
  const at = Math.max(0, Math.min(apps.length, Math.trunc(insertIndex)))
  const hole: IconOrderHole = { kind: 'hole', id: 'hole', index: at }
  return padIconOrderSlots([...apps.slice(0, at), hole, ...apps.slice(at), ...rest], pageSize)
}

/** Hydrate only a non-empty durable list so `[]` cannot wipe a local order. */
export function hydrateIconOrder(raw: unknown): void {
  const next = parseIconOrder(raw)
  if (next.length === 0) return
  try {
    hostStorageSet(LAUNCHER_ICON_ORDER_KEY, JSON.stringify(next))
    setSnapshot(next)
    notify()
  } catch {
    /* private mode */
  }
}
