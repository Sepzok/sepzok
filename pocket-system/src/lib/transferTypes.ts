export const TRANSFER_JOIN_TEXT_PREFIX = 'sepzok-transfer:v1:'

/** Native mDNS type for nearby presence. TXT holds name/proto/port only — never the token. */
export const TRANSFER_MDNS_SERVICE = '_sepzok-xfer._tcp'

/**
 * Sepzok-app serialize path stays in JS memory.
 * File transfer uses the native streamed limit ({@link TRANSFER_MAX_FILE_BYTES});
 * do not load those bytes in JS.
 */
export const TRANSFER_MAX_PACKAGE_BYTES = 4 * 1024 * 1024

/** Native streamed file ceiling (2e9). JS must pass URIs only. */
export const TRANSFER_MAX_FILE_BYTES = 2_000_000_000

/** Desktop JS loads file bytes in memory before the Vite host streams them. */
export const TRANSFER_MAX_DESKTOP_FILE_BYTES = 32 * 1024 * 1024

export type TransferKind = 'file' | 'pocket-app' | 'pick'

export interface NearbyPickApp {
  id: string
  name: string
  version?: string
}

export type NearbyPickSource = 'album' | 'files'

export interface NearbyFileItem {
  uri: string
  fileName: string
  mime?: string
  size?: number
}

export interface NearbyPeer {
  peerId: string
  name: string
  host: string
  port: number
}

export interface TransferJoinPayload {
  v: 1
  host: string
  port: number
  transferId: string
  token: string
  fileName: string
  totalBytes: number
  sha256: string
  kind?: TransferKind
  mime?: string
  items?: Array<{
    fileName: string
    mime?: string
    size?: number
    uri?: string
  }>
}

export interface IncomingOfferPayload {
  transferId: string
  senderName: string
  kind: TransferKind | string
  items?: Array<{ fileName: string; mime?: string; size?: number }>
  joinText: string
  joinPayload?: TransferJoinPayload
}

export interface StartSendResult {
  transferId: string
  joinText: string
  joinPayload: TransferJoinPayload
  fileName: string
  totalBytes: number
  sha256: string
}

export interface JoinReceiveResult {
  ok: boolean
  transferId: string
  fileName: string
  totalBytes: number
  sha256: string
  state: string
  kind?: TransferKind | string
  apps?: NearbyPickApp[]
}

export type ReceiveCompleteResult =
  | { kind: 'pocket-app'; fileName: string; packageText: string }
  | { kind: 'file'; fileName: string; savedUri?: string }

export type PackageTransferNativeEvent =
  | {
      event: 'transferProgress'
      payload: { bytes: number; totalBytes: number; role: string }
    }
  | {
      event: 'transferComplete'
      payload: {
        fileName: string
        packageText?: string
        totalBytes: number
        sha256: string
        role: string
        kind?: TransferKind | string
        savedUri?: string
      }
    }
  | { event: 'transferFailed'; payload: { message: string } }
  | { event: 'transferCancelled'; payload: { reason: string } }
  | { event: 'peerJoined'; payload: { transferId: string } }
  | { event: 'peerFound'; payload: NearbyPeer }
  | { event: 'peerLost'; payload: NearbyPeer }
  | { event: 'incomingOffer'; payload: IncomingOfferPayload }
  | { event: 'catalog'; payload: { apps: NearbyPickApp[] } }
  | { event: 'appPicked'; payload: { id: string } }
