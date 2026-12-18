import { useEffect, useState } from 'react'
import { useT } from '../lib/i18n/react'

/** How long the mark stays before it fades (native frame uses the same value). */
export const SURFACE_MARK_VISIBLE_MS = 3000

export type SurfaceMarkKind = 'test' | 'official'

/**
 * Diagonal corner ribbon (the 45° “new / hot” style of shop listings) that tells the two renderings of one light app apart:
 * the phone on the Test page and the running app underneath. It is a fixed
 * overlay that fades by itself and never takes pointer input, so it adds no
 * layout and blocks nothing. Remount (change `key`) to show it again.
 */
export function SurfaceMark({ kind }: { kind: SurfaceMarkKind }) {
  const t = useT()
  const [shown, setShown] = useState(true)
  useEffect(() => {
    const timer = window.setTimeout(() => setShown(false), SURFACE_MARK_VISIBLE_MS)
    return () => window.clearTimeout(timer)
  }, [])
  return (
    <div
      className="surface-mark"
      data-kind={kind}
      data-shown={shown ? 'true' : 'false'}
      data-testid={`surface-mark-${kind}`}
      aria-hidden="true"
    >
      <span className="surface-mark__band">
        {t(kind === 'test' ? 'studio.surface.test' : 'studio.surface.official')}
      </span>
    </div>
  )
}
