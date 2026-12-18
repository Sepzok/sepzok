import { useSyncExternalStore } from 'react'
import { isHomeCustomizeAvailable } from '../lib/homeCustomize/available.ts'
import type { HomeCustomizeSurface } from '../lib/homeCustomize/ids.ts'
import {
  getHomeCustomizeState,
  requestHomeCustomize,
  subscribeHomeCustomize,
  type HomeCustomizeState,
} from '../lib/homeCustomize/session.ts'

export function useHomeCustomize(): HomeCustomizeState {
  return useSyncExternalStore(
    subscribeHomeCustomize,
    getHomeCustomizeState,
    getHomeCustomizeState,
  )
}

/** Whether the conversation is open on this surface. */
export function useHomeCustomizeOpen(surface: HomeCustomizeSurface): boolean {
  return useSyncExternalStore(
    subscribeHomeCustomize,
    () => {
      const s = getHomeCustomizeState()
      return s.open && s.surface === surface
    },
    () => false,
  )
}

/** A surface's entry to the conversation: whether the channel has it, and how to open it. */
export function homeCustomizeEntry(surface: HomeCustomizeSurface): {
  available: boolean
  request: () => void
} {
  return {
    available: isHomeCustomizeAvailable(),
    request: () => requestHomeCustomize({ surface }),
  }
}
