export const CREATE_IDEA_HOLD_QUERY = 'pocket-create-idea-hold'
export const CREATE_IDEA_DEBUG_QUERY = 'pocket-debug-idea'

type IdeaFreezeWindow = Window & {
  __ideaFreezeApply?: number
  __ideaFreezeOverflowFlips?: number
  __ideaFreezeLog?: Array<Record<string, unknown>>
}

function searchParams(search?: string): URLSearchParams {
  const raw =
    search ??
    (typeof location !== 'undefined' ? location.search : '')
  return new URLSearchParams(raw)
}

export function createIdeaHoldMs(search?: string): number {
  const n = Number.parseInt(
    searchParams(search).get(CREATE_IDEA_HOLD_QUERY) || '',
    10,
  )
  if (!Number.isFinite(n) || n <= 0) return 0
  return Math.min(n, 30_000)
}

export function isIdeaFreezeDebug(search?: string): boolean {
  return searchParams(search).has(CREATE_IDEA_DEBUG_QUERY)
}

/** One rAF runs before paint; the timeout runs after the frame is on screen. */
export function waitAfterPaint(): Promise<void> {
  return new Promise((resolve) => {
    // A hidden WebView can stop delivering animation frames between tap and paint.
    if (typeof requestAnimationFrame !== 'function' || globalThis.document?.hidden) {
      setTimeout(resolve, 0)
      return
    }
    const deadline = setTimeout(() => {
      cancelAnimationFrame(frame)
      resolve()
    }, 100)
    const frame = requestAnimationFrame(() => {
      clearTimeout(deadline)
      setTimeout(resolve, 0)
    })
  })
}

export function ideaFreezeLog(
  event: string,
  data?: Record<string, unknown>,
): void {
  if (!isIdeaFreezeDebug()) return
  const row = {
    t: typeof performance !== 'undefined' ? performance.now() : Date.now(),
    event,
    ...(data || {}),
  }
  console.info('[idea-freeze]', event, data ?? '')
  if (typeof window === 'undefined') return
  try {
    const w = window as IdeaFreezeWindow
    const log = w.__ideaFreezeLog ?? []
    log.push(row)
    w.__ideaFreezeLog = log.slice(-80)
  } catch {
    /* ignore */
  }
}

export function ideaFreezeNoteApply(data: {
  width: number
  available: number
  overflow: boolean
  nextOverflow: boolean
}): void {
  if (!isIdeaFreezeDebug()) return
  if (typeof window === 'undefined') return
  try {
    const w = window as IdeaFreezeWindow
    w.__ideaFreezeApply = (w.__ideaFreezeApply ?? 0) + 1
    if (data.overflow !== data.nextOverflow) {
      w.__ideaFreezeOverflowFlips = (w.__ideaFreezeOverflowFlips ?? 0) + 1
      ideaFreezeLog('live-overflow', {
        apply: w.__ideaFreezeApply,
        flips: w.__ideaFreezeOverflowFlips,
        ...data,
      })
    }
  } catch {
    /* ignore */
  }
}
