export type CreatePreviewMode = 'off' | 'im' | 'framed' | 'fullscreen'

let mode: CreatePreviewMode = 'off'
const listeners = new Set<() => void>()

function notify(): void {
  for (const fn of listeners) fn()
}

export function createPreviewMode(): CreatePreviewMode {
  return mode
}

export function setCreatePreviewMode(next: CreatePreviewMode): void {
  if (mode === next) return
  mode = next
  notify()
}

export function subscribeCreatePreviewMode(fn: () => void): () => void {
  listeners.add(fn)
  return () => {
    listeners.delete(fn)
  }
}

export function resetCreatePreviewModeForTests(): void {
  mode = 'off'
  listeners.clear()
}

/** Switch apps. Call without notify during render; flush listeners after layout. */
export function resetCreatePreviewModeOnAppChange(opts?: { notify?: boolean }): void {
  mode = 'off'
  if (opts?.notify) notify()
}
