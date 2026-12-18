/**
 * Core entry for display cast: UI and scan routing.
 * Types live here. The host unit registers the implementation from install().
 * Importing this module does not register anything.
 */
import {
  createElement,
  useSyncExternalStore,
  type ComponentType,
  type ReactElement,
} from 'react'
import type { PocketApp } from '../types'
import {
  isHostPluginView,
  registerHostPluginViewId,
} from './hostPluginViews.ts'

export const CAST_UNAVAILABLE = 'cast.display unavailable'

export type DisplayCastPath = 'cloud' | 'lan'

export type DisplayCastIntent = {
  path?: DisplayCastPath
  code?: string
  seedAppId?: string
}

export type DisplayScanPayload =
  | { kind: 'display'; code: string }
  | { kind: 'unknown' }

export type DisplayCastViewProps = {
  apps: PocketApp[]
  onBack: () => void
  onGoSettings: () => void
}

export type CastBridge = {
  hostViewId: string
  DisplayCastView: ComponentType<DisplayCastViewProps>
  setDisplayCastIntent: (next: DisplayCastIntent) => void
  beginDisplayCast: () => DisplayCastIntent
  finishDisplayCast: () => void
  peekDisplayCastIntent: () => DisplayCastIntent
  classifyDisplayScanPayload: (raw: string) => DisplayScanPayload
}

let installed: CastBridge | null = null
const listeners = new Set<() => void>()

function emitCastBridge(): void {
  for (const listener of listeners) listener()
}

export function currentCastBridge(): CastBridge | null {
  return installed
}

/** Long-press「投到大屏」is on after the cast plugin registers its bridge. */
export function castDisplayMenuOn(): boolean {
  return currentCastBridge() != null
}

export function subscribeCastBridge(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function useCastDisplayMenuOn(): boolean {
  return useSyncExternalStore(
    subscribeCastBridge,
    castDisplayMenuOn,
    castDisplayMenuOn,
  )
}

export function registerCastBridge(bridge: CastBridge): () => void {
  installed = bridge
  emitCastBridge()
  const dropView = registerHostPluginViewId(bridge.hostViewId)
  return () => {
    dropView()
    if (installed === bridge) {
      installed = null
      emitCastBridge()
    }
  }
}

export function castDisplayHostViewId(): string | null {
  return currentCastBridge()?.hostViewId ?? null
}

export function isCastDisplayView(view: string): boolean {
  const id = castDisplayHostViewId()
  return Boolean(id && view === id)
}

export function navigateToCastDisplay(
  navigate: (next: string, mode: 'push' | 'replace') => void,
  mode: 'push' | 'replace' = 'push',
): boolean {
  const id = castDisplayHostViewId()
  if (!id) return false
  navigate(id, mode)
  return true
}

export function isCastHostPluginView(view: string): boolean {
  return isHostPluginView(view) && isCastDisplayView(view)
}

export function DisplayCastView(props: DisplayCastViewProps): ReactElement | null {
  const View = currentCastBridge()?.DisplayCastView
  if (!View) return null
  return createElement(View, props)
}

export function setDisplayCastIntent(next: DisplayCastIntent): void {
  const bridge = currentCastBridge()
  if (!bridge) return
  bridge.setDisplayCastIntent(next)
}

export function beginDisplayCast(): DisplayCastIntent {
  const bridge = currentCastBridge()
  if (!bridge) return {}
  return bridge.beginDisplayCast()
}

export function finishDisplayCast(): void {
  const bridge = currentCastBridge()
  if (!bridge) return
  bridge.finishDisplayCast()
}

export function peekDisplayCastIntent(): DisplayCastIntent {
  return currentCastBridge()?.peekDisplayCastIntent() ?? {}
}

export function classifyDisplayScanPayload(raw: string): DisplayScanPayload {
  return currentCastBridge()?.classifyDisplayScanPayload(raw) ?? { kind: 'unknown' }
}