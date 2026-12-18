/** Open a sidebarRight tab without throwing into Session Views slots. */

export type OpenRightTabResult =
  | { ok: true }
  | { ok: false; error: string }

export type SafeOpenRightTabDeps = {
  openTab: (kind: string, options?: { params?: Record<string, string> }) => void
  /** Schedule a retry after delayMs. Default: setTimeout. */
  schedule?: (fn: () => void, delayMs: number) => void
  /** Clock for the retry window. Default Date.now. */
  now?: () => number
  /** Keep retrying "no session surface" until this many ms have passed. */
  windowMs?: number
}

const DEFAULT_WINDOW_MS = 1000

export function isNoSessionSurfaceError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err ?? '')
  return /no session surface is mounted/i.test(msg)
}

export function formatOpenRightTabError(err: unknown): string {
  if (err instanceof Error && err.message.trim()) return err.message.trim()
  const raw = String(err ?? '').trim()
  return raw || 'openTab failed'
}

function defaultSchedule(fn: () => void, delayMs: number): void {
  setTimeout(fn, delayMs)
}

/**
 * Call host openTab; never throw. On "no session surface" retry until the
 * time window elapses. Other errors fail immediately.
 */
export function safeOpenRightTab(
  deps: SafeOpenRightTabDeps,
  kind: string,
  options?: { params?: Record<string, string> },
): Promise<OpenRightTabResult> {
  const windowMs =
    typeof deps.windowMs === 'number' && deps.windowMs > 0
      ? deps.windowMs
      : DEFAULT_WINDOW_MS
  const now = deps.now || (() => Date.now())
  const schedule = deps.schedule || defaultSchedule
  const started = now()

  return new Promise((resolve) => {
    const run = () => {
      try {
        deps.openTab(kind, options)
        resolve({ ok: true })
        return
      } catch (err) {
        const retryable = isNoSessionSurfaceError(err)
        if (retryable && now() - started < windowMs) {
          schedule(run, 50)
          return
        }
        const error = formatOpenRightTabError(err)
        console.warn('[sepzok-dsh-desktop] openTab failed', kind, error)
        resolve({ ok: false, error })
      }
    }

    run()
  })
}

/**
 * Ensure bind finishes before opening a right tab (Scope 我的/互联).
 * Used so tests can lock order without scanning source.
 */
export async function openRightTabAfterBind(
  bind: () => Promise<unknown>,
  open: () => Promise<OpenRightTabResult>,
): Promise<OpenRightTabResult> {
  await bind()
  return open()
}
