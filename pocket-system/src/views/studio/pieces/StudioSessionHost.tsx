import { memo, useLayoutEffect, useState, type ReactNode } from 'react'
import { useHostPagePerfMount } from '../../../hooks/useHostPagePerfMount.ts'
import { noteParkedHostRender } from '../../../lib/hostParkedRender.ts'
import type { StudioSurfacePhase } from '../../../lib/studio/studioSurfaceTransition.ts'
import {
  studioSurfaceDisplayParkMode,
  studioSurfaceMotionModifiers,
  studioSurfaceShowBootCover,
  studioSurfaceVisualForeground,
} from '../../../lib/studio/studioSurfaceTransition.ts'
import type { StudioHostParkMode } from '../../../lib/studio/studioMount.ts'

export type StudioSessionHostProps = {
  parkMode: StudioHostParkMode
  isForeground: boolean
  appId: string
  motionPhase: StudioSurfacePhase
  exitAppId: string | null
  activeAppId: string | null
  onMotionAnimationEnd?: (
    appId: string,
    event: {
      animationName?: string
      target?: EventTarget | null
      currentTarget?: EventTarget | null
    },
  ) => void
  /** Shown on the first-paint boot sheet before the heavy studio body mounts. */
  bootLabel?: string
  children: ReactNode
}

type BodyPhase = 'boot' | 'body' | 'empty'

function studioSessionHostEqual(
  prev: StudioSessionHostProps,
  next: StudioSessionHostProps,
): boolean {
  if (prev.isForeground !== next.isForeground) return false
  if (prev.parkMode !== next.parkMode) return false
  if (prev.appId !== next.appId) return false
  if (prev.motionPhase !== next.motionPhase) return false
  if (prev.exitAppId !== next.exitAppId) return false
  if (prev.activeAppId !== next.activeAppId) return false
  if (prev.bootLabel !== next.bootLabel) return false
  if (prev.onMotionAnimationEnd !== next.onMotionAnimationEnd) return false
  // Parked (and not mid-exit): skip App-root churn; children identity changes every parent render.
  if (
    !studioSurfaceVisualForeground({
      isForeground: next.isForeground,
      phase: next.motionPhase,
      appId: next.appId,
      exitAppId: next.exitAppId,
    })
  ) {
    return true
  }
  return prev.children === next.children
}

export const StudioSessionHost = memo(function StudioSessionHost({
  parkMode,
  isForeground,
  appId,
  motionPhase,
  exitAppId,
  activeAppId,
  onMotionAnimationEnd,
  bootLabel,
  children,
}: StudioSessionHostProps) {
  const visualForeground = studioSurfaceVisualForeground({
    isForeground,
    phase: motionPhase,
    appId,
    exitAppId,
  })
  const displayParkMode = studioSurfaceDisplayParkMode({
    parkMode,
    phase: motionPhase,
    appId,
    exitAppId,
  })
  const motionClass = studioSurfaceMotionModifiers({
    phase: motionPhase,
    appId,
    activeAppId,
    exitAppId,
  })

  // Cold / idle re-enter: boot while is-entering, then body after enter
  // (AppStudioView is too heavy to mount mid-slide). Live offscreen keeps body;
  // idle park empties so real devices do not OOM into HostRetryScreen.
  const [phase, setPhase] = useState<BodyPhase>(
    visualForeground ? 'boot' : 'empty',
  )
  useLayoutEffect(() => {
    if (!visualForeground) noteParkedHostRender('studio-parked')
  })

  // Only the logical foreground session owns pagePerf commit/paint/frame2.
  useHostPagePerfMount({
    view: 'studio',
    role: isForeground ? 'center' : 'peek',
  })

  useLayoutEffect(() => {
    let id1 = 0
    let id2 = 0
    const raf =
      typeof requestAnimationFrame === 'function'
        ? requestAnimationFrame
        : (fn: FrameRequestCallback) =>
            window.setTimeout(() => fn(0), 0) as unknown as number
    const cancel =
      typeof cancelAnimationFrame === 'function'
        ? cancelAnimationFrame
        : (id: number) => window.clearTimeout(id)

    if (isForeground) {
      if (motionPhase === 'entering') {
        // Live offscreen keep-alive may already have body; idle always boots.
        // Never mount a cold AppStudioView mid-slide (janks / OOM on device).
        setPhase((prev) => (prev === 'body' ? 'body' : 'boot'))
      } else {
        setPhase((prev) => (prev === 'body' ? prev : 'boot'))
        id1 = raf(() => {
          id2 = raf(() => setPhase('body'))
        })
      }
    } else if (motionPhase === 'exiting' && exitAppId === appId) {
      // Keep body for exit animation; do not empty yet.
      setPhase((prev) => (prev === 'empty' ? 'body' : prev))
    } else if (parkMode === 'offscreen') {
      // Live agent only: keep body offscreen. Idle parked must empty — holding
      // AppStudioView while hidden OOMs real phones into BootErrorBoundary
      // HostRetryScreen「页面打开失败」(users paraphrase as 打不开网页) until Retry.
      setPhase((prev) => (prev === 'empty' ? 'empty' : 'body'))
    } else {
      id1 = raf(() => {
        id2 = raf(() => setPhase('empty'))
      })
    }
    return () => {
      cancel(id1)
      if (id2) cancel(id2)
    }
  }, [isForeground, motionPhase, exitAppId, appId, parkMode])

  const showBoot = studioSurfaceShowBootCover({
    isForeground,
    bodyPhase: phase,
    motionPhase,
  })
  // Preparing under enter stays inert — sessionActive also false until entered.
  const hostInert = !isForeground || motionPhase === 'entering'

  return (
    <div
      className={['studio-session-host', motionClass].filter(Boolean).join(' ')}
      data-park-mode={displayParkMode}
      data-app-id={appId}
      data-studio-root={isForeground ? '' : undefined}
      hidden={displayParkMode === 'none' ? true : undefined}
      inert={hostInert ? true : undefined}
      onAnimationEnd={(event) => onMotionAnimationEnd?.(appId, event)}
    >
      {showBoot ? (
        <div
          className="studio-create-sheet studio-create-sheet--boot"
          data-studio-boot=""
          aria-busy="true"
        >
          <div className="studio-create-sheet-head">
            <div className="studio-create-sheet-head-row">
              <span className="studio-create-sheet-boot-title">
                {bootLabel || ''}
              </span>
            </div>
          </div>
          <div className="studio-create-sheet-body" />
        </div>
      ) : null}
      {phase === 'body' ? (
        <div data-studio-body="" className="studio-session-body">
          {children}
        </div>
      ) : null}
    </div>
  )
}, studioSessionHostEqual)
