/**
 * Studio surface enter/exit motion (view ↔ studio).
 * Session park/offscreen stays separate; motion only delays hide until exit ends.
 */

export type StudioSurfacePhase = 'idle' | 'entering' | 'entered' | 'exiting'

/** Matches CSS --studio-surface-ms; overlaps StudioSessionHost boot → body. */
export const STUDIO_SURFACE_TRANSITION_MS = 240

export type StudioSurfaceTransitionIntent =
  | { type: 'none' }
  | { type: 'enter'; appId: string }
  | { type: 'exit'; appId: string }
  | { type: 'swap'; fromAppId: string; toAppId: string }

export function studioSurfaceTransitionIntent(input: {
  prevView: string
  nextView: string
  prevAppId: string | null
  nextAppId: string | null
}): StudioSurfaceTransitionIntent {
  const wasStudio = input.prevView === 'studio'
  const isStudio = input.nextView === 'studio'
  if (!wasStudio && isStudio && input.nextAppId) {
    return { type: 'enter', appId: input.nextAppId }
  }
  if (wasStudio && !isStudio && input.prevAppId) {
    return { type: 'exit', appId: input.prevAppId }
  }
  if (
    wasStudio &&
    isStudio &&
    input.prevAppId &&
    input.nextAppId &&
    input.prevAppId !== input.nextAppId
  ) {
    return {
      type: 'swap',
      fromAppId: input.prevAppId,
      toAppId: input.nextAppId,
    }
  }
  return { type: 'none' }
}

/** Modifier only; base `studio-session-host` stays in JSX. */
export function studioSurfaceMotionModifiers(input: {
  phase: StudioSurfacePhase
  appId: string
  activeAppId: string | null
  exitAppId: string | null
}): string {
  if (input.phase === 'entering' && input.activeAppId === input.appId) {
    return 'is-entering'
  }
  if (input.phase === 'exiting' && input.exitAppId === input.appId) {
    return 'is-exiting'
  }
  return ''
}

/** Keep the leaving session painted until exit motion ends. */
export function studioSurfaceVisualForeground(input: {
  isForeground: boolean
  phase: StudioSurfacePhase
  appId: string
  exitAppId: string | null
}): boolean {
  if (input.isForeground) return true
  return input.phase === 'exiting' && input.exitAppId === input.appId
}

/**
 * Foreground studio may mount the heavy body under `is-entering`, but Agent /
 * probe / orientation stay off until enter ends — same gate as settings
 * `paneActive` during enterSheetPainted.
 */
export function studioSurfaceSessionActive(input: {
  isForeground: boolean
  phase: StudioSurfacePhase
}): boolean {
  return input.isForeground && input.phase !== 'entering'
}

/**
 * Boot chrome only while the heavy body is not mounted yet.
 * Live offscreen may already have body — do not cover it during is-entering.
 */
export function studioSurfaceShowBootCover(input: {
  isForeground: boolean
  bodyPhase: 'boot' | 'body' | 'empty'
  motionPhase: StudioSurfacePhase
}): boolean {
  void input.motionPhase
  if (!input.isForeground) return false
  return input.bodyPhase === 'boot'
}

/**
 * Park mode for DOM: while exiting, keep foreground layout (not hidden/offscreen).
 * Swap-from sessions skip exit motion and park immediately.
 */
export function studioSurfaceDisplayParkMode(input: {
  parkMode: 'foreground' | 'offscreen' | 'none'
  phase: StudioSurfacePhase
  appId: string
  exitAppId: string | null
}): 'foreground' | 'offscreen' | 'none' {
  if (input.phase === 'exiting' && input.exitAppId === input.appId) {
    return 'foreground'
  }
  return input.parkMode
}

export function studioSurfaceTransitionFallbackMs(
  prefersReducedMotion: boolean,
): number {
  if (prefersReducedMotion) return 16
  // Above nominal duration so main-thread jank cannot strip is-entering early.
  return STUDIO_SURFACE_TRANSITION_MS * 2 + 80
}
