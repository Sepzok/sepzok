/** In-place home “管理应用” — not the library page. */

let homeManage = false
/** App menu to open once manage mode is on. Cleared when the session takes it. */
let pendingSheetAppId: string | null = null
const listeners = new Set<() => void>()

function notify() {
  for (const fn of listeners) {
    try {
      fn()
    } catch {
      /* ignore */
    }
  }
}

export function readHomeManage(): boolean {
  return homeManage
}

export function setHomeManage(next: boolean): void {
  const value = Boolean(next)
  if (homeManage === value) return
  homeManage = value
  notify()
}

export function subscribeHomeManage(fn: () => void): () => void {
  listeners.add(fn)
  return () => {
    listeners.delete(fn)
  }
}

export function readPendingHomeManageSheetAppId(): string | null {
  return pendingSheetAppId
}

export function clearPendingHomeManageSheetAppId(): void {
  pendingSheetAppId = null
}

/**
 * Enter home manage: return to home first, then raise the flag.
 * Pass an app id to open that icon's menu in the same turn.
 */
export function enterHomeManage(sheetAppId?: string): void {
  const id = sheetAppId?.trim() ?? ''
  pendingSheetAppId = id || null
  if (typeof window !== 'undefined') {
    const w = window as Window & { __sepzokGoHome?: () => void }
    w.__sepzokGoHome?.()
  }
  if (homeManage) {
    notify()
    return
  }
  setHomeManage(true)
}

export function exitHomeManage(): void {
  pendingSheetAppId = null
  setHomeManage(false)
}
