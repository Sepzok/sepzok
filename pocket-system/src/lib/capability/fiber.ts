import { GATEWAY_FIBER_ID, type ConnectionFiber, type FiberState } from './types.ts'

export const CAPABILITY_FIBER_EVENT = 'pocket-capability-fiber-changed'

const fibers = new Map<string, ConnectionFiber>()

function emit(): void {
  if (typeof window === 'undefined') return
  window.dispatchEvent(new Event(CAPABILITY_FIBER_EVENT))
}

export function listFibers(): ConnectionFiber[] {
  return [...fibers.values()].sort((a, b) => a.id.localeCompare(b.id))
}

export function getFiber(id: string): ConnectionFiber | undefined {
  return fibers.get(id)
}

export function getGatewayFiber(): ConnectionFiber | undefined {
  return fibers.get(GATEWAY_FIBER_ID)
}

export function setFiber(
  id: string,
  patch: {
    state: FiberState
    code?: string
    reason?: string
    retryable?: boolean
  },
): ConnectionFiber {
  const prev = fibers.get(id)
  const next: ConnectionFiber = {
    id,
    state: patch.state,
    code: patch.code,
    reason: patch.reason,
    retryable: patch.retryable,
    updatedAt: Date.now(),
  }
  const unchanged =
    prev &&
    prev.state === next.state &&
    prev.code === next.code &&
    prev.reason === next.reason
  fibers.set(id, next)
  if (!unchanged) emit()
  return next
}

export function disposeFiber(id: string, reason?: string): void {
  const prev = fibers.get(id)
  if (prev?.state === 'disposed' && prev.reason === reason) return
  setFiber(id, { state: 'disposed', code: 'disposed', reason })
}

export function resetFibersForTests(): void {
  fibers.clear()
}

export function subscribeFibers(listener: () => void): () => void {
  if (typeof window === 'undefined') return () => {}
  window.addEventListener(CAPABILITY_FIBER_EVENT, listener)
  return () => window.removeEventListener(CAPABILITY_FIBER_EVENT, listener)
}

export function disposeConnectionFiber(connectionId: string): void {
  disposeFiber(connectionId, 'deleted')
}
