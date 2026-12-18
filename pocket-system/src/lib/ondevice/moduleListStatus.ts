import { isOnDeviceEnginePackId, onDevicePackDependencies } from './packDownload.ts'
import type { SetupQueueSnapshot } from './setupQueue.ts'

export type ModuleListDownloadPhase = 'idle' | 'waiting' | 'downloading' | 'loading'

export type ModuleListDownloadSource = 'self' | 'engine'

export type ModuleListDownloadCopyKind = 'engine' | 'model' | 'waiting' | 'loading' | ''

export type ModuleListDownloadStatus = {
  phase: ModuleListDownloadPhase
  received: number
  total: number
  source: ModuleListDownloadSource
}

function fromActiveRow(
  row: { phase: string; received: number; total: number },
  source: ModuleListDownloadSource,
): ModuleListDownloadStatus | null {
  if (row.phase === 'downloading') {
    return { phase: 'downloading', received: row.received, total: row.total, source }
  }
  if (row.phase === 'loading') {
    return { phase: 'loading', received: row.received, total: row.total, source }
  }
  return null
}

export function moduleListDownloadStatus(
  packId: string,
  snap: SetupQueueSnapshot,
): ModuleListDownloadStatus {
  const id = packId.trim()
  const row = id ? snap.items.find((item) => item.id === id) : undefined
  const self = row ? fromActiveRow(row, 'self') : null
  if (self) return self
  if (row?.phase === 'queued') {
    const deps = onDevicePackDependencies(id)
    const dep = snap.items.find(
      (item) =>
        deps.includes(item.id) && (item.phase === 'downloading' || item.phase === 'loading'),
    )
    const inherited = dep ? fromActiveRow(dep, 'engine') : null
    if (inherited) return inherited
    return { phase: 'waiting', received: 0, total: 0, source: 'self' }
  }
  return { phase: 'idle', received: 0, total: 0, source: 'self' }
}

export function moduleListDownloadPercent(status: ModuleListDownloadStatus): number {
  if (status.phase !== 'downloading' || status.total <= 0) return 0
  return Math.min(99, Math.round((status.received / status.total) * 100))
}

/** Engine vs model copy for an in-flight pack, including inherited engine progress. */
export function moduleListDownloadCopyKind(
  packId: string,
  status: ModuleListDownloadStatus,
): ModuleListDownloadCopyKind {
  if (status.phase === 'waiting') return 'waiting'
  if (status.phase === 'loading') return 'loading'
  if (status.phase !== 'downloading') return ''
  if (status.source === 'engine' || isOnDeviceEnginePackId(packId)) return 'engine'
  return 'model'
}

export function formatModuleListDownloadLabel(
  packId: string,
  status: ModuleListDownloadStatus,
  copy: {
    engine: string
    enginePct: (pct: number) => string
    model: string
    modelPct: (pct: number) => string
    waiting: string
    loading: string
  },
): string {
  const kind = moduleListDownloadCopyKind(packId, status)
  if (kind === 'waiting') return copy.waiting
  if (kind === 'loading') return copy.loading
  if (kind === 'engine' || kind === 'model') {
    const pct = moduleListDownloadPercent(status)
    if (kind === 'engine') return pct > 0 ? copy.enginePct(pct) : copy.engine
    return pct > 0 ? copy.modelPct(pct) : copy.model
  }
  return ''
}
