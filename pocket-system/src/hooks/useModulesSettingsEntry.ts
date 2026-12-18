import { useSyncExternalStore } from 'react'
import { subscribeHostPlugins } from '../lib/capability/context.ts'
import { collectHostRuntimeInput } from '../lib/capability/input.ts'
import { modulesSettingsEntryAvailable } from '../lib/settings/pluginNavVisibility.ts'

export function useModulesSettingsEntryAvailable(): boolean {
  return useSyncExternalStore(
    subscribeHostPlugins,
    () => modulesSettingsEntryAvailable(collectHostRuntimeInput()),
    () => false,
  )
}