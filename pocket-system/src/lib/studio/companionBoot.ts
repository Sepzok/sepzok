import { useSyncExternalStore } from 'react'
import { isHostSpaceActive, subscribeHostPlugins } from '../capability/context.ts'
import { isInitialHostReconcilePending } from '../capability/hostBootstrap.ts'
import { HOST_SPACES } from '../capability/hostSpaces.generated.ts'

// The home dock accepts taps before idle plugin assembly. Do not read or
// subscribe to a partial trio. After reconciliation, let the normal accessors
// diagnose a genuinely missing plugin rather than hiding it behind a wait.
export function isCompanionBootPending(): boolean {
  return isInitialHostReconcilePending() && !(
    isHostSpaceActive(HOST_SPACES.uiCompanionPage) &&
    isHostSpaceActive(HOST_SPACES.uiQuickCommands) &&
    isHostSpaceActive(HOST_SPACES.uiAgentCompanion)
  )
}

export function useCompanionBootPending(): boolean {
  return useSyncExternalStore(subscribeHostPlugins, isCompanionBootPending, () => true)
}

/** A parked session must not take over the new foreground session on boot. */
export function afterCompanionBoot(activate: () => void): void | (() => void) {
  if (!isCompanionBootPending()) return activate()
  const stop = subscribeHostPlugins(() => {
    if (isCompanionBootPending()) return
    stop()
    activate()
  })
  return stop
}
