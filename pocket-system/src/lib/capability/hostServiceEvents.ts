/** Host service ready/gone events. Leaf module so context and services do not import each other. */

export const HOST_SERVICE_READY_EVENT = 'host/service-ready'
export const HOST_SERVICE_GONE_EVENT = 'host/service-gone'

export function emitHostServiceReady(serviceId: string): void {
  if (typeof window === 'undefined') return
  window.dispatchEvent(
    new CustomEvent(HOST_SERVICE_READY_EVENT, { detail: { serviceId } }),
  )
}

export function emitHostServiceGone(serviceId: string): void {
  if (typeof window === 'undefined') return
  window.dispatchEvent(
    new CustomEvent(HOST_SERVICE_GONE_EVENT, { detail: { serviceId } }),
  )
}
