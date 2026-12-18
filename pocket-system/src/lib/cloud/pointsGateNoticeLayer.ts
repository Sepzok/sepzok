/** Fixed points-quota notice layer: one visible card; last mounted registration wins. */

type LayerEntry = {
  mountOrder: number
  dedupeKey: string
}

let mountCounter = 0
let activeLayerId: number | null = null
const entries = new Map<number, LayerEntry>()
const listeners = new Set<() => void>()

function recomputeActive(): void {
  let next: number | null = null
  let bestOrder = -1
  for (const [id, entry] of entries) {
    if (entry.mountOrder > bestOrder) {
      bestOrder = entry.mountOrder
      next = id
    }
  }
  activeLayerId = next
}

function emit(): void {
  for (const fn of listeners) fn()
}

export function subscribePointsGateNoticeLayer(fn: () => void): () => void {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

export function readPointsGateNoticeLayerSnapshot(): number | null {
  return activeLayerId
}

export function isPointsGateNoticeLayerActive(layerId: number): boolean {
  return activeLayerId === layerId
}

let nextLayerId = 0

export function allocPointsGateNoticeLayerId(): number {
  nextLayerId += 1
  return nextLayerId
}

export function setPointsGateNoticeLayerVisible(
  layerId: number,
  dedupeKey: string,
  visible: boolean,
): void {
  if (visible) {
    entries.set(layerId, { mountOrder: ++mountCounter, dedupeKey })
  } else {
    entries.delete(layerId)
  }
  recomputeActive()
  emit()
}

export function clearPointsGateNoticeLayer(layerId: number): void {
  if (!entries.has(layerId)) return
  entries.delete(layerId)
  recomputeActive()
  emit()
}

const PORTAL_HOST_ID = 'points-gate-notice-host'

export function getPointsGateNoticePortalRoot(): HTMLElement | null {
  if (typeof document === 'undefined') return null
  let host = document.getElementById(PORTAL_HOST_ID)
  if (!host) {
    host = document.createElement('div')
    host.id = PORTAL_HOST_ID
    host.className = 'points-gate-notice-host'
    host.setAttribute('data-testid', 'points-gate-notice-host')
    document.body.appendChild(host)
  }
  return host
}

/** Test-only reset. */
export function resetPointsGateNoticeLayerForTest(): void {
  entries.clear()
  activeLayerId = null
  mountCounter = 0
}