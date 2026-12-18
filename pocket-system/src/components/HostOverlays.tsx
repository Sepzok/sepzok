import { memo, useEffect, useMemo, useState } from 'react'
import { listHostOverlays } from '../lib/capability/contributions.ts'
import { subscribeHostPlugins } from '../lib/capability/context.ts'
import { collectHostRuntimeInput } from '../lib/capability/input.ts'
import type { SettingsPage } from '../lib/settingsNav.ts'

type Props = {
  settingsOpen: boolean
  onOpenSettingsAway: (page: SettingsPage) => void
}

export const HostOverlays = memo(function HostOverlays({
  settingsOpen,
  onOpenSettingsAway,
}: Props) {
  const [rev, setRev] = useState(0)
  useEffect(() => subscribeHostPlugins(() => setRev((n) => n + 1)), [])
  const overlays = useMemo(
    () => listHostOverlays(collectHostRuntimeInput()),
    [rev],
  )
  return (
    <>
      {overlays.map((row) => {
        const Mount = row.Mount
        return (
          <Mount
            key={row.id}
            settingsOpen={settingsOpen}
            onOpenSettingsAway={onOpenSettingsAway}
          />
        )
      })}
    </>
  )
})