/**
 * Capability kernel contract v2.
 * Adding an enum value (share class, consent, delivery, transport, route)
 * is a kernel change: bump this version and ship the four callee gates
 * with the same vectors. Existing values keep their meaning.
 */

export const CAPABILITY_KERNEL_CONTRACT_VERSION = 2 as const

export type ShareClass = 'compute' | 'sensor' | 'session' | 'module' | 'app'

/** none: share switch is enough. confirm: existing dialog. gesture: a person acts on the capture page. */
export type ConsentLevel = 'none' | 'confirm' | 'gesture'

/** Where the deliverable belongs after a successful call. */
export type DeliveryHome = 'initiator' | 'runtime' | 'chosen'

export type TransportKind = 'rpc' | 'session' | 'todo'

/**
 * localFirst: this device when its engine is ready.
 * localDefaultSwitchable: this device by default; another ready device can be chosen.
 * includeLocalInPick: this device is one candidate among mine devices.
 */
export type RouteStrategy =
  | 'localFirst'
  | 'localDefaultSwitchable'
  | 'includeLocalInPick'
  | 'explicit'

export type BlobField = {
  field: string
  contentType: string
}

/** One registry row. Every field is required; callers do not fill defaults. */
export type CapabilityRow = {
  id: string
  shareClass: ShareClass
  consent: ConsentLevel
  sessionFreeMethods: readonly string[]
  delivery: DeliveryHome
  transport: TransportKind
  route: RouteStrategy
  blobFields: readonly BlobField[]
}

export type InvocationState =
  | 'requested'
  | 'awaiting_presence'
  | 'running'
  | 'delivered'
  | 'denied'
  | 'expired'
  | 'failed'

export type DeliveryShape = 'inline' | 'file' | 'workspace_ref'

export type DeliveryReceipt = {
  homeEnv: string
  shape: DeliveryShape
  handle: string
  contentType: string
  bytes: number
}

/** Inline body ceiling. Larger payloads use a file handle and do not cross the bridge as text. */
export { INLINE_DELIVERY_MAX_BYTES } from '../../../../src/lib/meshBridge.ts'

export type GateVerdict =
  | 'allow'
  | 'unauthorized'
  | 'forbidden'
  | 'unknown_slot'
  | 'share_disabled'
  | 'consent_required'
  | 'bad_session'
  | 'peer_mismatch'

/** Callee inputs. The row is null when the id is not registered. */
export type GateCall = {
  role: 'none' | 'owner' | 'peer'
  inMineCircle: boolean
  method: string
  share: GateShare
  session: GateSession | null
  callerPeerOrigin: string
  /** shareClass module: the module is installed on this node. */
  moduleInstalled: boolean
  /** shareClass app: the app is in the share scope and declared the action. */
  appDeclared: boolean
}

export type GateShare = {
  allowCompute: boolean
  allowSensors: boolean
  allowSession: boolean
}

export type GateSession = {
  slot: string
  consented: boolean
  closed: boolean
  peerOrigin: string
}

export type GateContext = {
  role: 'none' | 'owner' | 'peer'
  inMineCircle: boolean
  slot: string
  share: GateShare
  session: GateSession | null
  callerPeerOrigin: string
}
