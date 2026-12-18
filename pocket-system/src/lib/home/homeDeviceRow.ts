/** Home device menu row. The row builder lives with the home device tier. */

export type HomeDeviceKind = 'local' | 'mine' | 'other'

export type HomeDeviceRowId =
  | 'local'
  | `mine:${string}`
  | `other:${string}`

export type HomeDeviceRow = {
  id: HomeDeviceRowId
  kind: HomeDeviceKind
  /** Display name. */
  name: string
  /** OAP peer origin when applicable. */
  origin?: string
  /** cloud-cap provider when transport is cloud-cap. */
  providerId?: string
  transport?: 'oap' | 'cloud-cap'
  deviceId?: string
  /** Peer failed the last reachability probe (never set on local). */
  offline?: boolean
}
