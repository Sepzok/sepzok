/**
 * Coalesce Studio preview remounts while the agent streams file writes.
 * One trailing reload per quiet window; flush at run end / manual refresh.
 */

export const STUDIO_PREVIEW_RELOAD_DEBOUNCE_MS = 400

export type StudioPreviewNativeReload = {
  appId: string
  entry: string
}

export type StudioPreviewReloadScheduler = {
  /** Queue a remount after the debounce quiet window. */
  schedule: (native?: StudioPreviewNativeReload) => void
  /** Cancel the timer and remount once now (optional native target). */
  flush: (native?: StudioPreviewNativeReload) => void
  cancel: () => void
}

export function createStudioPreviewReloadScheduler(opts: {
  bumpReloadToken: () => void
  reloadNative?: (appId: string, entry: string) => void
  /** Fired with every remount (debounced write or flush) — e.g. preview scan wipe. */
  onReload?: () => void
  debounceMs?: number
  /** Test seam — defaults to window timers. */
  setTimeoutFn?: (fn: () => void, ms: number) => number
  clearTimeoutFn?: (id: number) => void
}): StudioPreviewReloadScheduler {
  const debounceMs = opts.debounceMs ?? STUDIO_PREVIEW_RELOAD_DEBOUNCE_MS
  const setTimeoutFn =
    opts.setTimeoutFn ??
    ((fn, ms) => window.setTimeout(fn, ms) as unknown as number)
  const clearTimeoutFn =
    opts.clearTimeoutFn ?? ((id) => window.clearTimeout(id))

  let timer: number | null = null
  let pendingNative: StudioPreviewNativeReload | null = null

  const fire = (native: StudioPreviewNativeReload | null) => {
    if (native && opts.reloadNative) {
      opts.reloadNative(native.appId, native.entry)
    }
    opts.onReload?.()
    opts.bumpReloadToken()
  }

  const cancelTimer = () => {
    if (timer == null) return
    clearTimeoutFn(timer)
    timer = null
  }

  return {
    schedule(native) {
      if (native) pendingNative = native
      cancelTimer()
      timer = setTimeoutFn(() => {
        timer = null
        const next = pendingNative
        pendingNative = null
        fire(next)
      }, debounceMs)
    },
    flush(native) {
      cancelTimer()
      if (native) pendingNative = native
      const next = pendingNative
      pendingNative = null
      fire(next)
    },
    cancel() {
      cancelTimer()
      pendingNative = null
    },
  }
}
