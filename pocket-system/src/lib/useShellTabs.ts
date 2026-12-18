import { useEffect, useState } from 'react'
import { HOST_PLUGIN_PREFS_EVENT } from './capability/hostPluginPrefs.ts'
import { subscribeHostPlugins } from './capability/context.ts'
import { resolveActiveShellNav } from './layout.ts'
import { shellTabsSame, type ShellTab } from './shellNav.ts'

/** Host bottom tabs; skips setState when the tab id list is unchanged. */
export function useShellTabs(): ShellTab[] {
  const [shellTabs, setShellTabs] = useState(() => resolveActiveShellNav().tabs)
  useEffect(() => {
    const refresh = () =>
      setShellTabs((prev) => {
        const next = resolveActiveShellNav().tabs
        return shellTabsSame(prev, next) ? prev : next
      })
    refresh()
    const stopPlugins = subscribeHostPlugins(refresh)
    window.addEventListener(HOST_PLUGIN_PREFS_EVENT, refresh)
    return () => {
      stopPlugins()
      window.removeEventListener(HOST_PLUGIN_PREFS_EVENT, refresh)
    }
  }, [])
  return shellTabs
}
