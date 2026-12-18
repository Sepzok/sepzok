import { useEffect, useState } from 'react'
import {
  afterHostPaint,
  isHostFirstPaintPending,
  subscribeHostUiLane,
} from '../lib/hostUiLane.ts'

/** True after chrome's first paint, then one frame — not on the boot commit. */
export function useAfterHostPaint(key: unknown): boolean {
  const [paintedKey, setPaintedKey] = useState<unknown>(null)
  useEffect(() => {
    let cancelled = false
    let unsub: (() => void) | undefined
    const start = () => {
      afterHostPaint(() => {
        if (!cancelled) setPaintedKey(key)
      }, 'hook_paint')
    }
    if (isHostFirstPaintPending()) {
      unsub = subscribeHostUiLane(() => {
        if (isHostFirstPaintPending()) return
        unsub?.()
        unsub = undefined
        start()
      })
      return () => {
        cancelled = true
        unsub?.()
      }
    }
    start()
    return () => {
      cancelled = true
    }
  }, [key])
  return paintedKey === key
}
