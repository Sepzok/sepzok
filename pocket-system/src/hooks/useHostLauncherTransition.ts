import { useCallback, useEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { markHostPagePerf } from '../lib/diagnostics/hostPagePerf.ts'
import {
  asHostLauncherKind,
  hostLauncherTransitionFallbackMs,
  hostLauncherTransitionIntent,
  registerHostLauncherExitPrime,
  type HostLauncherKind,
  type HostLauncherPhase,
} from '../lib/hostLauncherTransition.ts'
import { loadHostUiMotion, subscribeHostUiMotion } from '../lib/hostUiMotion.ts'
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
 * Drive enter/exit classes for host launcher overlays from AppView changes.
 * Phase updates sync during render so exit does not flash `hidden` before paint.
 */
export function useHostLauncherTransition(view: AppView): {
  phase: HostLauncherPhase
  exitKind: HostLauncherKind | null
  activeKind: HostLauncherKind | null
  onOverlayAnimationEnd: (
    kind: HostLauncherKind,
    event: {
      animationName?: string
      target?: EventTarget | null
      currentTarget?: EventTarget | null
    },
  ) => void
} {
  const [phase, setPhase] = useState<HostLauncherPhase>(() =>
    asHostLauncherKind(view) ? 'entered' : 'idle',
  )
  const [exitKind, setExitKind] = useState<HostLauncherKind | null>(null)
  const prevViewRef = useRef(view)
  const phaseRef = useRef(phase)
  phaseRef.current = phase
  const exitKindRef = useRef(exitKind)
  exitKindRef.current = exitKind
  const fallbackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const armedForRef = useRef<string>('')
  const motionSpeedRef = useRef(loadHostUiMotion())

  useEffect(() => {
    motionSpeedRef.current = loadHostUiMotion()
    return subscribeHostUiMotion((speed) => {
      motionSpeedRef.current = speed
    })
  }, [])

  const clearFallback = useCallback(() => {
    if (fallbackTimerRef.current != null) {
      clearTimeout(fallbackTimerRef.current)
      fallbackTimerRef.current = null
    }
  }, [])

  const primeExit = useCallback((kind: HostLauncherKind) => {
    // Commit is-exiting before goHome's setView / catalog work so the leave
    // motion is not postponed by a long React commit.
    flushSync(() => {
      setExitKind(kind)
      setPhase('exiting')
    })
  }, [])

  useEffect(() => {
    registerHostLauncherExitPrime(primeExit)
    return () => registerHostLauncherExitPrime(null)
  }, [primeExit])

  if (prevViewRef.current !== view) {
    const intent = hostLauncherTransitionIntent(prevViewRef.current, view)
    prevViewRef.current = view
    if (intent.type === 'enter') {
      setExitKind(null)
      setPhase('entering')
    } else if (intent.type === 'exit') {
      // goHome may have primed exiting already — do not restart the animation.
      if (
        !(
          phaseRef.current === 'exiting' &&
          exitKindRef.current === intent.kind
        )
      ) {
        setExitKind(intent.kind)
        setPhase('exiting')
      }
    } else if (intent.type === 'swap') {
      // Keep the leaving overlay in exit motion while the new one enters —
      // clearing exitKind unmounted Discover mid-slide (center hitch).
      setExitKind(intent.from)
      setPhase('entering')
    }
  }

  useEffect(() => {
    if (phase !== 'entering' && phase !== 'exiting') return
    const key = `${phase}:${exitKind ?? asHostLauncherKind(view) ?? ''}`
    if (armedForRef.current === key) return
    armedForRef.current = key
    clearFallback()
    markHostPagePerf('transition_start', {
      phase,
      kind: exitKind ?? asHostLauncherKind(view),
    })
    const ms = hostLauncherTransitionFallbackMs(
      prefersReducedMotion(),
      motionSpeedRef.current,
    )
    fallbackTimerRef.current = setTimeout(() => {
      fallbackTimerRef.current = null
      if (phaseRef.current === 'entering') {
        setPhase('entered')
        setExitKind(null)
        markHostPagePerf('transition_end', { phase: 'entered' })
        return
      }
      if (phaseRef.current === 'exiting') {
        setPhase('idle')
        setExitKind(null)
        markHostPagePerf('transition_end', { phase: 'idle' })
      }
    }, ms)
    return () => clearFallback()
  }, [phase, exitKind, view, clearFallback])

  useEffect(() => () => clearFallback(), [clearFallback])

  const activeKind = asHostLauncherKind(view)

  const onOverlayAnimationEnd = useCallback(
    (
      kind: HostLauncherKind,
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
      if (phaseRef.current === 'entering' && asHostLauncherKind(prevViewRef.current) === kind) {
        if (name && !name.includes('host-launcher-enter')) return
        clearFallback()
        armedForRef.current = ''
        setPhase('entered')
        setExitKind(null)
        markHostPagePerf('transition_end', { phase: 'entered', kind })
        return
      }
      if (phaseRef.current === 'exiting' && exitKindRef.current === kind) {
        if (name && !name.includes('host-launcher-exit')) return
        clearFallback()
        armedForRef.current = ''
        setPhase('idle')
        setExitKind(null)
        markHostPagePerf('transition_end', { phase: 'idle', kind })
      }
    },
    [clearFallback],
  )

  return { phase, exitKind, activeKind, onOverlayAnimationEnd }
}
