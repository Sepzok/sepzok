import { encodeMineDevicePairPayload } from '../mineBridge.ts'
import type { MineObject } from './types.ts'

/** Same sepzok-device:v1 string phone scans / desktop pastes (stage 1 confirm). */
export function buildMineObjectPairText(object: MineObject): string {
  if (object.status !== 'active') {
    throw new Error('mine object: disabled objects cannot show pair string')
  }
  return encodeMineDevicePairPayload({
    deviceId: object.deviceId,
    suggestedName: object.name,
    origin: object.origin,
  })
}
