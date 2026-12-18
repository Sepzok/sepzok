/**
 * Sequential on-device download → load. Leaving the UI does not cancel.
 * Missing engines are queued as the same kind of download job as models.
 */
import { subscribeOnDeviceImageNative } from '../image/ondevice/infer.ts'
import {
  loadOnDeviceLlmModel,
  subscribeOnDeviceLlmNative,
} from '../llm/ondevice/infer.ts'
import { markOnDeviceModelInstalled } from '../llm/ondevice/prefs.ts'
import { subscribeOnDeviceOcrNative } from '../ocr/ondevice/infer.ts'
import { syncHostLlmToGatewayIfReady } from '../gateway/syncLlm.ts'
import { syncHostSpeechToGatewayIfReady } from '../gateway/syncSpeech.ts'
import {
  loadOnDeviceSpeechPack,
  subscribeOnDeviceSpeechNative,
} from '../speech/speechBridge.generated.ts'
import { markSpeechPackInstalled } from '../speech/speechBridge.generated.ts'
import {
  cancelOnDevicePackDownload,
  expandOnDeviceCancelIds,
  expandOnDeviceDownloadIds,
  isOnDeviceEngineInstalled,
  onDevicePackDependencies,
  resolveOnDevicePackKind,
  startOnDevicePackDownload,
} from './packDownload.ts'

export type SetupQueueKind = 'speech' | 'slm' | 'engine' | 'pack'

export type SetupQueueJob = {
  kind: SetupQueueKind
  id: string
}

export type SetupQueuePhase = 'queued' | 'downloading' | 'loading' | 'done' | 'error'

export type SetupQueueItem = SetupQueueJob & {
  phase: SetupQueuePhase
  received: number
  total: number
  error?: string
  failedAt?: 'download' | 'engine' | 'load'
}

export type SetupQueueSnapshot = {
  items: SetupQueueItem[]
  activeIndex: number
}

export type SetupQueueDeps = {
  startDownload: (id: string) => void
  cancelDownload: (id: string) => void
  loadSpeech: (id: string) => Promise<void>
  loadSlm: (id: string) => Promise<void>
  afterSpeechInstalled: (id: string) => void
  afterSlmInstalled: (id: string) => void
  isEngineInstalled?: (id: string) => boolean
}

type Listener = (snap: SetupQueueSnapshot) => void

export function setupQueueJobForPackId(packId: string): SetupQueueJob {
  const kind = resolveOnDevicePackKind(packId)
  if (kind === 'speech') return { kind: 'speech', id: packId }
  if (kind === 'llm') return { kind: 'slm', id: packId }
  if (
    kind === 'speech-engine' ||
    kind === 'emotion' ||
    kind === 'image-engine' ||
    kind === 'ocr-engine' ||
    kind === 'llm-engine'
  ) {
    return { kind: 'engine', id: packId }
  }
  return { kind: 'pack', id: packId }
}

export function createSetupQueue(deps: SetupQueueDeps) {
  const items: SetupQueueItem[] = []
  let activeIndex = -1
  let busy = false
  const listeners = new Set<Listener>()

  const snapshot = (): SetupQueueSnapshot => ({
    items: items.map((row) => ({ ...row })),
    activeIndex,
  })

  const emit = () => {
    const snap = snapshot()
    for (const fn of listeners) fn(snap)
  }

  const current = () => (activeIndex >= 0 ? items[activeIndex] : undefined)

  const startAt = (index: number) => {
    const job = items[index]
    if (!job || job.phase === 'done') {
      activeIndex = -1
      busy = false
      emit()
      return
    }
    activeIndex = index
    busy = true
    if (job.failedAt === 'load') {
      void loadJob(job, true)
      return
    }
    job.phase = 'downloading'
    job.received = 0
    job.total = 0
    emit()
    try {
      deps.startDownload(job.id)
    } catch (err) {
      notifyError(err instanceof Error ? err.message : String(err), job.id)
    }
  }

  const startNext = () => {
    const next = items.findIndex((row) => row.phase === 'queued')
    if (next < 0) {
      activeIndex = -1
      busy = false
      emit()
      return
    }
    startAt(next)
  }

  const enqueue = (jobs: SetupQueueJob[]) => {
    const installed = deps.isEngineInstalled || isOnDeviceEngineInstalled
    const expanded: SetupQueueJob[] = []
    for (const job of jobs) {
      for (const id of expandOnDeviceDownloadIds(job.id, installed)) {
        expanded.push(id === job.id ? job : setupQueueJobForPackId(id))
      }
    }
    for (const job of expanded) {
      const existing = items.find((row) => row.id === job.id)
      if (existing) {
        if (existing.phase === 'error') {
          existing.phase = 'queued'
          existing.error = undefined
          existing.failedAt = undefined
          existing.received = 0
          existing.total = 0
        }
        continue
      }
      items.push({
        kind: job.kind,
        id: job.id,
        phase: 'queued',
        received: 0,
        total: 0,
      })
    }
    emit()
    if (!busy) startNext()
  }

  const notifyProgress = (id: string, received: number, total: number) => {
    const job = current()
    if (!job || job.id !== id || job.phase !== 'downloading') return
    job.received = received
    job.total = total
    emit()
  }

  const notifyDone = async (id: string) => {
    const job = current()
    if (!job || job.id !== id || job.phase !== 'downloading') return
    if (job.kind === 'engine' || job.kind === 'pack') {
      job.phase = 'done'
      emit()
      startNext()
      return
    }
    await loadJob(job, false)
  }

  // Retrying a load reuses the installed file and the same serial queue.
  const loadJob = async (job: SetupQueueItem, alreadyInstalled: boolean) => {
    job.phase = 'loading'
    job.error = undefined
    job.failedAt = undefined
    emit()
    try {
      if (job.kind === 'speech') {
        if (!alreadyInstalled) deps.afterSpeechInstalled(job.id)
        await deps.loadSpeech(job.id)
      } else {
        if (!alreadyInstalled) deps.afterSlmInstalled(job.id)
        await deps.loadSlm(job.id)
      }
      job.phase = 'done'
    } catch (err) {
      job.phase = 'error'
      job.failedAt = 'load'
      job.error = err instanceof Error ? err.message : String(err ?? '')
    }
    emit()
    startNext()
  }

  const retryLoad = (id: string) => {
    const job = items.find((row) => row.id === id)
    if (!job || job.phase !== 'error' || job.failedAt !== 'load') return
    // Keep the original failure until the retry actually starts.
    job.phase = 'queued'
    emit()
    if (!busy) startNext()
  }

  const notifyError = (message: string, id: string) => {
    const job = current()
    if (!job || job.id !== id || job.phase !== 'downloading') return
    job.phase = 'error'
    job.failedAt = 'download'
    job.error = message
    if (job.kind === 'engine') {
      for (const row of items) {
        if (row.phase !== 'queued' || !onDevicePackDependencies(row.id).includes(id)) continue
        row.phase = 'error'
        row.failedAt = 'engine'
        row.error = message
      }
    }
    startNext()
  }

  const cancelQueued = (row: SetupQueueItem) => {
    row.phase = 'error'
    if (row.failedAt !== 'load') row.error = 'cancelled'
  }

  const cancelRemaining = () => {
    const job = current()
    if (job && job.phase === 'downloading') {
      job.phase = 'error'
      job.error = 'cancelled'
      try {
        deps.cancelDownload(job.id)
      } catch {
        /* leave */
      }
    }
    for (const row of items) {
      if (row.phase === 'queued') cancelQueued(row)
    }
    activeIndex = -1
    busy = false
    emit()
  }

  const cancelJobs = (ids: string[]) => {
    const idSet = new Set(expandOnDeviceCancelIds(ids, items))
    if (!idSet.size) return
    const job = current()
    const cancelingCurrent = Boolean(
      job && idSet.has(job.id) && job.phase === 'downloading',
    )
    if (cancelingCurrent && job) {
      job.phase = 'error'
      job.error = 'cancelled'
      try {
        deps.cancelDownload(job.id)
      } catch {
        /* leave */
      }
    }
    for (const row of items) {
      if (idSet.has(row.id) && row.phase === 'queued') cancelQueued(row)
    }
    if (cancelingCurrent) startNext()
    else emit()
  }

  return {
    enqueue,
    retryLoad,
    notifyProgress,
    notifyDone,
    notifyError,
    cancelRemaining,
    cancelJobs,
    snapshot,
    subscribe(fn: Listener) {
      listeners.add(fn)
      fn(snapshot())
      return () => {
        listeners.delete(fn)
      }
    },
  }
}

export type HostSetupQueue = ReturnType<typeof createSetupQueue>

let hostQueue: HostSetupQueue | null = null

function productionDeps(): SetupQueueDeps {
  return {
    startDownload: startOnDevicePackDownload,
    cancelDownload: cancelOnDevicePackDownload,
    loadSpeech: async (id) => {
      await loadOnDeviceSpeechPack(id)
    },
    loadSlm: async (id) => {
      await loadOnDeviceLlmModel(id)
    },
    afterSpeechInstalled: (id) => {
      markSpeechPackInstalled(id, { select: false })
      void syncHostSpeechToGatewayIfReady()
    },
    afterSlmInstalled: (id) => {
      markOnDeviceModelInstalled(id, { select: false })
      void syncHostLlmToGatewayIfReady()
    },
    isEngineInstalled: isOnDeviceEngineInstalled,
  }
}

export function getHostSetupQueue(): HostSetupQueue {
  if (!hostQueue) hostQueue = createSetupQueue(productionDeps())
  return hostQueue
}

/** One entry for settings / modules: queue the pack and any missing engine deps. */
export function queueOnDevicePackDownload(packId: string): void {
  getHostSetupQueue().enqueue([setupQueueJobForPackId(packId)])
}

export function resetHostSetupQueueForTests(): void {
  hostQueue = null
  nativeBinds = 0
  unbindNative = () => {}
}

let nativeBinds = 0
let unbindNative = () => {}

export function bindHostSetupQueueNative(): () => void {
  const q = getHostSetupQueue()
  if (nativeBinds === 0) {
    const onNative = (ev: {
      event?: string
      packId?: string
      modelId?: string
      received?: number
      total?: number
      error?: string
    }) => {
      const packId = ev.packId || ev.modelId || ''
      if (ev.event === 'progress' && packId) {
        q.notifyProgress(packId, ev.received || 0, ev.total || 0)
      }
      if (ev.event === 'done' && packId) {
        void q.notifyDone(packId)
      }
      if (ev.event === 'error') {
        q.notifyError(ev.error || 'failed', packId)
      }
    }
    const unsubSpeech = subscribeOnDeviceSpeechNative(onNative)
    const unsubLlm = subscribeOnDeviceLlmNative(onNative)
    const unsubImage = subscribeOnDeviceImageNative(onNative)
    const unsubOcr = subscribeOnDeviceOcrNative(onNative)
    unbindNative = () => {
      unsubSpeech()
      unsubLlm()
      unsubImage()
      unsubOcr()
    }
  }
  nativeBinds += 1
  return () => {
    nativeBinds = Math.max(0, nativeBinds - 1)
    if (nativeBinds === 0) {
      unbindNative()
      unbindNative = () => {}
    }
  }
}
