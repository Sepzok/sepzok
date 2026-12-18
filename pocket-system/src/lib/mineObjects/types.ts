/** Account-owned Sepzok instance (web-managed). Not a physical server. */
export type MineObjectStatus = 'active' | 'disabled'

export type MineObject = {
  id: string
  name: string
  status: MineObjectStatus
  /** deviceId baked into sepzok-device:v1 pair QR / paste string. */
  deviceId: string
  /** Optional reachability origin advertised in the pair string. */
  origin?: string
  createdAt: number
  disabledAt?: number
}

export type MineObjectsStore = {
  /** Session bucket (token fingerprint). Empty when logged out. */
  accountKey: string
  objects: MineObject[]
}
