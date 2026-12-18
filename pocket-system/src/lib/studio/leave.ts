import type { PocketApp } from '../../types'
import { captureBackTrace, rememberLastBack } from '../backTrace.ts'
import { reportShellDebug } from '../diagnostics/shellDebug.ts'
import { isHomeApp } from '../homes'
import {
  planPendingCreateLeave,
  resolveStudioBackTarget,
  shouldKeepCreateDiscussion,
  type StudioBackTarget,
} from '../lazyCreate.ts'
import {
  isStudioSessionLive,
  readStudioSession,
  resolveStudioLeavePlan,
} from './session.ts'
import { setCreatePreviewMode } from './createPreviewStack.ts'
import { destroyPreviewStorage } from './previewStorage.ts'

export type StudioLeaveResult = 'left' | 'cancelled'

/**
 * How the user left Studio. Create-conversation back (button and system
 * back) share one leave pipeline and follow History.
 */
export type StudioLeaveVia = 'button' | 'system-back'

function reportLeave(appId: string, data: Record<string, unknown>): void {
  reportShellDebug({
    phase: 'studio_leave',
    persist: false,
    appId,
    data,
  })
  rememberLastBack({ via: 'studioLeave', ...data })
}

function navigateLeaveDest(
  dest: StudioBackTarget,
  opts: {
    appId: string
    openedFromRun: boolean
    keepPreview?: boolean
    goHome: () => void
    leaveStudioToBack: () => void
    leaveStudioToRun: (id: string, openedFromRun: boolean) => void
  },
): StudioBackTarget {
  if (!opts.keepPreview) {
    setCreatePreviewMode('off')
    void destroyPreviewStorage(opts.appId)
  }
  if (dest === 'back') opts.leaveStudioToBack()
  else if (dest === 'home') opts.goHome()
  else opts.leaveStudioToRun(opts.appId, opts.openedFromRun)
  return dest
}

export async function leaveStudioForeground(opts: {
  app: PocketApp
  pendingCreateId: string | null
  committingCreateId: string | null
  openedFromRun: boolean
  /** True when this session was created in this run (intent === 'new'). */
  isNewlyCreated?: boolean
  /** How the leave was triggered. Defaults to 'button' (back-compat). */
  via?: StudioLeaveVia
  /**
   * Live-limit confirm only. Must not set `parked` — marking parked while
   * History still points at studio hid create chrome before the list could
   * unhide (studio→chats blank gap at catalog scale).
   */
  /** Sync `true`/`false` when no dialog; Promise only when the user must confirm. */
  confirmParkIfNeeded: (appId: string) => boolean | Promise<boolean>
  /** Mark parked after navigate is scheduled so chats can paint first. */
  applyPark: (appId: string) => void
  dropSession: (appId: string) => void
  onDiscardPendingCreate?: () => void
  goHome: () => void
  leaveStudioToBack: () => void
  leaveStudioToRun: (id: string, openedFromRun: boolean) => void
}): Promise<StudioLeaveResult> {
  const pending = opts.pendingCreateId === opts.app.id
  const via = opts.via ?? 'button'
  const keepCreate = shouldKeepCreateDiscussion(opts.app)
  const leave = resolveStudioLeavePlan({
    live: isStudioSessionLive(readStudioSession(opts.app.id)),
    isPendingCreate: pending,
    isHomeApp: isHomeApp(opts.app),
    keepCreate,
  })
  reportLeave(opts.app.id, {
    step: 'plan',
    via,
    park: leave.park,
    target: leave.target,
    pending,
    newly: opts.isNewlyCreated === true,
    fromRun: opts.openedFromRun,
    ...captureBackTrace(),
  })
  if (leave.park) {
    // Sync `true` must not go through `await` — that yields a microtask and
    // delays chats paint by a frame (catalog-scale studio→chats).
    const confirmed = opts.confirmParkIfNeeded(opts.app.id)
    const ok =
      typeof confirmed === 'object' &&
      confirmed !== null &&
      typeof (confirmed as Promise<boolean>).then === 'function'
        ? await confirmed
        : Boolean(confirmed)
    if (!ok) {
      reportLeave(opts.app.id, {
        step: 'done',
        result: 'cancelled',
        via,
        ...captureBackTrace(),
      })
      return 'cancelled'
    }
    // Navigate before applyPark — list unhide must not wait on parked setState
    // (catalog-scale studio→chats).
    const dest = navigateLeaveDest(leave.target, {
      appId: opts.app.id,
      openedFromRun: opts.openedFromRun,
      // Keep live agent preview; idle park still clears fullscreen chrome.
      keepPreview: isStudioSessionLive(readStudioSession(opts.app.id)),
      goHome: opts.goHome,
      leaveStudioToBack: opts.leaveStudioToBack,
      leaveStudioToRun: opts.leaveStudioToRun,
    })
    // Park on the next frame so chats first paint is not contended by
    // studioSessions setState (catalog-scale studio→chats).
    const parkId = opts.app.id
    const applyPark = opts.applyPark
    if (typeof requestAnimationFrame === 'function') {
      requestAnimationFrame(() => applyPark(parkId))
    } else {
      applyPark(parkId)
    }
    reportLeave(opts.app.id, {
      step: 'navigated',
      result: 'left',
      dest,
      via,
      ...captureBackTrace(),
    })
    return 'left'
  }
  const leaveCreate = planPendingCreateLeave({
    pending,
    app: opts.app,
    committingId: opts.committingCreateId,
  })
  const target = resolveStudioBackTarget({
    isPendingCreate: leaveCreate.isPendingCreate,
    isHomeApp: isHomeApp(opts.app),
  })
  // Navigate before tear-down so library/home can paint first. Dropping the
  // session unmounts AppStudioView (large tree) and was blocking studio→chats
  // at catalog scale when done in the same turn as leave.
  const dest = navigateLeaveDest(target, {
    appId: opts.app.id,
    openedFromRun: opts.openedFromRun,
    goHome: opts.goHome,
    leaveStudioToBack: opts.leaveStudioToBack,
    leaveStudioToRun: opts.leaveStudioToRun,
  })
  reportLeave(opts.app.id, {
    step: 'navigated',
    result: 'left',
    dest,
    via,
    ...captureBackTrace(),
  })
  const tearDown = () => {
    opts.dropSession(opts.app.id)
    if (leaveCreate.discard) {
      opts.onDiscardPendingCreate?.()
    }
  }
  if (typeof requestAnimationFrame === 'function') {
    requestAnimationFrame(() => {
      requestAnimationFrame(tearDown)
    })
  } else {
    tearDown()
  }
  return 'left'
}
