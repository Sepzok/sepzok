/** Light-app LAN room bridge. Editions register an implementation; core only looks it up. */

export type LanBridgeMethod =
  | 'isAvailable'
  | 'createRoom'
  | 'joinRoom'
  | 'getRoom'
  | 'send'
  | 'leave'
  | 'closeRoom'

export interface LanBridgeRequest {
  source: 'sepzap-lan' | 'pocket-lan'
  type: 'request'
  id: number
  method: LanBridgeMethod
  params?: Record<string, unknown>
}

export type LanEventName =
  | 'peerJoined'
  | 'peerLeft'
  | 'message'
  | 'roomClosed'
  | 'error'

export type LanHostEventHandler = (event: LanEventName, payload: unknown) => void

export interface LanBridge {
  isLanBridgeRequest(data: unknown): data is LanBridgeRequest
  handleLanBridgeRequest(appId: string, req: LanBridgeRequest): Promise<unknown>
  subscribeLanHostEvents(appId: string, handler: LanHostEventHandler): () => void
}

let installed: LanBridge | null = null

export function registerLanBridge(bridge: LanBridge): () => void {
  installed = bridge
  return () => {
    if (installed === bridge) installed = null
  }
}

export function currentLanBridge(): LanBridge | null {
  return installed
}
