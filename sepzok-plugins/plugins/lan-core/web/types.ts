/** LAN room join payload (opaque to light apps except as blob / joinText). */
export interface LanJoinPayload {
  v: 1
  host: string
  port: number
  roomId: string
  appId: string
  token: string
}

export interface LanPeerInfo {
  peerId: string
  role: 'host' | 'guest'
}

export interface LanRoomInfo {
  roomId: string
  roomCode: string
  role: 'host' | 'guest'
  peerId: string
  peers: LanPeerInfo[]
}

export interface LanCreateRoomResult {
  roomId: string
  roomCode: string
  joinPayload: LanJoinPayload
  joinText: string
  peerId: string
  peers: LanPeerInfo[]
}

export interface LanJoinRoomResult {
  roomId: string
  roomCode: string
  peerId: string
  peers: LanPeerInfo[]
}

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

export interface LanNativeEvent {
  event: LanEventName
  payload?: unknown
  /** Present on Android pushes so SPA can scope to the owning light app. */
  appId?: string
}

/** Soft cap for one JSON-serialized message (UTF-8 bytes). */
export const LAN_MAX_MESSAGE_BYTES = 64 * 1024

export const LAN_JOIN_TEXT_PREFIX = 'sepzap-lan:v1:'

export const LAN_MAX_PEERS_DEFAULT = 8
export const LAN_MAX_PEERS_HARD = 16
