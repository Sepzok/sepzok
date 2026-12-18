import type { AppIcon, HomeWidgetSize, PocketApp } from '../types.ts'
import { noteHostLoad } from './diagnostics/hostLoadTrace.ts'
import {
  hostStorageGet,
  hostStorageRemove,
  hostStorageSet,
} from './hostStorage.ts'

export const HOME_SNAPSHOT_KEY = 'sepzok.home.snapshot.v1'
export const HOME_SNAPSHOT_EVENT = 'sepzok-home-snapshot'

/**
 * Cold-start launcher index: id / name / icon meta (+ slim conversation for chats).
 * Catalog glyphs paint from static `/app-icons/*.svg` — never embed PNG data URLs.
 * Conversation preview may be empty until a later idle hydrate — still enough to
 * list the row (title / icon) on the chats surface.
 */
export type HomeSnapshotApp = Pick<
  PocketApp,
  | 'id'
  | 'name'
  | 'icon'
  | 'updatedAt'
  | 'createdAt'
  | 'presetId'
  | 'role'
  | 'origin'
  | 'archivedAt'
  | 'createPending'
  | 'lastOpenedAt'
  | 'openCount'
  | 'conversation'
> & {
  listPreview?: PocketApp['listPreview']
  homeWidget?: PocketApp['homeWidget']
}

export type HomeSnapshotWidget = {
  appId: string
  name: string
  size: HomeWidgetSize
  icon?: AppIcon
  pageIndex: number
}

let lastSnapshotApps: PocketApp[] = []
let lastSnapshotWidgets: HomeSnapshotWidget[] = []

function emitHomeSnapshotChange(): void {
  if (typeof window === 'undefined') return
  window.dispatchEvent(new Event(HOME_SNAPSHOT_EVENT))
}

function slimConversation(
  conversation: PocketApp['conversation'],
): PocketApp['conversation'] | undefined {
  if (!conversation || typeof conversation !== 'object') return undefined
  if (typeof conversation.at !== 'number' || !Number.isFinite(conversation.at)) {
    return undefined
  }
  const preview =
    typeof conversation.preview === 'string' ? conversation.preview : ''
  const role =
    conversation.role === 'user' || conversation.role === 'assistant'
      ? conversation.role
      : undefined
  return role ? { preview, at: conversation.at, role } : { preview, at: conversation.at }
}

function slimApp(app: PocketApp): HomeSnapshotApp {
  const conversation = slimConversation(app.conversation)
  return {
    id: app.id,
    name: app.name,
    icon: app.icon,
    updatedAt: app.updatedAt,
    createdAt: app.createdAt,
    presetId: app.presetId,
    role: app.role,
    origin: app.origin,
    archivedAt: app.archivedAt,
    createPending: app.createPending,
    lastOpenedAt: app.lastOpenedAt,
    openCount: app.openCount,
    listPreview: app.listPreview,
    homeWidget: app.homeWidget,
    ...(conversation ? { conversation } : {}),
  }
}

function slimWidget(row: HomeSnapshotWidget): HomeSnapshotWidget {
  return {
    appId: row.appId,
    name: row.name,
    size: row.size,
    icon: row.icon,
    pageIndex: row.pageIndex,
  }
}

function persistSnapshot(
  apps: PocketApp[],
  widgets: HomeSnapshotWidget[] = lastSnapshotWidgets,
): boolean {
  try {
    const slim = apps.map((app) => slimApp(app))
    const slimWidgets = widgets.map((row) => slimWidget(row))
    hostStorageSet(
      HOME_SNAPSHOT_KEY,
      JSON.stringify({ apps: slim, widgets: slimWidgets, savedAt: Date.now() }),
    )
    return true
  } catch {
    // Quota / storage refusal: leave a load record so the cold-start miss is traceable.
    noteHostLoad('home_snapshot_persist_failed', 0)
    return false
  }
}

function parseSnapshotWidgets(raw: unknown): HomeSnapshotWidget[] {
  if (!Array.isArray(raw)) return []
  const out: HomeSnapshotWidget[] = []
  for (const row of raw) {
    if (!row || typeof row !== 'object' || Array.isArray(row)) continue
    const rec = row as Record<string, unknown>
    if (typeof rec.appId !== 'string' || typeof rec.name !== 'string') continue
    if (rec.size !== 's' && rec.size !== 'm' && rec.size !== 'l') continue
    const pageIndex =
      typeof rec.pageIndex === 'number' && Number.isFinite(rec.pageIndex)
        ? rec.pageIndex
        : 0
    const icon = rec.icon as AppIcon | undefined
    out.push({
      appId: rec.appId,
      name: rec.name,
      size: rec.size,
      icon,
      pageIndex,
    })
  }
  return out
}

export function readHomeSnapshot(): PocketApp[] {
  try {
    const raw = hostStorageGet(HOME_SNAPSHOT_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw) as {
      apps?: HomeSnapshotApp[]
      widgets?: unknown
    }
    if (!Array.isArray(parsed.apps)) return []
    const apps: PocketApp[] = []
    for (const row of parsed.apps) {
      if (!row || typeof row.id !== 'string' || typeof row.name !== 'string') {
        continue
      }
      const rest = { ...row } as HomeSnapshotApp & { iconPng?: string }
      delete rest.iconPng
      apps.push(rest as PocketApp)
    }
    lastSnapshotApps = apps
    lastSnapshotWidgets = parseSnapshotWidgets(parsed.widgets)
    return apps
  } catch {
    return []
  }
}

export function readHomeSnapshotWidgets(): HomeSnapshotWidget[] {
  if (lastSnapshotWidgets.length) return lastSnapshotWidgets
  try {
    const raw = hostStorageGet(HOME_SNAPSHOT_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw) as { widgets?: unknown }
    lastSnapshotWidgets = parseSnapshotWidgets(parsed.widgets)
    return lastSnapshotWidgets
  } catch {
    return []
  }
}

export function writeHomeSnapshot(apps: PocketApp[]): void {
  lastSnapshotApps = apps
  persistSnapshot(apps)
}

export function writeHomeSnapshotWidgets(widgets: HomeSnapshotWidget[]): void {
  lastSnapshotWidgets = widgets
  if (!lastSnapshotApps.length) readHomeSnapshot()
  persistSnapshot(lastSnapshotApps, widgets)
}

/** Cold-start tiles from the last saved dashboard page (no files / iframe). */
export function snapshotWidgetPlaceholderApp(
  row: HomeSnapshotWidget,
): PocketApp {
  return {
    id: row.appId,
    name: row.name,
    description: '',
    files: {},
    entry: 'index.html',
    messages: [],
    createdAt: 0,
    updatedAt: 0,
    icon: row.icon,
    homeWidget: { entry: 'widget.html', size: row.size },
  }
}

/** @deprecated Icons are static; kept as a no-op for call sites mid-migration. */
export function rewriteHomeSnapshotIcons(): void {
  /* no iconPng copies in the snapshot */
}

/** Raw localStorage value for workspace park/restore. */
export function snapshotLiveHomeSnapshotRaw(): string | null {
  try {
    return hostStorageGet(HOME_SNAPSHOT_KEY)
  } catch {
    return null
  }
}

export function applyLiveHomeSnapshotRaw(raw: string | null): void {
  try {
    if (raw) hostStorageSet(HOME_SNAPSHOT_KEY, raw)
    else hostStorageRemove(HOME_SNAPSHOT_KEY)
  } catch {
    /* quota / private mode */
  }
  lastSnapshotApps = []
  lastSnapshotWidgets = []
  if (raw) readHomeSnapshot()
  emitHomeSnapshotChange()
}

/** Clear live catalog snapshot so the previous account cannot keep painting. */
export function blankHomeSnapshotLive(): void {
  try {
    hostStorageRemove(HOME_SNAPSHOT_KEY)
  } catch {
    /* ignore */
  }
  lastSnapshotApps = []
  lastSnapshotWidgets = []
  emitHomeSnapshotChange()
}

export function subscribeHomeSnapshot(onChange: () => void): () => void {
  if (typeof window === 'undefined') return () => {}
  window.addEventListener(HOME_SNAPSHOT_EVENT, onChange)
  return () => window.removeEventListener(HOME_SNAPSHOT_EVENT, onChange)
}
