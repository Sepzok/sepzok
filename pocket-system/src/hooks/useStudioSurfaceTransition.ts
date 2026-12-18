import { useCallback, useEffect, useRef, useState } from 'react'
import { markHostPagePerf } from '../lib/diagnostics/hostPagePerf.ts'
import {
  studioSurfaceTransitionFallbackMs,
  studioSurfaceTransitionIntent,
  type StudioSurfacePhase,
} from '../lib/studio/studioSurfaceTransition.ts'
import type { AppView } from '../types.ts'

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false
  }
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches
  } catch {
    return false
  }
}

/**
 * Enter/exit classes for the studio surface when AppView crosses studio.
 * Phase updates sync during render so exit does not flash park/hidden first.
 */
export function useStudioSurfaceTransition(
  view: AppView,
  activeId: string | null,
): {
  phase: StudioSurfacePhase
  exitAppId: string | null
  activeAppId: string | null
  onSurfaceAnimationEnd: (
    appId: string,
    event: {
      animationName?: string
      target?: EventTarget | null
      currentTarget?: EventTarget | null
    },
  ) => void
} {
  const [phase, setPhase] = useState<StudioSurfacePhase>(() =>
    view === 'studio' && activeId ? 'entered' : 'idle',
  )
  const [exitAppId, setExitAppId] = useState<string | null>(null)
  const prevViewRef = useRef(view)
  const prevAppIdRef = useRef(activeId)
  const phaseRef = useRef(phase)
  phaseRef.current = phase
  const exitAppIdRef = useRef(exitAppId)
  exitAppIdRef.current = exitAppId
  const fallbackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const armedForRef = useRef<string>('')

  const clearFallback = useCallback(() => {
    if (fallbackTimerRef.current != null) {
      clearTimeout(fallbackTimerRef.current)
      fallbackTimerRef.current = null
    }
  }, [])

  if (prevViewRef.current !== view || prevAppIdRef.current !== activeId) {
    const intent = studioSurfaceTransitionIntent({
      prevView: prevViewRef.current,
      nextView: view,
      prevAppId: prevAppIdRef.current,
      nextAppId: activeId,
    })
    prevViewRef.current = view
    prevAppIdRef.current = activeId
    if (intent.type === 'enter') {
      setExitAppId(null)
      setPhase('entering')
    } else if (intent.type === 'exit') {
      setExitAppId(intent.appId)
      setPhase('exiting')
    } else if (intent.type === 'swap') {
      // New session enters; old parks without exit motion (avoid stacked overlays).
      setExitAppId(null)
      setPhase('entering')
    }
  }

  useEffect(() => {
    if (phase !== 'entering' && phase !== 'exiting') return
    const key = `${phase}:${exitAppId ?? activeId ?? ''}`
    if (armedForRef.current === key) return
    armedForRef.current = key
    clearFallback()
    markHostPagePerf('transition_start', {
      surface: 'studio',
      phase,
      appId: exitAppId ?? activeId,
    })
    const ms = studioSurfaceTransitionFallbackMs(prefersReducedMotion())
    fallbackTimerRef.current = setTimeout(() => {
      fallbackTimerRef.current = null
      if (phaseRef.current === 'entering') {
        setPhase('entered')
        markHostPagePerf('transition_end', {
          surface: 'studio',
          phase: 'entered',
        })
        return
      }
      if (phaseRef.current === 'exiting') {
        setPhase('idle')
        setExitAppId(null)
        markHostPagePerf('transition_end', {
          surface: 'studio',
          phase: 'idle',
        })
      }
    }, ms)
    return () => clearFallback()
  }, [phase, exitAppId, activeId, clearFallback])

  useEffect(() => () => clearFallback(), [clearFallback])

  const onSurfaceAnimationEnd = useCallback(
    (
      appId: string,
      event: {
        animationName?: string
        target?: EventTarget | null
        currentTarget?: EventTarget | null
      },
    ) => {
      if (
        event.target != null &&
        event.currentTarget != null &&
        event.target !== event.currentTarget
      ) {
        return
      }
      const name = event.animationName || ''
      if (
        phaseRef.current === 'entering' &&
        prevAppIdRef.current === appId
      ) {
        if (name && !name.includes('studio-surface-enter')) return
        clearFallback()
        armedForRef.current = ''
        setPhase('entered')
        markHostPagePerf('transition_end', {
          surface: 'studio',
          phase: 'entered',
          appId,
        })
        return
      }
      if (phaseRef.current === 'exiting' && exitAppIdRef.current === appId) {
        if (name && !name.includes('studio-surface-exit')) return
        clearFallback()
        armedForRef.current = ''
        setPhase('idle')
        setExitAppId(null)
        markHostPagePerf('transition_end', {
          surface: 'studio',
          phase: 'idle',
          appId,
        })
      }
    },
    [clearFallback],
  )

  return {
    phase,
    exitAppId,
    activeAppId: view === 'studio' ? activeId : null,
    onSurfaceAnimationEnd,
  }
}
