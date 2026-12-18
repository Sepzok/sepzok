import { useCallback, useSyncExternalStore } from 'react'
import { injectHostService, subscribeHostServices } from '../lib/capability/hostServices.ts'
import { HOST_PLUGIN_EVENT } from '../lib/capability/context.ts'

function subscribeHostPluginRuntime(onStoreChange: () => void): () => void {
  if (typeof window === 'undefined') return () => {}
  const onPlugins = () => onStoreChange()
  window.addEventListener(HOST_PLUGIN_EVENT, onPlugins)
  const offServices = subscribeHostServices(() => onStoreChange())
  return () => {
    window.removeEventListener(HOST_PLUGIN_EVENT, onPlugins)
    offServices()
  }
}

export function useHostService<T = unknown>(space: string): T | undefined {
  const getSnapshot = useCallback(() => injectHostService<T>(space), [space])
  return useSyncExternalStore(subscribeHostPluginRuntime, getSnapshot, getSnapshot)
}
