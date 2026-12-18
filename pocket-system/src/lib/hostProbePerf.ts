/**
 * DEV / CDP perf measures for hostProbe (nav jank, enter slides, catalog nav).
 */
import {
  summarizeCatalogScaleNav,
  type CatalogScaleNavSample,
} from './diagnostics/catalogScalePerf.ts'
import { getHostLoadTrace } from './diagnostics/hostLoadTrace.ts'
import { beginHostWorkWindow } from './diagnostics/hostWork.ts'
import {
  parkedHostRenderDelta,
  readParkedHostRenderCounts,
  resetParkedHostRenderCounts,
} from './hostParkedRender.ts'
import { hostProbeSeedCatalog } from './hostProbeCatalog.ts'
import {
  hostProbeEnterHome,
  hostProbeGoHome,
  hostProbeOpenChatsSurface,
} from './hostProbeHome.ts'

export async function hostProbeMeasureChatsOpen(): Promise<{
  ok: boolean
  chatsOpenMs: number | null
  error?: string
}> {
  if (typeof document === 'undefined') {
    return { ok: false, chatsOpenMs: null, error: 'no_document' }
  }
  const t0 = nowPerf()
  const open = hostProbeOpenChatsSurface()
  if (!open.ok) {
    return { ok: false, chatsOpenMs: null, error: open.error || 'open_chats_failed' }
  }
  if (!(await waitUntil(chatsListReady, 120))) {
    return { ok: false, chatsOpenMs: nowPerf() - t0, error: 'chats_not_ready' }
  }
  await waitFrames(2)
  return { ok: true, chatsOpenMs: nowPerf() - t0 }
}

export type HostProbeHomeReturnGridSample = {
  t: number
  exiting: boolean
  parked: boolean
  preparing: boolean
  contentVisibility: string
  iconW: number
  iconH: number
  hostInert: boolean
}

export type HostProbeHomeReturnGrid = {
  ok: boolean
  error?: string
  motionMs: number
  samples: HostProbeHomeReturnGridSample[]
  /** First sample with preparing + visible content-visibility + icon layout. */
  firstIconWhileExitingMs: number | null
  exitEndedMs: number | null
  /** True when first icon layout happens before exit class clears. */
  gridReadyDuringExit: boolean
  /** Preparing must keep the pager inert (n≈300 reconcile after slide). */
  preparingStayedInert: boolean
}

function sampleHomeReturnGridFrame(t0: number): HostProbeHomeReturnGridSample {
  const exiting = Boolean(
    document.querySelector('.host-launcher-app.is-exiting'),
  )
  const parked = Boolean(
    document.querySelector('.shell-pager-host.shell-pager-parked'),
  )
  const preparingEl = document.querySelector(
    '.shell-pager-host.shell-pager-preparing',
  ) as HTMLElement | null
  const preparing = Boolean(preparingEl)
  const host = (preparingEl ||
    document.querySelector('.shell-pager-host.shell-pager-parked') ||
    document.querySelector('.shell-pager-host')) as HTMLElement | null
  let contentVisibility = ''
  if (host) {
    try {
      contentVisibility = getComputedStyle(host).contentVisibility || ''
    } catch {
      contentVisibility = ''
    }
  }
  let iconW = 0
  let iconH = 0
  if (preparingEl) {
    const icon = preparingEl.querySelector(
      '.apps-icon-grid [data-app-id], .apps-icon-grid .host-row-icon, .apps-icon-grid img, .apps-icon-grid button',
    ) as HTMLElement | null
    if (icon) {
      const r = icon.getBoundingClientRect()
      iconW = r.width
      iconH = r.height
    }
  }
  return {
    t: nowPerf() - t0,
    exiting,
    parked,
    preparing,
    contentVisibility,
    iconW,
    iconH,
    hostInert: Boolean(host?.inert || host?.getAttribute('inert') != null),
  }
}

/**
 * Open chats (library), leave to home on the product path, sample pager
 * paint classes for one exit slide. Forces standard motion before leave.
 */
export async function hostProbeMeasureHomeReturnGrid(): Promise<HostProbeHomeReturnGrid> {
  const empty: HostProbeHomeReturnGrid = {
    ok: false,
    motionMs: 0,
    samples: [],
    firstIconWhileExitingMs: null,
    exitEndedMs: null,
    gridReadyDuringExit: false,
    preparingStayedInert: true,
  }
  if (typeof document === 'undefined') {
    return { ...empty, error: 'no_document' }
  }
  try {
    const { saveHostUiMotion, hostUiMotionDurationMs } = await import(
      './hostUiMotion.ts'
    )
    saveHostUiMotion('standard')
    empty.motionMs = hostUiMotionDurationMs('standard')
  } catch (e) {
    return {
      ...empty,
      error: `motion_force_failed:${e instanceof Error ? e.message : String(e)}`,
    }
  }
  if (!(empty.motionMs >= 100)) {
    return { ...empty, error: 'motion_too_short' }
  }
  const open = hostProbeOpenChatsSurface()
  if (!open.ok) {
    return { ...empty, error: open.error || 'open_chats_failed' }
  }
  if (!(await waitUntil(chatsListReady, 120))) {
    return { ...empty, error: 'chats_not_ready' }
  }
  await waitFrames(2)

  const samples: HostProbeHomeReturnGridSample[] = []
  const t0 = nowPerf()
  let stopped = false
  const tick = () => {
    if (stopped) return
    samples.push(sampleHomeReturnGridFrame(t0))
    if (samples.length < 120) requestAnimationFrame(tick)
  }
  requestAnimationFrame(tick)

  const leave =
    typeof (window as Window & { __sepzokGoHome?: () => void }).__sepzokGoHome ===
    'function'
      ? () => {
          ;(window as Window & { __sepzokGoHome?: () => void }).__sepzokGoHome?.()
        }
      : () => {
          const back = document.querySelector(
            '.page-back, [data-guide-target="library-back"]',
          ) as HTMLElement | null
          if (back) back.click()
          else {
            const hb = (window as Window & { __sepzokHandleBack?: () => unknown })
              .__sepzokHandleBack
            if (typeof hb === 'function') hb()
          }
        }
  leave()

  const deadline = nowPerf() + Math.max(empty.motionMs * 3, 900)
  while (nowPerf() < deadline) {
    await waitFrames(1)
    const last = samples[samples.length - 1]
    if (
      last &&
      samples.length > 8 &&
      !last.exiting &&
      last.t > empty.motionMs * 0.5
    ) {
      break
    }
  }
  stopped = true
  await waitFrames(2)

  let firstIconWhileExitingMs: number | null = null
  let exitEndedMs: number | null = null
  let preparingStayedInert = true
  let sawExiting = false
  for (const s of samples) {
    if (s.exiting) sawExiting = true
    if (
      s.exiting &&
      s.preparing &&
      s.contentVisibility === 'visible' &&
      s.iconW > 0 &&
      s.iconH > 0 &&
      firstIconWhileExitingMs == null
    ) {
      firstIconWhileExitingMs = s.t
    }
    if (s.preparing && !s.hostInert) preparingStayedInert = false
    if (sawExiting && !s.exiting && exitEndedMs == null) {
      exitEndedMs = s.t
    }
  }
  const gridReadyDuringExit =
    firstIconWhileExitingMs != null &&
    (exitEndedMs == null || firstIconWhileExitingMs < exitEndedMs)

  const ok =
    sawExiting &&
    gridReadyDuringExit &&
    preparingStayedInert &&
    empty.motionMs >= 100

  return {
    ok,
    error: ok
      ? undefined
      : !sawExiting
        ? 'no_exit_animation'
        : empty.motionMs < 100
          ? 'motion_too_short'
          : !gridReadyDuringExit
            ? 'grid_after_exit'
            : !preparingStayedInert
              ? 'preparing_became_active'
              : 'fail',
    motionMs: empty.motionMs,
    samples,
    firstIconWhileExitingMs,
    exitEndedMs,
    gridReadyDuringExit,
    preparingStayedInert,
  }
}

export type HostProbeSettingsEnterSample = {
  t: number
  entering: boolean
  hasSettingsPage: boolean
  bodyW: number
  bodyH: number
  pageInert: boolean
}

export type HostProbeSettingsEnter = {
  ok: boolean
  error?: string
  motionMs: number
  samples: HostProbeSettingsEnterSample[]
  /** First sample with entering + non-zero settings body layout. */
  firstBodyWhileEnteringMs: number | null
  enterEndedMs: number | null
  /** True when body layout happens before is-entering clears. */
  bodyReadyDuringEnter: boolean
  /** Preparing must keep the page inert (paneActive false until entered). */
  preparingStayedInert: boolean
}

export type HostProbeStudioEnterSample = {
  t: number
  entering: boolean
  hasStudioRoot: boolean
  hasBoot: boolean
  hasBody: boolean
  chromeW: number
  chromeH: number
  bodyW: number
  bodyH: number
  hostInert: boolean
}

export type HostProbeStudioEnter = {
  ok: boolean
  error?: string
  motionMs: number
  samples: HostProbeStudioEnterSample[]
  /** First sample with entering + non-zero boot/body chrome. */
  firstChromeWhileEnteringMs: number | null
  /** First sample with non-zero studio body (may be after enter ends). */
  firstBodyMs: number | null
  enterEndedMs: number | null
  /** Boot/body chrome laid out before is-entering clears. */
  chromeReadyDuringEnter: boolean
  /** Body within slide budget from enter start (idle remount after enter OK). */
  bodyReadyWithinSlide: boolean
  /** Preparing must keep the host inert until enter ends. */
  preparingStayedInert: boolean
}

function sampleSettingsEnterFrame(t0: number): HostProbeSettingsEnterSample {
  const enteringEl = document.querySelector(
    '.host-launcher-app.is-entering',
  ) as HTMLElement | null
  const entering = Boolean(enteringEl)
  const page = (enteringEl?.querySelector('.settings-page') ||
    document.querySelector(
      '.host-launcher-app.is-entering .settings-page',
    )) as HTMLElement | null
  const hasSettingsPage = Boolean(page)
  let bodyW = 0
  let bodyH = 0
  if (page) {
    // Prefer the groups band (full-width list), not a lone title glyph.
    const mark = (page.querySelector('.settings-groups') ||
      page.querySelector('.settings-stack') ||
      page.querySelector('.settings-subpage') ||
      page) as HTMLElement
    const r = mark.getBoundingClientRect()
    bodyW = r.width
    bodyH = r.height
  }
  return {
    t: nowPerf() - t0,
    entering,
    hasSettingsPage,
    bodyW,
    bodyH,
    pageInert: Boolean(page?.inert || page?.getAttribute('inert') != null),
  }
}

/**
 * Open settings from the dock on the product path, sample body layout for one
 * enter slide. Warms settings once so the measured hop is a re-enter with the
 * keep-alive body (first mount is outside the slide budget). Forces standard
 * motion before the tap.
 */
export async function hostProbeMeasureSettingsEnter(): Promise<HostProbeSettingsEnter> {
  const empty: HostProbeSettingsEnter = {
    ok: false,
    motionMs: 0,
    samples: [],
    firstBodyWhileEnteringMs: null,
    enterEndedMs: null,
    bodyReadyDuringEnter: false,
    preparingStayedInert: true,
  }
  if (typeof document === 'undefined') {
    return { ...empty, error: 'no_document' }
  }
  try {
    const { saveHostUiMotion, hostUiMotionDurationMs } = await import(
      './hostUiMotion.ts'
    )
    saveHostUiMotion('standard')
    empty.motionMs = hostUiMotionDurationMs('standard')
  } catch (e) {
    return {
      ...empty,
      error: `motion_force_failed:${e instanceof Error ? e.message : String(e)}`,
    }
  }
  if (!(empty.motionMs >= 100)) {
    return { ...empty, error: 'motion_too_short' }
  }

  const goHome = () => {
    if (
      typeof (window as Window & { __sepzokGoHome?: () => void }).__sepzokGoHome ===
      'function'
    ) {
      ;(window as Window & { __sepzokGoHome?: () => void }).__sepzokGoHome?.()
      return
    }
    const hb = (window as Window & { __sepzokHandleBack?: () => unknown })
      .__sepzokHandleBack
    if (typeof hb === 'function') hb()
  }

  // Leave any open launcher, then warm-visit settings so visited keep-alive
  // holds the body under is-parked before the measured enter.
  if (
    document.querySelector(
      '.host-launcher-app.is-entering, .host-launcher-app:not(.is-parked) .settings-page',
    )
  ) {
    goHome()
    await waitUntil(
      () => !document.querySelector('.host-launcher-app.is-exiting'),
      90,
    )
    await waitFrames(2)
  }
  if (!dockVisible()) {
    return { ...empty, error: 'dock_not_visible' }
  }
  if (!clickGuide('settings-tab')) {
    return { ...empty, error: 'no_settings_tab' }
  }
  if (!(await waitUntil(() => launcherSurfaceReady('settings'), 120))) {
    return { ...empty, error: 'settings_warm_failed' }
  }
  await waitFrames(2)
  goHome()
  if (
    !(await waitUntil(
      () => !document.querySelector('.host-launcher-app.is-exiting'),
      90,
    ))
  ) {
    return { ...empty, error: 'settings_warm_leave_failed' }
  }
  await waitFrames(3)
  if (!dockVisible()) {
    return { ...empty, error: 'dock_not_visible' }
  }

  const samples: HostProbeSettingsEnterSample[] = []
  const t0 = nowPerf()
  let stopped = false
  const tick = () => {
    if (stopped) return
    samples.push(sampleSettingsEnterFrame(t0))
    if (samples.length < 120) requestAnimationFrame(tick)
  }
  requestAnimationFrame(tick)

  if (!clickGuide('settings-tab')) {
    stopped = true
    return { ...empty, error: 'no_settings_tab', samples }
  }

  const deadline = nowPerf() + Math.max(empty.motionMs * 5, 2000)
  while (nowPerf() < deadline) {
    await waitFrames(1)
    const last = samples[samples.length - 1]
    if (
      last &&
      samples.length > 12 &&
      !last.entering &&
      last.t > empty.motionMs * 0.5
    ) {
      break
    }
  }
  stopped = true
  await waitFrames(2)

  let firstEnteringMs: number | null = null
  let firstBodyWhileEnteringMs: number | null = null
  let enterEndedMs: number | null = null
  let preparingStayedInert = true
  let sawEntering = false
  for (const s of samples) {
    if (s.entering) {
      sawEntering = true
      if (firstEnteringMs == null) firstEnteringMs = s.t
    }
    if (
      s.entering &&
      s.hasSettingsPage &&
      s.bodyW >= 120 &&
      s.bodyH >= 80 &&
      firstBodyWhileEnteringMs == null
    ) {
      firstBodyWhileEnteringMs = s.t
    }
    if (s.entering && s.hasSettingsPage && !s.pageInert) {
      preparingStayedInert = false
    }
    if (sawEntering && !s.entering && enterEndedMs == null) {
      enterEndedMs = s.t
    }
  }
  // Body must land inside the nominal slide budget after is-entering starts —
  // not merely before a jank-stuck enter class clears.
  const slideBudgetMs = empty.motionMs * 2 + 80
  const bodyWithinSlide =
    firstEnteringMs != null &&
    firstBodyWhileEnteringMs != null &&
    firstBodyWhileEnteringMs - firstEnteringMs <= slideBudgetMs
  const bodyReadyDuringEnter =
    bodyWithinSlide &&
    (enterEndedMs == null || firstBodyWhileEnteringMs! < enterEndedMs)

  const ok =
    sawEntering &&
    bodyReadyDuringEnter &&
    preparingStayedInert &&
    empty.motionMs >= 100

  return {
    ok,
    error: ok
      ? undefined
      : !sawEntering
        ? 'no_enter_animation'
        : empty.motionMs < 100
          ? 'motion_too_short'
          : firstBodyWhileEnteringMs == null ||
              (enterEndedMs != null && firstBodyWhileEnteringMs >= enterEndedMs)
            ? 'body_after_enter'
            : !bodyWithinSlide
              ? 'body_after_slide'
              : !preparingStayedInert
                ? 'preparing_became_active'
                : 'fail',
    motionMs: empty.motionMs,
    samples,
    firstBodyWhileEnteringMs,
    enterEndedMs,
    bodyReadyDuringEnter,
    preparingStayedInert,
  }
}

function nowPerf(): number {
  return typeof performance !== 'undefined' && typeof performance.now === 'function'
    ? performance.now()
    : Date.now()
}

function waitFrames(n: number): Promise<void> {
  return new Promise((resolve) => {
    let left = Math.max(1, n)
    const step = () => {
      left -= 1
      if (left <= 0) resolve()
      else requestAnimationFrame(step)
    }
    requestAnimationFrame(step)
  })
}

async function waitUntil(pred: () => boolean, frames = 120): Promise<boolean> {
  for (let i = 0; i < frames; i += 1) {
    if (pred()) return true
    await waitFrames(1)
  }
  return pred()
}

function libraryFrameVisible(): boolean {
  const el = document.querySelector(
    '.host-launcher-app[data-apps-screen-frame]',
  ) as HTMLElement | null
  return Boolean(el && !el.hidden)
}

function chatsListReady(): boolean {
  if (!libraryFrameVisible()) return false
  const v = document.querySelector('[data-virtual-host-list]')
  return Boolean(v && Number(v.getAttribute('data-virtual-count') || 0) > 0)
}

function studioChromeReady(): boolean {
  // Only the foreground session sets data-studio-root. Do not match parked
  // sessions' leftover .studio-create-sheet nodes still in the DOM.
  const root = document.querySelector(
    '.studio-session-host[data-studio-root]',
  ) as HTMLElement | null
  return Boolean(root && !root.hidden)
}

/** True while a session host still holds the heavy Studio body (not boot shell). */
function studioHeavyBodyMounted(): boolean {
  return Boolean(document.querySelector('.studio-session-host [data-studio-body]'))
}

/** Prefer the host back hook (same as system back); fall back to History / chats. */
function leaveStudioViaHostBack(): void {
  const w = window as Window & { __sepzokStudioBack?: () => boolean }
  if (typeof w.__sepzokStudioBack === 'function') {
    w.__sepzokStudioBack()
    return
  }
  if (typeof history !== 'undefined' && history.length > 1) {
    history.back()
    return
  }
  hostProbeOpenChatsSurface()
}

function sampleStudioEnterFrame(t0: number): HostProbeStudioEnterSample {
  const host = document.querySelector(
    '.studio-session-host.is-entering[data-studio-root], .studio-session-host[data-studio-root]',
  ) as HTMLElement | null
  const entering = Boolean(
    host?.classList.contains('is-entering') ||
      document.querySelector('.studio-session-host.is-entering'),
  )
  const root = (entering
    ? document.querySelector('.studio-session-host.is-entering[data-studio-root]')
    : host) as HTMLElement | null
  const hasStudioRoot = Boolean(root)
  const boot = (root?.querySelector('[data-studio-boot]') ||
    document.querySelector(
      '.studio-session-host.is-entering [data-studio-boot]',
    )) as HTMLElement | null
  const hasBoot = Boolean(boot)
  const body = (root?.querySelector('[data-studio-body]') ||
    document.querySelector(
      '.studio-session-host.is-entering [data-studio-body], .studio-session-host[data-studio-root] [data-studio-body]',
    )) as HTMLElement | null
  const hasBody = Boolean(body)
  let bodyW = 0
  let bodyH = 0
  if (body) {
    const r = body.getBoundingClientRect()
    bodyW = r.width
    bodyH = r.height
  }
  let chromeW = 0
  let chromeH = 0
  const chromeEl = (body || boot || root) as HTMLElement | null
  if (chromeEl) {
    const r = chromeEl.getBoundingClientRect()
    chromeW = r.width
    chromeH = r.height
  }
  const inertHost = (root ||
    document.querySelector(
      '.studio-session-host.is-entering',
    )) as HTMLElement | null
  return {
    t: nowPerf() - t0,
    entering,
    hasStudioRoot,
    hasBoot,
    hasBody,
    chromeW,
    chromeH,
    bodyW,
    bodyH,
    hostInert: Boolean(
      inertHost?.inert || inertHost?.getAttribute('inert') != null,
    ),
  }
}

/**
 * Open a chat row on the product path, sample studio chrome for one enter
 * slide. Idle sessions empty AppStudioView while parked (device OOM); measure
 * boot chrome under is-entering and body within the slide budget after enter.
 */
export async function hostProbeMeasureStudioEnter(): Promise<HostProbeStudioEnter> {
  const empty: HostProbeStudioEnter = {
    ok: false,
    motionMs: 0,
    samples: [],
    firstChromeWhileEnteringMs: null,
    firstBodyMs: null,
    enterEndedMs: null,
    chromeReadyDuringEnter: false,
    bodyReadyWithinSlide: false,
    preparingStayedInert: true,
  }
  if (typeof document === 'undefined') {
    return { ...empty, error: 'no_document' }
  }
  try {
    const { STUDIO_SURFACE_TRANSITION_MS } = await import(
      './studio/studioSurfaceTransition.ts'
    )
    empty.motionMs = STUDIO_SURFACE_TRANSITION_MS
  } catch (e) {
    return {
      ...empty,
      error: `motion_force_failed:${e instanceof Error ? e.message : String(e)}`,
    }
  }
  if (!(empty.motionMs >= 100)) {
    return { ...empty, error: 'motion_too_short' }
  }

  const open = hostProbeOpenChatsSurface()
  if (!open.ok) {
    return { ...empty, error: open.error || 'open_chats_failed' }
  }
  if (!(await waitUntil(chatsListReady, 120))) {
    return { ...empty, error: 'chats_not_ready' }
  }
  await waitFrames(2)

  const warmRow = document.querySelector(
    '[data-virtual-host-list] .virtual-host-list-row .host-row-main, [data-virtual-host-list] .virtual-host-list-row button',
  ) as HTMLElement | null
  if (!warmRow) {
    return { ...empty, error: 'no_chat_row' }
  }

  // Warm one studio round-trip so measured enter is not the cold first mount.
  warmRow.click()
  if (!(await waitUntil(studioChromeReady, 150))) {
    return { ...empty, error: 'studio_warm_failed' }
  }
  leaveStudioViaHostBack()
  if (
    !(await waitUntil(
      () => chatsListReady() && !studioChromeReady(),
      150,
    ))
  ) {
    return { ...empty, error: 'studio_warm_back_failed' }
  }
  // Idle park empties AppStudioView — wait so remount is not inside timed enter.
  if (!(await waitUntil(() => !studioHeavyBodyMounted(), 120))) {
    return { ...empty, error: 'studio_release_timeout' }
  }
  await waitFrames(4)

  const row = document.querySelector(
    '[data-virtual-host-list] .virtual-host-list-row .host-row-main, [data-virtual-host-list] .virtual-host-list-row button',
  ) as HTMLElement | null
  if (!row) {
    return { ...empty, error: 'no_chat_row_after_warm' }
  }

  const samples: HostProbeStudioEnterSample[] = []
  const t0 = nowPerf()
  let stopped = false
  const tick = () => {
    if (stopped) return
    samples.push(sampleStudioEnterFrame(t0))
    if (samples.length < 160) requestAnimationFrame(tick)
  }
  requestAnimationFrame(tick)

  row.click()

  const deadline = nowPerf() + Math.max(empty.motionMs * 6, 2800)
  while (nowPerf() < deadline) {
    await waitFrames(1)
    const last = samples[samples.length - 1]
    if (
      last &&
      samples.length > 16 &&
      !last.entering &&
      last.hasBody &&
      last.bodyW >= 120 &&
      last.bodyH >= 80 &&
      last.t > empty.motionMs * 0.5
    ) {
      break
    }
  }
  stopped = true
  await waitFrames(2)

  let firstEnteringMs: number | null = null
  let firstChromeWhileEnteringMs: number | null = null
  let firstBodyMs: number | null = null
  let enterEndedMs: number | null = null
  let preparingStayedInert = true
  let sawEntering = false
  for (const s of samples) {
    if (s.entering) {
      sawEntering = true
      if (firstEnteringMs == null) firstEnteringMs = s.t
    }
    if (
      s.entering &&
      s.hasStudioRoot &&
      s.chromeW >= 120 &&
      s.chromeH >= 40 &&
      firstChromeWhileEnteringMs == null
    ) {
      firstChromeWhileEnteringMs = s.t
    }
    if (
      s.hasBody &&
      s.bodyW >= 120 &&
      s.bodyH >= 80 &&
      firstBodyMs == null
    ) {
      firstBodyMs = s.t
    }
    if (s.entering && s.hasStudioRoot && !s.hostInert) {
      preparingStayedInert = false
    }
    if (sawEntering && !s.entering && enterEndedMs == null) {
      enterEndedMs = s.t
    }
  }
  // Idle remounts body after enter; allow body up to slideBudget from enter start.
  const slideBudgetMs = empty.motionMs * 2 + 80
  const chromeReadyDuringEnter =
    firstEnteringMs != null &&
    firstChromeWhileEnteringMs != null &&
    (enterEndedMs == null || firstChromeWhileEnteringMs < enterEndedMs)
  const bodyReadyWithinSlide =
    firstEnteringMs != null &&
    firstBodyMs != null &&
    firstBodyMs - firstEnteringMs <= slideBudgetMs

  const ok =
    sawEntering &&
    chromeReadyDuringEnter &&
    bodyReadyWithinSlide &&
    preparingStayedInert &&
    empty.motionMs >= 100

  return {
    ok,
    error: ok
      ? undefined
      : !sawEntering
        ? 'no_enter_animation'
        : empty.motionMs < 100
          ? 'motion_too_short'
          : !chromeReadyDuringEnter
            ? 'chrome_after_enter'
            : !bodyReadyWithinSlide
              ? 'body_after_slide'
              : !preparingStayedInert
                ? 'preparing_became_active'
                : 'fail',
    motionMs: empty.motionMs,
    samples,
    firstChromeWhileEnteringMs,
    firstBodyMs,
    enterEndedMs,
    chromeReadyDuringEnter,
    bodyReadyWithinSlide,
    preparingStayedInert,
  }
}

function homeSurfaceReady(): boolean {
  return !libraryFrameVisible() && !studioChromeReady()
}

function ensureHomeChatOptionsOpen(): void {
  if (document.querySelector('[data-testid="home-chat-dock-menu"]')) return
  const btn = document.querySelector(
    '[data-testid="home-chat-dock-options"]',
  ) as HTMLElement | null
  btn?.click()
}

function clickGuide(target: string): boolean {
  const needsHomeOptions =
    target === 'settings-tab' ||
    target === 'discover-tab' ||
    target === 'library-tab'
  let el = document.querySelector(
    `[data-guide-target="${target}"]`,
  ) as HTMLElement | null
  if (!el && needsHomeOptions) {
    ensureHomeChatOptionsOpen()
    el = document.querySelector(
      `[data-guide-target="${target}"]`,
    ) as HTMLElement | null
  }
  if (!el) return false
  el.click()
  return true
}

function pageBackVisible(): boolean {
  const el = document.querySelector(
    '.page-back, .settings-subpage .page-back',
  ) as HTMLElement | null
  return Boolean(el && el.getClientRects().length > 0)
}

function clickPageBack(): boolean {
  const el = document.querySelector(
    '.page-back',
  ) as HTMLElement | null
  if (!el) return false
  el.click()
  return true
}

function launcherSurfaceReady(kind: 'library' | 'discover' | 'settings'): boolean {
  if (kind === 'library') {
    return libraryFrameVisible()
  }
  if (kind === 'discover') {
    const el = document.querySelector(
      '.host-launcher-app:not(.is-parked) .discover-page, .host-launcher-app:not(.is-parked) [data-discover]',
    )
    const heading = document.querySelector(
      '.host-launcher-app:not(.is-parked) h1, .host-launcher-app:not(.is-parked) .host-page-title',
    )
    return Boolean(el || heading)
  }
  return Boolean(
    document.querySelector('.host-launcher-app:not(.is-parked) .settings-page'),
  )
}

function dockVisible(): boolean {
  // Mobile: chat dock is the chrome; settings live in its options menu.
  const chatDock = document.querySelector(
    '[data-testid="home-chat-dock"]',
  ) as HTMLElement | null
  if (chatDock && chatDock.getClientRects().length > 0) return true
  const settings = document.querySelector(
    '[data-guide-target="settings-tab"]',
  ) as HTMLElement | null
  if (settings && settings.getClientRects().length > 0) return true
  const project = document.querySelector(
    '[data-guide-target="dock-project"]',
  ) as HTMLElement | null
  if (!project) return false
  const slot = project.closest('.bottom-tab-bar-slot') as HTMLElement | null
  if (slot?.hidden) return false
  return project.getClientRects().length > 0
}

function sampleRafMaxGap(ms: number): Promise<{ samples: number; maxGap: number }> {
  return new Promise((resolve) => {
    const gaps: number[] = []
    let last = performance.now()
    let samples = 0
    const end = last + ms
    const tick = (now: number) => {
      samples += 1
      gaps.push(now - last)
      last = now
      if (now < end) requestAnimationFrame(tick)
      else {
        resolve({
          samples,
          maxGap: gaps.length ? Math.max(...gaps) : 0,
        })
      }
    }
    requestAnimationFrame(tick)
  })
}

function latestPagePerfSummary(): {
  inputDelay?: number
  totalMs?: number
  longtaskMax?: number
} {
  const w = window as Window & {
    __sepzokPagePerf?: {
      last?: {
        totalMs?: number
        inputDelay?: number
        longtasks?: { ms: number }[]
      }
      ring?: {
        totalMs?: number
        inputDelay?: number
        longtasks?: { ms: number }[]
      }[]
    }
  }
  const row = w.__sepzokPagePerf?.last ?? w.__sepzokPagePerf?.ring?.at(-1)
  if (!row) return {}
  const longtasks = row.longtasks || []
  return {
    inputDelay: row.inputDelay,
    totalMs: row.totalMs,
    longtaskMax: longtasks.reduce((m, t) => Math.max(m, t.ms || 0), 0),
  }
}

export type HostNavJankHop = {
  id: string
  wallMs: number | null
  inputDelay?: number
  totalMs?: number
  longtaskMax?: number
  rafMaxGap?: number
  listApps: number
  parkedDelta: Record<string, number>
  settingsBodyEmptied?: boolean
  error?: string
}

async function timeHop(
  id: string,
  act: () => boolean | void,
  ready: () => boolean,
  opts?: { rafMs?: number; frames?: number; readyEdge?: boolean },
): Promise<HostNavJankHop> {
  beginHostWorkWindow()
  resetParkedHostRenderCounts()
  const parkedBefore = readParkedHostRenderCounts()
  // list_apps is recorded on the load trace, not hostWork.
  const loadWall0 = Date.now()
  // Require a not-ready → ready edge so best-of-2 cannot score a hop that
  // was already satisfied before the click. Opt out for timed windows
  // (studio-send) where ready is "sample elapsed".
  const useEdge = opts?.readyEdge !== false
  let sawNotReady = !useEdge || !ready()
  const t0 = performance.now()
  try {
    act()
  } catch (err) {
    return {
      id,
      wallMs: null,
      listApps: 0,
      parkedDelta: {},
      error: err instanceof Error ? err.message : String(err),
    }
  }
  const rafP =
    opts?.rafMs && opts.rafMs > 0
      ? sampleRafMaxGap(opts.rafMs)
      : Promise.resolve(null)
  const ok = await waitUntil(() => {
    if (!ready()) {
      sawNotReady = true
      return false
    }
    return sawNotReady
  }, opts?.frames ?? 120)
  const wallMs = performance.now() - t0
  const raf = await rafP
  // refreshApps is async — wait for list_apps to land on the load trace.
  await waitFrames(24)
  const listApps = getHostLoadTrace().filter(
    (s) => s.name === 'list_apps' && s.wall >= loadWall0,
  ).length
  const parkedAfter = readParkedHostRenderCounts()
  const perf = latestPagePerfSummary()
  return {
    id,
    wallMs: ok ? Math.round(wallMs) : null,
    inputDelay: perf.inputDelay,
    totalMs: perf.totalMs,
    longtaskMax: perf.longtaskMax,
    rafMaxGap: raf ? Math.round(raf.maxGap) : undefined,
    listApps,
    parkedDelta: parkedHostRenderDelta(parkedBefore, parkedAfter),
    error: ok ? undefined : 'ready_timeout',
  }
}

/**
 * Warm launcher pages then measure dock hops, settings subpage, studio open,
 * and a composer send window — for emu:host-nav-jank before/after.
 */
export async function hostProbeMeasureHostNavJank(): Promise<{
  ok: boolean
  hops: HostNavJankHop[]
  catalogNav?: CatalogScaleNavSample
  error?: string
}> {
  const hops: HostNavJankHop[] = []
  if (typeof document === 'undefined') {
    return { ok: false, hops, error: 'no_document' }
  }

  hostProbeEnterHome()
  if (!(await waitUntil(dockVisible, 120))) {
    return { ok: false, hops, error: 'dock_not_ready' }
  }
  await waitFrames(4)

  // Large catalog makes remount-vs-keep-mount / parked reconcile cost visible.
  try {
    // Light seed — enough chats for studio hop; heavy n thrashes 1.5GB AVD.
    await hostProbeSeedCatalog(40)
  } catch {
    /* optional — continue with whatever is installed */
  }
  await waitFrames(8)

  // Discover, library, and settings are on the home dock (already visible).

  const warmTargets: { guide: string; kind: 'library' | 'discover' | 'settings' }[] =
    [
      { guide: 'library-tab', kind: 'library' },
      { guide: 'discover-tab', kind: 'discover' },
      { guide: 'settings-tab', kind: 'settings' },
    ]
  for (const row of warmTargets) {
    clickGuide(row.guide)
    await waitUntil(() => launcherSurfaceReady(row.kind), 90)
    hostProbeGoHome()
    await waitUntil(dockVisible, 90)
    await waitUntil(() => !launcherSurfaceReady('library'), 90)
    await waitFrames(2)
  }

  for (const row of warmTargets) {
    hops.push(
      await timeHop(
        `${row.kind}-enter`,
        () => clickGuide(row.guide),
        () => launcherSurfaceReady(row.kind),
        { rafMs: 400 },
      ),
    )
    hops.push(
      await timeHop(
        `${row.kind}-leave`,
        () => {
          // Must hit App.goHome (refreshApps / dirty skip), not history replace.
          const w = window as Window & { __sepzokGoHome?: () => void }
          if (typeof w.__sepzokGoHome === 'function') {
            w.__sepzokGoHome()
            return
          }
          if (pageBackVisible()) clickPageBack()
          else hostProbeGoHome()
        },
        () => dockVisible() && !launcherSurfaceReady('library'),
        { rafMs: 400, frames: 180 },
      ),
    )
    await waitFrames(2)
  }

  clickGuide('settings-tab')
  await waitUntil(() => launcherSurfaceReady('settings'), 90)
  await waitFrames(2)
  let settingsBodyEmptied = false
  let settingsBodyObserver: MutationObserver | null = null
  hops.push(
    await timeHop(
      'settings-subpage',
      () => {
        settingsBodyObserver = new MutationObserver(() => {
          const body = document.querySelector(
            '.settings-subpage-body, .settings-page-immersed .settings-subpage',
          )
          if (body && body.childElementCount === 0) settingsBodyEmptied = true
        })
        const root = document.querySelector('.settings-page')
        if (root) {
          settingsBodyObserver.observe(root, { childList: true, subtree: true })
        }
        const row = Array.from(
          document.querySelectorAll(
            '.settings-page button, .settings-page .settings-nav-row, .settings-page [role="button"]',
          ),
        ).find((el) => {
          const t = (el.textContent || '').trim()
          return (
            t.includes('个性化') ||
            t.toLowerCase().includes('personal') ||
            t.includes('外观') ||
            t.includes('账号') ||
            t.toLowerCase().includes('account')
          )
        }) as HTMLElement | undefined
        if (!row) throw new Error('no_settings_nav_row')
        row.click()
      },
      () =>
        Boolean(
          document.querySelector(
            '.settings-page-immersed, .settings-subpage-title, .settings-subpage .page-back',
          ),
        ),
      { rafMs: 400 },
    ),
  )
  settingsBodyObserver?.disconnect()
  hops[hops.length - 1] = {
    ...hops[hops.length - 1],
    settingsBodyEmptied,
  }
  hostProbeGoHome()
  await waitUntil(dockVisible, 90)

  const openChats = hostProbeOpenChatsSurface()
  if (!openChats.ok) {
    return { ok: false, hops, error: openChats.error || 'open_chats_failed' }
  }
  if (!(await waitUntil(chatsListReady, 120))) {
    return { ok: false, hops, error: 'chats_not_ready' }
  }
  await waitFrames(2)
  const chatRow = document.querySelector(
    '[data-virtual-host-list] .virtual-host-list-row .host-row-main, [data-virtual-host-list] .virtual-host-list-row button',
  ) as HTMLElement | null
  if (!chatRow) {
    return { ok: false, hops, error: 'no_chat_row' }
  }
  // Warm studio once so the timed hop is keep-alive switch cost.
  chatRow.click()
  await waitUntil(studioChromeReady, 150)
  leaveStudioViaHostBack()
  await waitUntil(() => chatsListReady() && !studioChromeReady(), 150)
  await waitFrames(4)
  const chatRow2 = document.querySelector(
    '[data-virtual-host-list] .virtual-host-list-row .host-row-main, [data-virtual-host-list] .virtual-host-list-row button',
  ) as HTMLElement | null
  if (!chatRow2) {
    return { ok: false, hops, error: 'no_chat_row_after_warm' }
  }
  hops.push(
    await timeHop(
      'chats-to-studio',
      () => {
        chatRow2.click()
      },
      studioChromeReady,
      { rafMs: 400, frames: 150 },
    ),
  )

  const reveal = document.querySelector(
    '[data-testid="create-composer-reveal"]',
  ) as HTMLElement | null
  reveal?.click()
  await waitFrames(4)
  const composer = document.querySelector(
    '.studio-session-host[data-studio-root] textarea, .studio-composer textarea, .studio-create-sheet textarea, textarea.studio-composer-input',
  ) as HTMLTextAreaElement | null
  if (composer) {
    hops.push(
      await timeHop(
        'studio-send',
        () => {
          composer.focus()
          const proto = Object.getOwnPropertyDescriptor(
            HTMLTextAreaElement.prototype,
            'value',
          )
          proto?.set?.call(composer, 'a')
          composer.dispatchEvent(new Event('input', { bubbles: true }))
          const send = document.querySelector(
            '[data-testid="create-composer-send"], .studio-composer-send, button[type="submit"]',
          ) as HTMLElement | null
          send?.click()
        },
        () => true,
        { rafMs: 800, frames: 8, readyEdge: false },
      ),
    )
  } else {
    hops.push({
      id: 'studio-send',
      wallMs: null,
      listApps: 0,
      parkedDelta: {},
      error: 'no_composer',
    })
  }

  leaveStudioViaHostBack()
  await waitUntil(() => chatsListReady() && !studioChromeReady(), 150)
  hostProbeEnterHome()
  await waitUntil(homeSurfaceReady, 120)

  let catalogNav: CatalogScaleNavSample | undefined
  const nav = await hostProbeMeasureCatalogNav()
  if (nav.ok) catalogNav = nav.nav

  const critical = hops.filter((h) => h.id !== 'studio-send')
  const failed = critical.some((h) => h.error || h.wallMs == null)
  return {
    ok: !failed,
    hops,
    catalogNav,
    error: failed ? 'hop_failed' : undefined,
  }
}

/**
 * Drive home ↔ chats ↔ studio and time first paint with wall clock.
 * pagePerf frame2 is used as a floor when present; studio often lacks it.
 */
export async function hostProbeMeasureCatalogNav(): Promise<{
  ok: boolean
  nav: CatalogScaleNavSample
  error?: string
}> {
  const empty: CatalogScaleNavSample = {
    homeToChatsMs: null,
    chatsToStudioMs: null,
    studioToChatsMs: null,
    chatsToHomeMs: null,
  }
  if (typeof document === 'undefined') {
    return { ok: false, nav: empty, error: 'no_document' }
  }

  hostProbeEnterHome()
  await waitUntil(homeSurfaceReady, 90)
  await waitFrames(6)

  const open = hostProbeOpenChatsSurface()
  if (!open.ok) {
    return { ok: false, nav: empty, error: open.error || 'open_chats_failed' }
  }
  if (!(await waitUntil(chatsListReady, 120))) {
    return { ok: false, nav: empty, error: 'chats_not_ready' }
  }
  await waitFrames(2)

  const row = document.querySelector(
    '[data-virtual-host-list] .virtual-host-list-row .host-row-main, [data-virtual-host-list] .virtual-host-list-row button',
  ) as HTMLElement | null
  if (!row) {
    return {
      ok: false,
      nav: empty,
      error: 'no_chat_row',
    }
  }

  // Warm one studio round-trip (discarded) so measured hops reflect switch
  // cost with kept-alive list + parked home, not cold first mount.
  row.click()
  if (!(await waitUntil(studioChromeReady, 150))) {
    return { ok: false, nav: empty, error: 'studio_warm_failed' }
  }
  leaveStudioViaHostBack()
  if (
    !(await waitUntil(
      () => chatsListReady() && !studioChromeReady(),
      150,
    ))
  ) {
    return { ok: false, nav: empty, error: 'studio_warm_back_failed' }
  }
  hostProbeEnterHome()
  if (!(await waitUntil(homeSurfaceReady, 120))) {
    return { ok: false, nav: empty, error: 'home_warm_failed' }
  }
  // Parked studio keep-alive keeps [data-studio-body] mounted — do not wait
  // for unmount (would hang as studio_release_timeout). Settle a few frames
  // so park setState is not inside the timed home↔chats hop.
  await waitFrames(6)

  const tHomeToChats = nowPerf()
  const open2 = hostProbeOpenChatsSurface()
  if (!open2.ok) {
    return { ok: false, nav: empty, error: open2.error || 'open_chats_failed' }
  }
  if (!(await waitUntil(chatsListReady, 120))) {
    return { ok: false, nav: empty, error: 'chats_not_ready' }
  }
  await waitFrames(2)
  const homeToChatsMs = nowPerf() - tHomeToChats

  const row2 = document.querySelector(
    '[data-virtual-host-list] .virtual-host-list-row .host-row-main, [data-virtual-host-list] .virtual-host-list-row button',
  ) as HTMLElement | null
  if (!row2) {
    return {
      ok: false,
      nav: { ...empty, homeToChatsMs },
      error: 'no_chat_row',
    }
  }

  const tChatsToStudio = nowPerf()
  row2.click()
  if (!(await waitUntil(studioChromeReady, 150))) {
    return {
      ok: false,
      nav: { ...empty, homeToChatsMs },
      error: 'studio_not_ready',
    }
  }
  await waitFrames(2)
  const chatsToStudioMs = nowPerf() - tChatsToStudio

  const tStudioToChats = nowPerf()
  leaveStudioViaHostBack()
  if (
    !(await waitUntil(
      () => chatsListReady() && !studioChromeReady(),
      150,
    ))
  ) {
    return {
      ok: false,
      nav: { homeToChatsMs, chatsToStudioMs, studioToChatsMs: null, chatsToHomeMs: null },
      error: 'studio_back_chats_failed',
    }
  }
  await waitFrames(2)
  const studioToChatsMs = nowPerf() - tStudioToChats

  // Keep-alive body stays mounted while parked — settle before chats→home.
  await waitFrames(4)

  const tChatsToHome = nowPerf()
  hostProbeEnterHome()
  if (!(await waitUntil(homeSurfaceReady, 120))) {
    return {
      ok: false,
      nav: {
        homeToChatsMs,
        chatsToStudioMs,
        studioToChatsMs,
        chatsToHomeMs: null,
      },
      error: 'chats_to_home_failed',
    }
  }
  await waitFrames(2)
  const chatsToHomeMs = nowPerf() - tChatsToHome

  // Prefer wall clock; enrich with pagePerf frame2 when smaller (same hop).
  const fromRing = summarizeCatalogScaleNav(
    (() => {
      try {
        const ring = (
          window as Window & { __sepzokPagePerf?: { ring?: unknown } }
        ).__sepzokPagePerf?.ring
        return Array.isArray(ring)
          ? (ring as {
              from?: string
              to?: string
              totalMs?: number
              marks?: Record<string, number>
            }[])
          : []
      } catch {
        return []
      }
    })(),
  )
  const pick = (wall: number, ringMs: number | null) =>
    ringMs != null && ringMs > 0 && ringMs < wall ? ringMs : wall

  const nav: CatalogScaleNavSample = {
    homeToChatsMs: pick(homeToChatsMs, fromRing.homeToChatsMs),
    chatsToStudioMs: pick(chatsToStudioMs, fromRing.chatsToStudioMs),
    studioToChatsMs: pick(studioToChatsMs, fromRing.studioToChatsMs),
    chatsToHomeMs: pick(chatsToHomeMs, fromRing.chatsToHomeMs),
  }
  return { ok: true, nav }
}
