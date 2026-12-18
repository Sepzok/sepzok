import type { ReactNode } from 'react'
import { createPortal } from 'react-dom'
import type { DesktopSurfaceTier } from './desktopSurfaceTiers.ts'

export type DesktopRunPoolEntry = {
  slotId: string
  appId: string
  tier: DesktopSurfaceTier
  mount: HTMLElement | null
}

export type DesktopRunPoolProps = {
  entries: DesktopRunPoolEntry[]
  renderRun: (args: {
    appId: string
    slotId: string
    tier: 'hot' | 'warm'
    surfaceActive: boolean
  }) => ReactNode
}

/**
 * Mount one RunView per hot/warm run slot into that phone's live host.
 * Cold slots are omitted (compositor shows screen-off).
 */
export function DesktopRunPool({ entries, renderRun }: DesktopRunPoolProps) {
  return (
    <>
      {entries.map((entry) => {
        if (entry.tier === 'cold' || !entry.mount) return null
        const node = renderRun({
          appId: entry.appId,
          slotId: entry.slotId,
          tier: entry.tier,
          surfaceActive: entry.tier === 'hot',
        })
        return createPortal(node, entry.mount, entry.slotId)
      })}
    </>
  )
}
