/**
 * Host boot contract — three levels that protect start-up performance
 * (see pocket-host-boot-levels). Performance updates may reshape tasks;
 * feature work must not block dock / lists_ready.
 *
 * 1. dock: chrome → launcher home grid + dock interactive.
 *    Library / discover / settings overlays are not mounted at this level.
 * 2. lists: snapshot unlock or list_apps → setApps → finishHostListsSecond.
 *    Must not wait on icon PNG / IDB. Highest job: home swipeable + chats openable.
 * 3. boot idle: remaining launch work after lists_ready (no full-catalog icon bake).
 */

import { noteHostLoad } from './diagnostics/hostLoadTrace.ts'
import { notifyNativeHostFirstPaint } from './hostColdStart.ts'
import {
  afterHostPaint,
  releaseHostFirstPaintHold,
  runWhenHostIdle,
} from './hostUiLane.ts'
import { DOCK_HOST_PAGER_KEYS } from './shellPager/shellPager.ts'

export type HostDockPhase =
  | 'boot'
  | 'chrome_ready'
  | 'dock_mounted'
  | 'dock_interactive'
  | 'lists_ready'

type DockIdleWaiter = { fn: () => void; name: string }

let chromeReady = false
let mounted = false
let interactive = false
let wantInteractive = false
let listsReady = false
const waiters: DockIdleWaiter[] = []
const listWaiters: DockIdleWaiter[] = []
const listeners = new Set<() => void>()

function notifyDock(): void {
  for (const fn of listeners) fn()
}

export function subscribeHostDockFirst(fn: () => void): () => void {
  listeners.add(fn)
  return () => {
    listeners.delete(fn)
  }
}

export function isHostDockInteractive(): boolean {
  return interactive
}

export function isHostListsReady(): boolean {
  return listsReady
}

export function hostDockPhase(): HostDockPhase {
  if (listsReady) return 'lists_ready'
  if (interactive) return 'dock_interactive'
  if (mounted && chromeReady) return 'dock_mounted'
  if (chromeReady) return 'chrome_ready'
  return 'boot'
}

export function hostDockPagesComplete(keys: readonly string[]): boolean {
  return DOCK_HOST_PAGER_KEYS.every((key) => keys.includes(key))
}

/**
 * Idle task names that may start only after lists_ready (level 3).
 * First-use work (plugin_fetch, speech_host, app_update,
 * peel/crash/sweep, capability_probe boot) is not listed — ensure* on demand.
 */
export const HOST_BOOT_LEVEL3_TASKS = [
  'plugin_runtime',
  'hydrate_skins',
  'lists_reconcile',
  'retire_legacy',
  'activate_skin',
  'host_data_upgrades',
  'chat_segment_migrate',
  'restore_reminders',
  'restore_alerts',
  'invite_lane',
  'experience_packs',
  'backdrop_paint',
] as const

function noteMountedIfReady(): void {
  if (!chromeReady || !mounted) return
  noteHostLoad('dock_mounted')
}

export function markHostDockChromeReady(): void {
  if (chromeReady) return
  chromeReady = true
  noteMountedIfReady()
  if (wantInteractive) markHostDockInteractive()
}

export function markHostDockMounted(): void {
  if (mounted) return
  mounted = true
  noteMountedIfReady()
  if (wantInteractive) markHostDockInteractive()
}

export function markHostDockInteractive(): void {
  if (interactive) return
  wantInteractive = true
  if (!chromeReady || !mounted) return
  interactive = true
  noteHostLoad('dock_interactive')
  notifyNativeHostFirstPaint()
  notifyDock()
  releaseHostFirstPaintHold()
  const queued = waiters.splice(0)
  // Level-2 list work must not sit behind requestIdleCallback (can be seconds
  // under a busy catalog). Next paint is enough to keep the dock frame clean.
  for (const { fn, name } of queued) {
    afterHostPaint(fn, name)
  }
}

/** Player / no-pager surfaces: chrome ready is enough to unlock idle work. */
export function markHostDockInteractiveFromChrome(): void {
  markHostDockChromeReady()
  markHostDockMounted()
  afterHostPaint(() => {
    markHostDockInteractive()
  }, 'dock_interactive')
}

/** Queue until dock_interactive, then run on the next paint (not idle). */
export function whenDockInteractive(fn: () => void, name = 'dock_idle'): void {
  if (interactive) {
    afterHostPaint(fn, name)
    return
  }
  waiters.push({ fn, name })
}

export function markHostListsReady(): void {
  if (listsReady) return
  if (!interactive) return
  listsReady = true
  noteHostLoad('lists_ready')
  notifyDock()
  const queued = listWaiters.splice(0)
  for (const { fn, name } of queued) {
    runWhenHostIdle(fn, name)
  }
}

/**
 * After listApps has set state: two paints so shelf/badge can bind, then lists_ready.
 */
export function finishHostListsSecond(): void {
  afterHostPaint(() => {
    afterHostPaint(() => {
      setTimeout(() => {
        markHostListsReady()
      }, 0)
    }, 'lists_second_r2')
  }, 'lists_second_r1')
}

/** Queue until home grid icons + manage list summaries have had their boot pass. */
export function whenListsReady(fn: () => void, name = 'lists_idle'): void {
  if (listsReady) {
    runWhenHostIdle(fn, name)
    return
  }
  listWaiters.push({ fn, name })
}

/** Level 3: remaining launch work. Same gate as lists_ready. */
export function whenBootIdle(fn: () => void, name = 'boot_idle'): void {
  whenListsReady(fn, name)
}

export function whenBootIdleReady(name = 'boot_idle_wait'): Promise<void> {
  return new Promise((resolve) => {
    whenBootIdle(resolve, name)
  })
}

/**
 * Events that share a level-3 name: wait for lists_ready on cold start,
 * then the same idle lane as whenBootIdle (not a synchronous fn()).
 */
export function runOrWaitBootIdle(fn: () => void, name: string): void {
  if (listsReady) {
    runWhenHostIdle(fn, name)
    return
  }
  whenBootIdle(fn, name)
}

export function resetHostDockFirstForTests(): void {
  chromeReady = false
  mounted = false
  interactive = false
  wantInteractive = false
  listsReady = false
  waiters.length = 0
  listWaiters.length = 0
  listeners.clear()
}
