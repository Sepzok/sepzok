import { useEffect, useState } from 'react'
import { isHostDockInteractive } from '../lib/hostDockFirst.ts'
import { afterHostPaintIdle } from '../lib/hostUiLane.ts'
import { useHostDockInteractive } from './useHostDockInteractive.ts'

export const SHELF_MOUNT_BATCH = 12

/** Grow a visible slice after chrome is idle so grids do not mount every cell at once. */
export function useProgressiveMount(
  length: number,
  batch = SHELF_MOUNT_BATCH,
  active = true,
): number {
  const dockLive = useHostDockInteractive()
  const [capped, setCapped] = useState(() =>
    isHostDockInteractive() ? length : Math.min(batch, length),
  )

  useEffect(() => {
    if (dockLive) return
    setCapped(Math.min(batch, length))
  }, [length, batch, dockLive])

  useEffect(() => {
    if (dockLive || !active || capped >= length) return
    let cancelled = false
    afterHostPaintIdle(() => {
      if (cancelled) return
      setCapped((current) => Math.min(current + batch, length))
    }, 'shelf_mount')
    return () => {
      cancelled = true
    }
  }, [active, capped, length, batch, dockLive])

  return dockLive ? length : capped
}
