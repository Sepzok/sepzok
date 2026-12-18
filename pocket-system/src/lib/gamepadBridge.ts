/** Light-app gamepad bridge. Editions register an implementation; core only looks it up. */

import { isBridgeSource } from './bridgeChannel.ts'

export type GamepadBridgeMethod =
  | 'getCapabilities'
  | 'start'
  | 'stop'
  | 'getState'

export interface GamepadBridgeRequest {
  source: 'sepzok-gamepad'
  type: 'request'
  id: number
  method: GamepadBridgeMethod
  params?: Record<string, unknown>
}

export type GamepadHostEvent =
  | { type: 'frame'; frame: Record<string, unknown> }
  | { type: 'connected'; slot: number; id: string }
  | { type: 'disconnected'; slot: number }

export type GamepadHostEventHandler = (event: GamepadHostEvent) => void

export interface GamepadBridge {
  isGamepadBridgeRequest(data: unknown): data is GamepadBridgeRequest
  handleGamepadBridgeRequest(appId: string, req: GamepadBridgeRequest): Promise<unknown>
  subscribeGamepadHostEvents(appId: string, handler: GamepadHostEventHandler): () => void
}

let installed: GamepadBridge | null = null

export function registerGamepadBridge(bridge: GamepadBridge): () => void {
  installed = bridge
  return () => {
    if (installed === bridge) installed = null
  }
}

export function currentGamepadBridge(): GamepadBridge | null {
  return installed
}

export function isGamepadBridgeRequest(data: unknown): data is GamepadBridgeRequest {
  if (!data || typeof data !== 'object') return false
  const d = data as GamepadBridgeRequest
  return (
    isBridgeSource(d.source, 'sepzok-gamepad') &&
    d.type === 'request' &&
    typeof d.id === 'number' &&
    typeof d.method === 'string'
  )
}