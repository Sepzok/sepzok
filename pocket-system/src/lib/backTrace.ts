/**
 * Snapshot of who can eat the next Android system back.
 * History API only exposes length + the current entry, not the full stack.
 */
import { overlayBackLabels } from './overlayBack.ts'
import { canHistoryPeel, readPocketHistoryState } from './navHistory.ts'

export type ZaogetBackWindow = Window & {
  __sepzokHandleBack?: () => boolean | 'home'
  __sepzokStudioBack?: () => boolean
  __sepzokStudioChatBack?: () => boolean
  __sepzokSettingsBack?: () => boolean
  __sepzokDiscoverBack?: () => boolean
  __sepzokHomeBack?: () => boolean
  __sepzokPlayBack?: () => boolean
  __sepzokVoxelBack?: () => boolean
  __sepzokStudioChatOpen?: boolean
  __sepzokLastBack?: Record<string, unknown>
  __sepzokLastBackVia?: string
  __sepzokBackDump?: () => BackTrace
  __sepzokBackWaitMs?: number
}

export type BackTrace = {
  seq: number
  hist: number
  histView: string | null
  overlay: number
  overlays: string[]
  canPeel: boolean
  handleBack: boolean
  studioBack: boolean
  studioChatBack: boolean
  settingsBack: boolean
  discoverBack: boolean
  homeBack: boolean
  playBack: boolean
  voxelBack: boolean
  chatOpen: boolean | null
}

let lastSeq = 0

export function nextBackSeq(): number {
  lastSeq += 1
  return lastSeq
}

export function currentBackSeq(): number {
  return lastSeq
}

/** Test hook. */
export function __resetBackTraceForTests(): void {
  lastSeq = 0
}

function pocketWindow(): ZaogetBackWindow | undefined {
  try {
    if (typeof window === 'undefined') return undefined
    return window as ZaogetBackWindow
  } catch {
    return undefined
  }
}

export function captureBackTrace(): BackTrace {
  const overlays = overlayBackLabels()
  let hist = 0
  let histView: string | null = null
  let canPeel = false
  try {
    hist = history.length
    histView = readPocketHistoryState()?.view ?? null
    canPeel = canHistoryPeel()
  } catch {
    /* node / missing History */
  }
  const w = pocketWindow()
  return {
    seq: lastSeq,
    hist,
    histView,
    overlay: overlays.length,
    overlays,
    canPeel,
    handleBack: typeof w?.__sepzokHandleBack === 'function',
    studioBack: typeof w?.__sepzokStudioBack === 'function',
    studioChatBack: typeof w?.__sepzokStudioChatBack === 'function',
    settingsBack: typeof w?.__sepzokSettingsBack === 'function',
    discoverBack: typeof w?.__sepzokDiscoverBack === 'function',
    homeBack: typeof w?.__sepzokHomeBack === 'function',
    playBack: typeof w?.__sepzokPlayBack === 'function',
    voxelBack: typeof w?.__sepzokVoxelBack === 'function',
    chatOpen:
      typeof w?.__sepzokStudioChatOpen === 'boolean'
        ? w.__sepzokStudioChatOpen
        : null,
  }
}

export function rememberLastBack(data: Record<string, unknown>): void {
  const w = pocketWindow()
  if (!w) return
  w.__sepzokLastBack = data
}

export function installBackDump(): () => void {
  const w = pocketWindow()
  if (!w) return () => {}
  w.__sepzokBackDump = () => captureBackTrace()
  return () => {
    delete w.__sepzokBackDump
  }
}
