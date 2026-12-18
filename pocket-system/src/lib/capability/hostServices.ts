/**
 * HostService layer — Cordis-style service ids over space stack.
 * Service id === space string for now; consumers use injectHostService().
 */
import {
  injectHostSpace,
  isHostSpaceActive,
} from './context.ts'
import {
  HOST_SERVICE_READY_EVENT,
  HOST_SERVICE_GONE_EVENT,
} from './hostServiceEvents.ts'
export {
  HOST_SERVICE_READY_EVENT,
  HOST_SERVICE_GONE_EVENT,
  emitHostServiceReady,
  emitHostServiceGone,
} from './hostServiceEvents.ts'

export function injectHostService<T = unknown>(serviceId: string): T | undefined {
  return injectHostSpace<T>(serviceId)
}

export function isHostServiceActive(serviceId: string): boolean {
  return isHostSpaceActive(serviceId)
}

export function subscribeHostServices(
  listener: (event: { type: 'ready' | 'gone'; serviceId: string }) => void,
): () => void {
  if (typeof window === 'undefined') return () => {}
  const onReady = (e: Event) => {
    const serviceId = (e as CustomEvent<{ serviceId: string }>).detail?.serviceId
    if (serviceId) listener({ type: 'ready', serviceId })
  }
  const onGone = (e: Event) => {
    const serviceId = (e as CustomEvent<{ serviceId: string }>).detail?.serviceId
    if (serviceId) listener({ type: 'gone', serviceId })
  }
  window.addEventListener(HOST_SERVICE_READY_EVENT, onReady)
  window.addEventListener(HOST_SERVICE_GONE_EVENT, onGone)
  return () => {
    window.removeEventListener(HOST_SERVICE_READY_EVENT, onReady)
    window.removeEventListener(HOST_SERVICE_GONE_EVENT, onGone)
  }
}
