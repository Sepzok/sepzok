import { useCallback, useRef, useState } from 'react'
import { tryHostTapHaptic } from './hostTapHaptic.ts'
import { useLongPress, type UseLongPressOptions } from './useLongPress.ts'

type PressEvent = {
  preventDefault?: () => void
  currentTarget?: EventTarget | null
  clientX?: number
  clientY?: number
  pointerId?: number
  pointerType?: string
}

export type AppIconPressGestureHandlers = {
  onClick: () => void
  onContextMenu: (event: PressEvent) => void
  onPointerDown: (event?: PressEvent) => void
  onPointerMove: (event: PressEvent) => void
  onPointerUp: (event?: PressEvent) => void
  onPointerLeave: () => void
  onPointerCancel: (event?: PressEvent) => void
  pressVisualClass: string
}

/**
 * Tap opens / long-press edits — shared by home grid, library grid, dock, and search rows.
 */
export function useAppIconPressGesture(input: {
  enabled: boolean
  onTap: () => void
  onLongPress: () => void
  longPressOptions?: UseLongPressOptions
}): AppIconPressGestureHandlers {
  const [arming, setArming] = useState(false)
  const [firedVisual, setFiredVisual] = useState(false)
  const clearVisualRef = useRef<number | null>(null)

  const clearVisualTimer = () => {
    if (clearVisualRef.current != null) {
      window.clearTimeout(clearVisualRef.current)
      clearVisualRef.current = null
    }
  }

  const onTapRef = useRef(input.onTap)
  const onLongPressRef = useRef(input.onLongPress)
  onTapRef.current = input.onTap
  onLongPressRef.current = input.onLongPress

  const onLongPressFire = useCallback(() => {
    tryHostTapHaptic()
    setFiredVisual(true)
    clearVisualTimer()
    clearVisualRef.current = window.setTimeout(() => {
      setFiredVisual(false)
      clearVisualRef.current = null
    }, 180)
    onLongPressRef.current()
  }, [])

  const longPress = useLongPress(input.enabled, onLongPressFire, input.longPressOptions)

  const onClick = useCallback(() => {
    if (longPress.consume()) return
    onTapRef.current()
  }, [longPress])

  const onPointerDown = useCallback(
    (event?: PressEvent) => {
      setArming(true)
      longPress.onPointerDown(event)
    },
    [longPress],
  )

  const endPress = useCallback(() => {
    setArming(false)
    setFiredVisual(false)
    clearVisualTimer()
  }, [])

  const onPointerUp = useCallback(
    (event?: PressEvent) => {
      longPress.onPointerUp(event)
      endPress()
    },
    [endPress, longPress],
  )

  const onPointerLeave = useCallback(() => {
    longPress.onPointerLeave()
    endPress()
  }, [endPress, longPress])

  const onPointerCancel = useCallback(
    (event?: PressEvent) => {
      longPress.onPointerCancel(event)
      endPress()
    },
    [endPress, longPress],
  )

  const pressVisualClass = [
    arming ? 'is-icon-press-arming' : '',
    firedVisual ? 'is-icon-long-press-fired' : '',
  ]
    .filter(Boolean)
    .join(' ')

  return {
    onClick,
    onContextMenu: longPress.onContextMenu,
    onPointerDown,
    onPointerMove: longPress.onPointerMove,
    onPointerUp,
    onPointerLeave,
    onPointerCancel,
    pressVisualClass,
  }
}