import { useSyncExternalStore } from 'react'
import {
  isHostDockInteractive,
  subscribeHostDockFirst,
} from '../lib/hostDockFirst.ts'

/** True after the four dock pages can switch / scroll / open basic menus. */
export function useHostDockInteractive(): boolean {
  return useSyncExternalStore(
    subscribeHostDockFirst,
    isHostDockInteractive,
    isHostDockInteractive,
  )
}
