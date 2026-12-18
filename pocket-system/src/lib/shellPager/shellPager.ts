/** Live host-page swipe, like a system pager — no preview cards. */

import type { AppView } from '../../types.ts'
import { isHostFirstPaintPending } from '../hostUiLane.ts'
import {
  DRAG_SWITCH_PX,
  easeOutCubic,
  pageSwitcherAxis,
  tabCyclePreviewDir,
  type PageSwitcherAxis,
} from './gesture.ts'

export type ShellPagerSide = 'before' | 'after'

export type ShellPagerPeek = {
  axis: PageSwitcherAxis
  side: ShellPagerSide
  view: AppView
  appId?: string | null
  tabId?: string | null
}

export const SHELL_PAGER_CLASS = 'is-shell-paging'

/** Fields that own the gesture; a page swipe must not start on these. */
export const SHELL_PAGER_BLOCK_SELECTOR =
  'input, textarea, select, option, [contenteditable="true"], [data-no-shell-pager]'

export function shouldStartShellTabPager(dx: number, dy: number): boolean {
  return tabCyclePreviewDir(dx, dy) != null
}

/**
 * Home / library icon-screen pager: same axis lock as node snap / shell tabs.
 * Shallow diagonals count as horizontal so the gesture is not dropped when
 * vertical scroller yields (`pageSwitcherAxis === 'x'`) but `|dx| <= |dy|`.
 * Strong vertical (`ay > ax * Y_LOCK_RATIO`) stays with device-node snap.
 */
export function shouldStartAppScreenPager(dx: number, dy: number): boolean {
  return pageSwitcherAxis(dx, dy) === 'x'
}

/** Horizontal track only — ignore vertical so node scroll can win. */
export function appScreenPagerDragPx(dx: number, _dy: number): number {
  return dx
}

/**
 * Trackpad wheel → horizontal page track. Dominant vertical is ignored so
 * outer `.mine-home-nodes` (or the page) can scroll.
 */
export function appScreenPagerWheelDeltaPx(
  deltaX: number,
  deltaY: number,
): number {
  if (Math.abs(deltaX) < Math.abs(deltaY)) return 0
  return -deltaX
}

export function shouldIgnoreAppScreenPagerWheel(input: {
  ctrlKey: boolean
  metaKey: boolean
}): boolean {
  return input.ctrlKey || input.metaKey
}

/** Idle gap after the last wheel event before treating the gesture as released. */
export const APP_SCREEN_PAGER_WHEEL_IDLE_MS = 100

/**
 * Fast flicks often skip pointermove. Treat the release as a page swipe when
 * the axis lock already happened, or the final delta would have locked it.
 */
export function shouldTreatPagerReleaseAsSwipe(input: {
  locked: boolean
  dx: number
  dy: number
}): boolean {
  if (input.locked) return true
  return shouldStartShellTabPager(input.dx, input.dy)
}

/** Icon-screen pager release: only horizontal travel counts. */
export function shouldTreatAppScreenPagerReleaseAsSwipe(input: {
  locked: boolean
  dx: number
  dy: number
}): boolean {
  if (input.locked) return true
  return shouldStartAppScreenPager(input.dx, input.dy)
}

export function shouldCommitShellTabPager(dragPx: number): boolean {
  return Math.abs(dragPx) >= DRAG_SWITCH_PX
}

/** Commit only when the finger still points at the peek that was locked. */
export function shouldCommitShellPagerPeek(
  dragPx: number,
  peek: ShellPagerPeek | null,
): boolean {
  if (!peek || !shouldCommitShellTabPager(dragPx)) return false
  return shellPagerSide(dragPx) === peek.side
}

/** No neighbor to reveal — snap back instead of sliding into a blank pane. */
export function shouldSettleHostPager(peek: ShellPagerPeek | null): boolean {
  return peek != null
}

type ShellTabLike = { type: string; appId?: string }

export function findShellTabById<T extends ShellTabLike>(
  tabs: readonly T[],
  id: string | null,
): T | null {
  if (!id) return null
  return (
    tabs.find((tab) =>
      tab.type === 'app' ? `app:${tab.appId}` === id : tab.type === id,
    ) ?? null
  )
}

export function shellTabToPagerPage(tab: ShellTabLike): {
  view: AppView
  appId?: string
  tabId: string
} {
  if (tab.type === 'home') return { view: 'scene', tabId: 'home' }
  if (tab.type === 'app' && tab.appId) {
    return { view: 'run', appId: tab.appId, tabId: `app:${tab.appId}` }
  }
  return { view: tab.type as AppView, tabId: tab.type }
}

/** Horizontal dock swipe no longer turns pages, including empty app and studio seats. */
export function shellPagerNeighborPages(_input: {
  tabs: readonly ShellTabLike[]
  activeKey: string
}): { before: null; after: null } {
  return { before: null, after: null }
}

export function resolveShellPagerPeek(input: {
  dx: number
  dy: number
  tabs: readonly ShellTabLike[]
  activeKey: string
  recent: readonly { id: string }[]
  currentAppId?: string | null
  axis?: PageSwitcherAxis | null
}): ShellPagerPeek | null {
  const axis = input.axis ?? pageSwitcherAxis(input.dx, input.dy)
  if (axis !== 'y') return null
  const other = input.recent.find((row) => row.id !== input.currentAppId)
  if (!other) return null
  return {
    axis: 'y',
    side: input.dy >= 0 ? 'after' : 'before',
    view: 'run',
    appId: other.id,
    tabId: `app:${other.id}`,
  }
}

export function shouldMountShellPagerNeighbor(
  peek: ShellPagerPeek | null,
  side: ShellPagerSide,
): boolean {
  if (!peek || peek.side !== side) return false
  if (isHostFirstPaintPending()) return false
  return true
}

/** Light flick in CSS px/s — half-screen travel is no longer required. */
export const PAGER_FLING_PX_PER_S = 480
/** Commit once the page has followed the finger about this far. */
export const PAGER_COMMIT_RATIO = 0.28
export const PAGER_SETTLE_MS_MIN = 180
export const PAGER_SETTLE_MS_MAX = 360
export const PAGER_OVERSCROLL = 0.18

export type PagerMotionSample = { t: number; x: number }

export function hostViewPagerKey(
  view: string,
  activeId?: string | null,
): string {
  if (view === 'run' && activeId) return `app:${activeId}`
  if (view === 'home' || view === 'scene') return 'home'
  return view
}

export const DOCK_HOST_PAGER_KEYS = ['home'] as const

export type DockHostPagerKey = (typeof DOCK_HOST_PAGER_KEYS)[number]

export type ShellPagerPaneRole = 'center' | 'before' | 'after' | 'parked'

export function shellPagerPaneRole(input: {
  key: string
  centerKey: string
  peekAfterKey?: string | null
  peekBeforeKey?: string | null
}): ShellPagerPaneRole {
  if (input.key === input.centerKey) return 'center'
  if (input.peekAfterKey && input.key === input.peekAfterKey) return 'after'
  if (input.peekBeforeKey && input.key === input.peekBeforeKey) return 'before'
  return 'parked'
}

export type ShellPagerPage = {
  key: string
  view: AppView
  appId?: string | null
}

/** Bottom-bar pages we keep mounted so a later tap does not remount them. */
export function isDockHostPagerKey(key: string): key is DockHostPagerKey {
  return key === 'home'
}

export function dockPagerKeyToView(key: DockHostPagerKey): AppView {
  if (key === 'home') return 'scene'
  return key
}

export function seedDockPagerKeys(): string[] {
  return [...DOCK_HOST_PAGER_KEYS]
}

export function rememberDockPagerKey(
  remembered: readonly string[],
  key: string,
): string[] {
  if (!isDockHostPagerKey(key) || remembered.includes(key)) {
    return remembered as string[]
  }
  return [...remembered, key]
}

/** 已记住的底栏页加当前页；其余页保持挂载但不可交互。 */
export function collectShellPagerPages(input: {
  rememberedDockKeys: readonly string[]
  center: ShellPagerPage
  peekAfter?: ShellPagerPage | null
  peekBefore?: ShellPagerPage | null
  chromeOnly?: boolean
}): Array<ShellPagerPage & { role: ShellPagerPaneRole }> {
  const byKey = new Map<string, ShellPagerPage>()
  for (const key of input.rememberedDockKeys) {
    if (!isDockHostPagerKey(key)) continue
    byKey.set(key, { key, view: dockPagerKeyToView(key) })
  }
  byKey.set(input.center.key, input.center)
  if (!input.chromeOnly && input.peekBefore && input.peekBefore.key !== input.center.key) {
    byKey.set(input.peekBefore.key, input.peekBefore)
  }
  if (!input.chromeOnly && input.peekAfter && input.peekAfter.key !== input.center.key) {
    byKey.set(input.peekAfter.key, input.peekAfter)
  }
  return [...byKey.values()].map((page) => ({
    ...page,
    role: shellPagerPaneRole({
      key: page.key,
      centerKey: input.center.key,
      peekAfterKey: input.chromeOnly ? null : input.peekAfter?.key,
      peekBeforeKey: input.chromeOnly ? null : input.peekBefore?.key,
    }),
  }))
}

export function recordPagerSample(
  samples: readonly PagerMotionSample[],
  sample: PagerMotionSample,
  windowMs = 96,
): PagerMotionSample[] {
  const next = samples.filter((row) => sample.t - row.t <= windowMs)
  next.push(sample)
  return next
}

export type AppScreenPagerWheelSession = {
  accumPx: number
  samples: PagerMotionSample[]
  lastT: number
  locked: boolean
}

export function createAppScreenPagerWheelSession(
  timeStamp: number,
  deltaPx: number,
): AppScreenPagerWheelSession {
  return {
    accumPx: deltaPx,
    samples: [{ t: timeStamp, x: deltaPx }],
    lastT: timeStamp,
    locked: shouldStartAppScreenPager(deltaPx, 0),
  }
}

export function applyAppScreenPagerWheelDelta(
  session: AppScreenPagerWheelSession,
  input: { deltaPx: number; timeStamp: number },
): AppScreenPagerWheelSession {
  const accumPx = session.accumPx + input.deltaPx
  return {
    accumPx,
    lastT: input.timeStamp,
    locked: session.locked || shouldStartAppScreenPager(accumPx, 0),
    samples: recordPagerSample(session.samples, {
      t: input.timeStamp,
      x: accumPx,
    }),
  }
}

export function pagerVelocityPxPerS(
  samples: readonly PagerMotionSample[],
): number {
  if (samples.length < 2) return 0
  const last = samples[samples.length - 1]!
  let end = last
  const cut = last.t - 16
  for (let i = samples.length - 1; i >= 1; i--) {
    const row = samples[i]!
    if (row.t <= cut) {
      end = row
      break
    }
  }
  const first = samples[0]!
  const dt = end.t - first.t
  if (dt <= 0) {
    const raw = last.t - first.t
    if (raw <= 0) return 0
    return ((last.x - first.x) / raw) * 1000
  }
  return ((end.x - first.x) / dt) * 1000
}

/** Keep the live page inside one viewport, with a short rubber band. */
export function clampPagerDrag(dragPx: number, pageWidth: number): number {
  if (!(pageWidth > 0)) return dragPx
  const limit = pageWidth
  const mag = Math.abs(dragPx)
  if (mag <= limit) return dragPx
  const extra = mag - limit
  return Math.sign(dragPx) * (limit + extra * PAGER_OVERSCROLL)
}

export function resolvePagerSettle(input: {
  dragPx: number
  velocityPxPerS: number
  pageWidth: number
  peek: ShellPagerPeek | null
}): { to: number; commit: boolean } {
  const { dragPx, velocityPxPerS, pageWidth, peek } = input
  if (!peek || !(pageWidth > 0)) return { to: 0, commit: false }
  const dest = peek.side === 'after' ? -pageWidth : pageWidth
  const towardPeek =
    peek.side === 'after' ? velocityPxPerS < 0 : velocityPxPerS > 0
  const flung =
    towardPeek && Math.abs(velocityPxPerS) >= PAGER_FLING_PX_PER_S
  const farEnough = Math.abs(dragPx) >= pageWidth * PAGER_COMMIT_RATIO
  const commit = flung || farEnough
  return { to: commit ? dest : 0, commit }
}

export function pagerSettleDurationMs(
  from: number,
  to: number,
  velocityPxPerS: number,
  pageWidth: number,
): number {
  const dist = Math.abs(to - from)
  if (dist < 1) return 0
  const width = Math.max(pageWidth, 1)
  const span = Math.min(1, dist / width)
  const influenced = Math.abs(Math.sin((span - 0.5) * 0.3 * Math.PI))
  const distanceMs =
    PAGER_SETTLE_MS_MIN +
    (PAGER_SETTLE_MS_MAX - PAGER_SETTLE_MS_MIN) * influenced
  const vel = Math.abs(velocityPxPerS)
  const velMs = vel > 1 ? (dist / vel) * 1000 + 64 : PAGER_SETTLE_MS_MAX
  return Math.round(
    Math.min(
      PAGER_SETTLE_MS_MAX,
      Math.max(PAGER_SETTLE_MS_MIN, Math.min(distanceMs, velMs)),
    ),
  )
}

export function animateShellPagerSettle(input: {
  from: number
  to: number
  durationMs: number
  apply: (px: number) => void
  done: () => void
  now?: () => number
  raf?: (cb: FrameRequestCallback) => number
  caf?: (id: number) => void
}): () => void {
  const now = input.now ?? Date.now
  const raf = input.raf ?? requestAnimationFrame
  const caf = input.caf ?? cancelAnimationFrame
  if (input.durationMs <= 0 || Math.abs(input.to - input.from) < 0.5) {
    input.apply(input.to)
    input.done()
    return () => {}
  }
  const started = now()
  let id = 0
  let cancelled = false
  const tick = () => {
    if (cancelled) return
    const t = Math.min(1, (now() - started) / input.durationMs)
    input.apply(input.from + (input.to - input.from) * easeOutCubic(t))
    if (t < 1) {
      id = raf(tick)
      return
    }
    input.apply(input.to)
    input.done()
  }
  id = raf(tick)
  return () => {
    cancelled = true
    caf(id)
  }
}

/** Skip the pager chrome; only refuse a real overflow-x scroller. */
export function isShellPagerHorizontalScroller(input: {
  className: string
  overflowX: string
  scrollWidth: number
  clientWidth: number
}): boolean {
  if (/\bshell-pager(?:-pane|-track)?\b/.test(input.className)) return false
  if (input.overflowX !== 'auto' && input.overflowX !== 'scroll') return false
  return input.scrollWidth > input.clientWidth + 8
}

export function shellPagerSide(dragPx: number): ShellPagerSide | null {
  if (dragPx > 0) return 'before'
  if (dragPx < 0) return 'after'
  return null
}

/** Full-screen host apps pushed from the launcher dock — not pager tabs. */
export function isHostLauncherAppView(view: string): boolean {
  return (
    view === 'library' ||
    view === 'chat' ||
    view === 'discover' ||
    view === 'settings' ||
    view === 'project'
  )
}

export function isSwipeableHostView(view: string): boolean {
  if (isHostLauncherAppView(view)) return false
  return view === 'home' || view === 'scene' || view === 'run'
}

export function applyShellPagerSurface(active: boolean): void {
  const root = document.documentElement
  if (!active) {
    root.classList.remove(SHELL_PAGER_CLASS)
    root.style.removeProperty('--shell-pager-drag')
    return
  }
  root.classList.add(SHELL_PAGER_CLASS)
}
