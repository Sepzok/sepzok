/**
 * One shared repair queue for the host shell. Survives React StrictMode
 * remounts; UI subscribes via the active snapshot.
 */
import { reportProcessError } from '../diagnostics/reportProcessError.ts'
import {
  listPendingRepairs,
  markRepairApplied,
  type HostDataRepair,
  type HostDataRepairProgress,
  type HostDataRepairTarget,
} from './registry.ts'

export type HostDataRepairUiState = {
  repairId: string
  targets: HostDataRepairTarget[]
  progress: HostDataRepairProgress
  error: boolean
} | null

type Listener = () => void

let uiState: HostDataRepairUiState = null
const listeners = new Set<Listener>()
let queuePromise: Promise<void> | null = null
let onRepairedHook: (() => void | Promise<void>) | null = null

function emit(): void {
  for (const listener of listeners) listener()
}

function setUiState(next: HostDataRepairUiState): void {
  uiState = next
  emit()
}

export function getHostDataRepairUiState(): HostDataRepairUiState {
  return uiState
}

export function subscribeHostDataRepairUi(listener: Listener): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function setHostDataRepairOnRepaired(
  hook: (() => void | Promise<void>) | null,
): void {
  onRepairedHook = hook
}

async function processRepair(repair: HostDataRepair): Promise<boolean> {
  let targets: HostDataRepairTarget[]
  try {
    targets = await repair.collectTargets()
  } catch (error) {
    reportProcessError(error, {
      kind: 'host',
      tags: ['host-data-repair', 'scan', repair.id],
    })
    setUiState({
      repairId: repair.id,
      targets: [],
      progress: { appName: '', current: 0, total: 0 },
      error: true,
    })
    return false
  }
  if (targets.length === 0) {
    markRepairApplied(repair.id)
    return true
  }
  setUiState({
    repairId: repair.id,
    targets,
    progress: {
      appName: targets[0]?.name ?? '',
      current: 0,
      total: targets.length,
    },
    error: false,
  })
  try {
    await repair.apply(targets, (progress) => {
      setUiState({
        repairId: repair.id,
        targets,
        progress,
        error: false,
      })
    })
    markRepairApplied(repair.id)
    await onRepairedHook?.()
    setUiState(null)
    return true
  } catch (error) {
    reportProcessError(error, {
      kind: 'host',
      tags: ['host-data-repair', repair.id],
    })
    setUiState({
      repairId: repair.id,
      targets,
      progress:
        uiState && uiState.repairId === repair.id
          ? uiState.progress
          : {
              appName: targets[0]?.name ?? '',
              current: 0,
              total: targets.length,
            },
      error: true,
    })
    return false
  }
}

async function runPendingQueue(): Promise<void> {
  for (const repair of listPendingRepairs()) {
    const ok = await processRepair(repair)
    if (!ok) return
  }
}

/** Start the queue once; later callers share the same promise. */
export function ensureHostDataRepairQueue(): Promise<void> {
  if (!queuePromise) {
    queuePromise = runPendingQueue().finally(() => {
      queuePromise = null
    })
  }
  return queuePromise
}

/** Retry the failed repair (re-scan), then continue the queue. */
export function retryHostDataRepair(): Promise<void> {
  if (queuePromise) return queuePromise
  const failedId = uiState?.repairId
  queuePromise = (async () => {
    if (failedId) {
      const repair = listPendingRepairs().find((row) => row.id === failedId)
      if (repair) {
        const ok = await processRepair(repair)
        if (!ok) return
      }
    }
    await runPendingQueue()
  })().finally(() => {
    queuePromise = null
  })
  return queuePromise
}

/** Test helper: clear singleton queue state. */
export function resetHostDataRepairControllerForTests(): void {
  uiState = null
  queuePromise = null
  onRepairedHook = null
  listeners.clear()
}
