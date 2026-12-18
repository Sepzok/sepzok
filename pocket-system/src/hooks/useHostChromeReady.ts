import { useEffect, useState } from 'react'
import {
  isInitialHostReconcilePending,
  subscribeHostPlugins,
} from '../lib/capability/index.ts'

/**
 * True after the first host-plugin reconcile on boot (inject over prefs).
 * Home / scene routes use this to avoid flashing persisted surface before reconcile.
 */
export function useHostChromeReady(): boolean {
  const [ready, setReady] = useState(() => !isInitialHostReconcilePending())

  useEffect(() => {
    if (!isInitialHostReconcilePending()) {
      setReady(true)
      return
    }
    return subscribeHostPlugins(() => {
      if (!isInitialHostReconcilePending()) setReady(true)
    })
  }, [])

  return ready
}
