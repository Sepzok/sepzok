import type {
  PlanViewMode,
  ShowcaseKind,
  ShowcaseOpenSource,
  ShowcasePhase,
  ShowcaseQueueItem,
} from './companionShowcase.ts'
import { enqueueShowcase } from './companionShowcase.ts'

export type CompanionShowcaseState = {
  activeKind: ShowcaseKind | null
  source: ShowcaseOpenSource | null
  phase: ShowcasePhase
  /** Concise reveal token — bump to restart stagger. */
  planRevealToken: number
  /**
   * Host asks the preview device to play skeleton + scan. The device clears it
   * when the scan finishes (or cannot run); the showcase waits for that.
   */
  previewScanActive: boolean
  /**
   * Bumped by `requestPreviewDeviceScan` so a refresh can restart the wipe
   * while a previous scan was still marked active.
   */
  previewScanEpoch: number
  planViewMode: PlanViewMode
  /** True only for the first system plan reveal, when the model really was thinking. */
  planThinking: boolean
}

const initial: CompanionShowcaseState = {
  activeKind: null,
  source: null,
  phase: 'idle',
  planRevealToken: 0,
  previewScanActive: false,
  previewScanEpoch: 0,
  planViewMode: 'steps',
  planThinking: false,
}

let state: CompanionShowcaseState = { ...initial }
const listeners = new Set<() => void>()
/** Host hook drains this; ask handlers can push before the hook mounts. */
let pendingQueue: ShowcaseQueueItem[] = []
let queueListener: ((queue: readonly ShowcaseQueueItem[]) => void) | null =
  null

function notify(): void {
  for (const listener of listeners) listener()
}

export function getCompanionShowcaseState(): CompanionShowcaseState {
  return state
}

export function subscribeCompanionShowcase(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function patchCompanionShowcase(
  patch: Partial<CompanionShowcaseState>,
): void {
  state = { ...state, ...patch }
  notify()
}

/**
 * Play the create-preview skeleton → top-down scan (same as opening the
 * preview page). Safe to call on reload / refresh while a scan is mid-flight.
 */
export function requestPreviewDeviceScan(): void {
  state = {
    ...state,
    previewScanActive: true,
    previewScanEpoch: state.previewScanEpoch + 1,
  }
  notify()
}

/** Enqueue from any host path (ask handlers) without waiting for the hook. */
export function requestCompanionShowcase(
  kind: ShowcaseKind,
  source: ShowcaseOpenSource,
): void {
  pendingQueue = enqueueShowcase(pendingQueue, { kind, source })
  queueListener?.(pendingQueue)
}

export function bindCompanionShowcaseQueue(
  listener: (queue: readonly ShowcaseQueueItem[]) => void,
): () => void {
  queueListener = listener
  if (pendingQueue.length) listener(pendingQueue)
  return () => {
    if (queueListener === listener) queueListener = null
  }
}

export function takeCompanionShowcasePendingQueue(): ShowcaseQueueItem[] {
  const out = pendingQueue
  pendingQueue = []
  return out
}

export function resetCompanionShowcaseForTests(): void {
  state = { ...initial }
  pendingQueue = []
  notify()
}
