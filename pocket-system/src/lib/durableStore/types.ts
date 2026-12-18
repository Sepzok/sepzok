import type { ChatMessage, PocketApp } from '../../types.ts'
import type { AppAccessGrant } from '../appAccess/types.ts'
import type { HarnessChatSession, HarnessRule } from '../harness/types.ts'
import type { PocketScene } from '../scene/types.ts'
import type { UserSkinRecord } from '../../types.ts'

export const DURABLE_SCHEMA_VERSION = 1

export type DurableBatchId = 'apps' | 'extras' | 'notify' | 'secrets'

export type DurableBatchState = {
  ok: boolean
  sourceCount: number
  destCount: number
  at: number
}

export type DurableManifest = {
  schemaVersion: number
  migratedFrom?: string
  batches: Partial<Record<DurableBatchId, DurableBatchState>>
}

export type AppIndexEntry = {
  id: string
  name: string
  updatedAt: number
  createdAt: number
  role?: PocketApp['role']
  presetId?: string
  archivedAt?: number
  category?: string
  /** Hidden create discussion; does not hold a name until committed. */
  createPending?: boolean
}

export type AppIndexFile = {
  apps: AppIndexEntry[]
}

export type LibraryChrome = {
  categories?: string[]
  recentAppIds?: string[]
  favoriteAppIds?: string[]
  homeBrowseMode?: 'chrono' | 'category'
  /** Home launcher: this device vs linked peers. */
  homeScope?: 'mine' | 'linked' | 'local' | 'cloud'
  lastSession?: string | null
  iconOrder?: string[]
}

export type PocketAppMeta = Omit<PocketApp, 'files' | 'messages'>

export function splitApp(app: PocketApp): {
  meta: PocketAppMeta
  files: Record<string, string>
  messages: ChatMessage[]
} {
  const { files, messages, restorePoint: _point, ...meta } = app
  return {
    meta,
    files: files || {},
    messages: Array.isArray(messages) ? messages : [],
  }
}

export function joinApp(
  meta: PocketAppMeta,
  files: Record<string, string>,
  messages: ChatMessage[],
): PocketApp {
  return { ...meta, files, messages }
}

export function toIndexEntry(app: Pick<PocketApp, keyof AppIndexEntry>): AppIndexEntry {
  return {
    id: app.id,
    name: app.name,
    updatedAt: app.updatedAt,
    createdAt: app.createdAt,
    role: app.role,
    presetId: app.presetId,
    archivedAt: app.archivedAt,
    category: app.category,
    createPending: app.createPending || undefined,
  }
}

export type LlmTraceSnapshotRow = {
  sessionId: string
  text: string
  updatedAt: number
}

export type ExtrasSnapshot = {
  scenes: PocketScene[]
  skins: UserSkinRecord[]
  sessions: HarnessChatSession[]
  rules: HarnessRule[]
  grants: AppAccessGrant[]
  library: LibraryChrome
  llmTraces?: LlmTraceSnapshotRow[]
}

export type DurableReminder = {
  id: string
  appId: string
  fireAt: number
  title: string
  body: string
  tag: string
  vibrate: boolean
  createdAt: number
  mode?: 'brief' | 'persist'
}

export type DurableAlert = {
  id: string
  appId: string
  fireAt: number
  title: string
  body: string
  tag: string
  vibrate: boolean
  sound: boolean
  createdAt: number
}

export type DurableNotifySnapshot = {
  reminders: DurableReminder[]
  alerts: DurableAlert[]
}
