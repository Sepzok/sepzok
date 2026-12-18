import { useEffect, useLayoutEffect } from 'react'
import { afterHostPaint } from '../lib/hostUiLane.ts'
import { markHostPagePerf } from '../lib/diagnostics/hostPagePerf.ts'

/** Commit + first two frames of a host pager pane. */
export function useHostPagePerfMount(input: {
  view: string
  role: 'center' | 'peek'
  appId?: string | null
}): void {
  const { view, role, appId } = input

  useLayoutEffect(() => {
    // Peek panes must not write into the foreground pagePerf session — when
    // library stays mounted under Studio, inactive→peek marks were inflating
    // library→studio totals.
    if (role === 'peek') return
    markHostPagePerf('commit', { view, role, appId: appId || undefined })
  }, [view, role, appId])

  useEffect(() => {
    if (role === 'peek') return
    let cancelled = false
    afterHostPaint(() => {
      if (cancelled) return
      markHostPagePerf('paint', { view })
      const raf =
        typeof requestAnimationFrame === 'function'
          ? requestAnimationFrame
          : (fn: FrameRequestCallback) =>
              window.setTimeout(() => fn(0), 0) as unknown as number
      raf(() => {
        if (!cancelled) markHostPagePerf('frame2', { view })
      })
    }, 'page_paint')
    return () => {
      cancelled = true
    }
  }, [view, role])
}
