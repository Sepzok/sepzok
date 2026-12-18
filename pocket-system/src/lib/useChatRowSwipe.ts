import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import { eatFollowingClick } from './eatFollowingClick.ts'
import {
  CHAT_SWIPE_ACTION_WIDTH,
  classifyChatSwipeAxis,
  clampChatSwipeX,
  snapChatSwipeOpen,
  type ChatSwipeAxis,
} from './library/chatListGesture.ts'

type SwipeHandlers = {
  offset: number
  dragging: boolean
  onPointerDown: (event: ReactPointerEvent<HTMLElement>) => void
  onPointerMove: (event: ReactPointerEvent<HTMLElement>) => ChatSwipeAxis
  onPointerUp: (event: ReactPointerEvent<HTMLElement>) => void
  onPointerCancel: (event: ReactPointerEvent<HTMLElement>) => void
}

export function useChatRowSwipe(
  enabled: boolean,
  open: boolean,
  onOpenChange: (open: boolean) => void,
): SwipeHandlers {
  const [offset, setOffset] = useState(0)
  const [dragging, setDragging] = useState(false)
  const offsetRef = useRef(0)
  const drag = useRef<{
    pointerId: number | null
    startX: number
    startY: number
    origin: number
    axis: ChatSwipeAxis
    stopTouch?: () => void
  }>({
    pointerId: null,
    startX: 0,
    startY: 0,
    origin: 0,
    axis: 'none',
  })

  const writeOffset = (next: number) => {
    offsetRef.current = next
    setOffset(next)
  }

  useEffect(() => {
    if (!enabled) {
      writeOffset(0)
      return
    }
    if (drag.current.pointerId != null) return
    writeOffset(open ? -CHAT_SWIPE_ACTION_WIDTH : 0)
  }, [enabled, open])

  useEffect(() => () => drag.current.stopTouch?.(), [])

  const finish = (
    target: HTMLElement,
    pointerId: number | null,
    swiped: boolean,
  ) => {
    drag.current.stopTouch?.()
    drag.current.stopTouch = undefined
    if (pointerId != null && target.hasPointerCapture?.(pointerId)) {
      target.releasePointerCapture(pointerId)
    }
    const nextOpen = snapChatSwipeOpen(offsetRef.current)
    writeOffset(nextOpen ? -CHAT_SWIPE_ACTION_WIDTH : 0)
    drag.current.pointerId = null
    drag.current.axis = 'none'
    setDragging(false)
    if (nextOpen !== open) onOpenChange(nextOpen)
    if (swiped) eatFollowingClick(undefined, target)
  }

  return {
    offset,
    dragging,
    onPointerDown: (event) => {
      if (!enabled || event.pointerType === 'mouse' && event.button !== 0) return
      drag.current.stopTouch?.()
      const target = event.currentTarget
      const onTouchMove = (touchEvent: TouchEvent) => {
        if (drag.current.axis === 'x') touchEvent.preventDefault()
      }
      target.addEventListener('touchmove', onTouchMove, { passive: false })
      drag.current = {
        pointerId: event.pointerId,
        startX: event.clientX,
        startY: event.clientY,
        origin: open ? -CHAT_SWIPE_ACTION_WIDTH : 0,
        axis: 'none',
        stopTouch: () => target.removeEventListener('touchmove', onTouchMove),
      }
      offsetRef.current = drag.current.origin
    },
    onPointerMove: (event) => {
      if (!enabled || drag.current.pointerId !== event.pointerId) return 'none'
      const dx = event.clientX - drag.current.startX
      const dy = event.clientY - drag.current.startY
      if (drag.current.axis === 'none') {
        drag.current.axis = classifyChatSwipeAxis(dx, dy)
        if (drag.current.axis !== 'x') return drag.current.axis
        event.currentTarget.setPointerCapture?.(event.pointerId)
        setDragging(true)
      }
      if (drag.current.axis !== 'x') return drag.current.axis
      event.preventDefault()
      writeOffset(clampChatSwipeX(drag.current.origin + dx))
      return 'x'
    },
    onPointerUp: (event) => {
      if (!enabled || drag.current.pointerId !== event.pointerId) return
      finish(event.currentTarget, event.pointerId, drag.current.axis === 'x')
    },
    onPointerCancel: (event) => {
      if (!enabled || drag.current.pointerId !== event.pointerId) return
      finish(event.currentTarget, event.pointerId, drag.current.axis === 'x')
    },
  }
}
