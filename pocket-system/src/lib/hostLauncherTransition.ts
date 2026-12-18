/**
 * Host launcher overlay (library / discover / settings) enter/exit motion.
 * Finger-follow ShellPager uses --shell-pager-drag; this path stays separate.
 */

import type { AppView } from '../types.ts'
import {
  loadHostUiMotion,
  resolveHostLauncherTransitionMs,
  type HostUiMotionSpeed,
} from './hostUiMotion.ts'

export type HostLauncherKind = 'library' | 'chat' | 'discover' | 'settings'

export type HostLauncherPhase = 'idle' | 'entering' | 'entered' | 'exiting'

/** Nominal standard duration; live CSS/JS use hostUiMotionDurationMs(). */
export const HOST_LAUNCHER_TRANSITION_MS = 320

export function asHostLauncherKind(view: string): HostLauncherKind | null {
  if (
    view === 'library' ||
    view === 'chat' ||
    view === 'discover' ||
    view === 'settings'
  ) {
    return view
  }
  return null
}

export type HostLauncherTransitionIntent =
  | { type: 'none' }
  | { type: 'enter'; kind: HostLauncherKind }
  | { type: 'exit'; kind: HostLauncherKind }
  | { type: 'swap'; from: HostLauncherKind; to: HostLauncherKind }

/** Pure next intent when AppView changes (tab tap / history). */
export function hostLauncherTransitionIntent(
  prev: AppView | string,
  next: AppView | string,
): HostLauncherTransitionIntent {
  const from = asHostLauncherKind(prev)
  const to = asHostLauncherKind(next)
  if (!from && to) return { type: 'enter', kind: to }
  if (from && !to) return { type: 'exit', kind: from }
  if (from && to && from !== to) return { type: 'swap', from, to }
  return { type: 'none' }
}

/** Leaving overlay stays painted during swap enter (exitKind + entering). */
export function hostLauncherIsLeavingOverlay(input: {
  phase: HostLauncherPhase
  kind: HostLauncherKind
  exitKind: HostLauncherKind | null
}): boolean {
  if (input.exitKind !== input.kind) return false
  return input.phase === 'exiting' || input.phase === 'entering'
}

/** Modifier classes only; base `host-launcher-app` stays in JSX for source guards. */
export function hostLauncherOverlayModifiers(input: {
  phase: HostLauncherPhase
  kind: HostLauncherKind
  activeKind: HostLauncherKind | null
  exitKind: HostLauncherKind | null
  /** When false, park without display:none so enter motion is not blocked by reflow. */
  show?: boolean
}): string {
  const parts: string[] = []
  if (input.show === false) {
    parts.push('is-parked')
  }
  if (input.phase === 'entering' && input.activeKind === input.kind) {
    parts.push('is-entering')
  }
  if (hostLauncherIsLeavingOverlay(input)) {
    parts.push('is-exiting')
  }
  return parts.join(' ')
}

export function hostLauncherOverlayClassName(input: {
  phase: HostLauncherPhase
  kind: HostLauncherKind
  activeKind: HostLauncherKind | null
  exitKind: HostLauncherKind | null
}): string {
  const mods = hostLauncherOverlayModifiers(input)
  return mods ? `host-launcher-app ${mods}` : 'host-launcher-app'
}

/** Keep overlay painted while exiting / swap-leaving even though view already left. */
export function hostLauncherShouldShow(input: {
  kind: HostLauncherKind
  view: AppView | string
  phase: HostLauncherPhase
  exitKind: HostLauncherKind | null
}): boolean {
  if (input.view === input.kind) return true
  return hostLauncherIsLeavingOverlay({
    phase: input.phase,
    kind: input.kind,
    exitKind: input.exitKind,
  })
}

export function hostLauncherShouldMount(input: {
  kind: HostLauncherKind
  view: AppView | string
  visited: boolean
  phase: HostLauncherPhase
  exitKind: HostLauncherKind | null
}): boolean {
  if (input.visited) return true
  if (input.view === input.kind) return true
  return hostLauncherIsLeavingOverlay({
    phase: input.phase,
    kind: input.kind,
    exitKind: input.exitKind,
  })
}

export function hostLauncherPaneActive(input: {
  kind: HostLauncherKind
  view: AppView | string
  phase: HostLauncherPhase
  exitKind?: HostLauncherKind | null
}): boolean {
  // Chat must paint the conversation on the first enter frame.
  if (input.phase === 'entering' && input.kind === 'chat') return true
  // Entering target: defer body work until motion finishes.
  if (input.phase === 'entering' && input.exitKind !== input.kind) return false
  // Leaving page (exit or swap): keep pane active so goHome does not run
  // Discover/Settings teardown on the same frame as is-exiting.
  if (
    hostLauncherIsLeavingOverlay({
      phase: input.phase,
      kind: input.kind,
      exitKind: input.exitKind ?? null,
    })
  ) {
    return true
  }
  if (input.phase === 'exiting' || input.phase === 'entering') return false
  return input.view === input.kind
}

/**
 * Page body while a launcher overlay moves. Discover/settings drop the body
 * when parked (empty keep-alive shell) so re-enter does not reconcile a full
 * page on the *first* enter frame. After `enterSheetPainted` (double rAF past
 * `is-entering`), mount the body under the sheet with `paneActive` still
 * false — layout happens during the slide; heavy effects wait for `entered`.
 * Library keep-alive still keeps chats mounted when parked — remounting
 * n≈300 on studio round-trips was the original jank. Exit keeps the body so
 * the leave motion still has something to slide away. `visited` must only
 * flip after entered so the first enter does not look like keep-alive.
 */
export function hostLauncherShouldRenderPage(input: {
  kind: HostLauncherKind
  visited: boolean
  phase: HostLauncherPhase
  exitKind: HostLauncherKind | null
  /** When false (parked), discover/settings drop the body; shell stays mounted. */
  show: boolean
  /**
   * Set only from the inner animation frame after `is-entering` paints.
   * Same-frame mount with enter delayed the slide then snapped.
   */
  enterSheetPainted?: boolean
}): boolean {
  if (input.phase === 'entering') {
    // Voice chat: never defer body to a later frame (no chats list flash).
    if (input.kind === 'chat') return true
    // Library keep-alive must not unmount chats for the enter motion.
    if (input.kind === 'library' && input.visited) return true
    // Swap: keep the leaving page body mounted under the new enter shell —
    // unmounting Discover cards mid-slide freezes the animation then snaps.
    if (
      hostLauncherIsLeavingOverlay({
        phase: input.phase,
        kind: input.kind,
        exitKind: input.exitKind,
      })
    ) {
      return true
    }
    // Discover/settings already visited: keep body (parked sibling or re-enter).
    // Tearing down for enterSheetPainted remounts mid-slide and thrash-mounts
    // siblings when the shared painted flag flips.
    if (
      (input.kind === 'discover' || input.kind === 'settings') &&
      input.visited
    ) {
      return true
    }
    // First enter of discover/settings only: empty until enter sheet painted,
    // then prepare under the slide (paneActive stays false until entered).
    // Library first enter stays empty for the whole enter (n≈300 list).
    if (input.kind === 'discover' || input.kind === 'settings') {
      return input.show === true && input.enterSheetPainted === true
    }
    return false
  }
  if (
    hostLauncherIsLeavingOverlay({
      phase: input.phase,
      kind: input.kind,
      exitKind: input.exitKind,
    })
  ) {
    return true
  }
  if (input.kind === 'library' && input.visited) return true
  if (input.kind === 'chat' && input.visited) return true
  // Discover/settings: keep the body when visited even if parked so re-enter
  // only lifts is-parked (like the home grid) instead of remounting mid-slide.
  if (
    (input.kind === 'discover' || input.kind === 'settings') &&
    input.visited
  ) {
    return true
  }
  if (!input.show) return false
  if (input.visited) return true
  return input.phase === 'entered'
}

export type HostHomePagerMode =
  | 'parked'
  | 'preparing'
  | 'live'
  | 'overlayIdlePaint'

/**
 * Home pager while a launcher overlay moves.
 * `parked` skips paint (`content-visibility: hidden`). `preparing` paints the
 * already-mounted grid under the leaving sheet, but stays inactive so the
 * n≈300 cell reconcile waits until `live`. Enter stays `live` so the grid is
 * not restyled on the slide-in frame. Same-frame unpark with `is-exiting`
 * delayed the leave motion then snapped — `exitSheetPainted` is set only
 * from the inner animation frame after that commit.
 * Optional `overlayIdlePaint`: only when `phase === 'entered'` and
 * `overlayIdlePaint` is true (enter finished + idle). Same paint lift as
 * preparing; `active` stays false.
 */
export function hostLauncherHomePagerMode(input: {
  swipeLive: boolean
  phase: HostLauncherPhase
  exitSheetPainted?: boolean
  overlayIdlePaint?: boolean
}): HostHomePagerMode {
  if (input.phase === 'exiting') {
    return input.exitSheetPainted ? 'preparing' : 'parked'
  }
  if (input.phase === 'entering') return 'live'
  if (input.phase === 'entered' && input.overlayIdlePaint) {
    return 'overlayIdlePaint'
  }
  if (!input.swipeLive) return 'parked'
  return 'live'
}

/** True only for the fully hidden park. Preparing still paints. */
export function hostLauncherShouldParkHomePager(input: {
  swipeLive: boolean
  phase: HostLauncherPhase
  exitSheetPainted?: boolean
  overlayIdlePaint?: boolean
}): boolean {
  return hostLauncherHomePagerMode(input) === 'parked'
}

/** Freeze props / keep HostSwipePage inactive until live. */
export function hostLauncherHomePagerFreeze(mode: HostHomePagerMode): boolean {
  return mode !== 'live'
}

/** CSS modifier for the shell pager host (parked | preparing | none). */
export function hostLauncherHomePagerHostClass(mode: HostHomePagerMode): string {
  if (mode === 'parked') return 'shell-pager-parked'
  if (mode === 'preparing' || mode === 'overlayIdlePaint') {
    return 'shell-pager-preparing'
  }
  return ''
}

/** Fallback when animationend is skipped (duration 0 / interrupted). */
export function hostLauncherTransitionFallbackMs(
  prefersReducedMotion: boolean,
  speed: HostUiMotionSpeed = loadHostUiMotion(),
): number {
  const ms = resolveHostLauncherTransitionMs({
    speed,
    reducedMotion: prefersReducedMotion,
  })
  if (ms <= 0) return 16
  // Stay above nominal duration so main-thread jank cannot cut the class early.
  return ms * 2 + 80
}

export function isHostLauncherTransitionView(view: string): boolean {
  return asHostLauncherKind(view) != null
}

export function isLeavingHostLauncher(
  prev: AppView | string,
  next: AppView | string,
): boolean {
  return isHostLauncherTransitionView(prev) && !isHostLauncherTransitionView(next)
}

type HostLauncherExitPrimeFn = (kind: HostLauncherKind) => void

let hostLauncherExitPrime: HostLauncherExitPrimeFn | null = null

/** Wired by useHostLauncherTransition; used by goHome before heavy setView. */
export function registerHostLauncherExitPrime(
  fn: HostLauncherExitPrimeFn | null,
): void {
  hostLauncherExitPrime = fn
}

/**
 * Paint `is-exiting` before navigate-to-home work. Returns false if the
 * transition hook is not mounted (tests / early boot).
 */
export function primeHostLauncherExit(kind: HostLauncherKind): boolean {
  if (!hostLauncherExitPrime) return false
  hostLauncherExitPrime(kind)
  return true
}
