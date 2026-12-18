/**
 * Module store for the light-app Studio dialog (shell.overlay).
 * Slot stays mounted; open/close flips this state.
 */
import { useSyncExternalStore } from 'react'

export type LightAppStudioState = {
  open: boolean
  appId: string | null
}

const listeners = new Set<() => void>()

let state: LightAppStudioState = {
  open: false,
  appId: null,
}

function emit() {
  for (const listener of listeners) listener()
}

function setState(next: LightAppStudioState) {
  if (state.open === next.open && state.appId === next.appId) return
  state = next
  emit()
}

export function getLightAppStudioState(): LightAppStudioState {
  return state
}

export function subscribeLightAppStudio(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function openLightAppStudio(appId: string): void {
  const id = String(appId || '').trim()
  if (!id) throw new Error('appId is required')
  setState({ open: true, appId: id })
}

export function closeLightAppStudio(): void {
  setState({ open: false, appId: null })
}

export function useLightAppStudioState(): LightAppStudioState {
  return useSyncExternalStore(
    subscribeLightAppStudio,
    getLightAppStudioState,
    getLightAppStudioState,
  )
}
