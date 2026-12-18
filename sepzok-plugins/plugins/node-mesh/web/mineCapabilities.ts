/**
 * Mine-circle gates for cross-device invoke (E3 + host capability mesh).
 * Nearby "other" peers never enter the capability graph or host-rpc path.
 */
import { listMineCircleDevices } from '../../../src/lib/mineBridge.ts'
import { isMinePeerOrigin } from '../../../src/lib/mineBridge.ts'
import type { EnvIdString } from '../../../src/lib/environment/ids.ts'
import { peerEnvId } from './environment/peerEnv.ts'
import { EnvironmentError } from '../../../src/lib/environment/types.ts'

export type MinePeerOriginRow = {
  deviceId: string
  name: string
  origin: string
  envId: EnvIdString
}

/** Confirmed mine peers that have a live OAP origin (required for catalog/invoke). */
export function listMinePeerOrigins(): MinePeerOriginRow[] {
  const out: MinePeerOriginRow[] = []
  for (const d of listMineCircleDevices()) {
    const origin = d.origin?.trim().replace(/\/+$/, '') || ''
    if (!origin) continue
    out.push({
      deviceId: d.deviceId,
      name: d.name,
      origin,
      envId: peerEnvId(origin),
    })
  }
  return out
}

/** Throw unless this peer origin is a confirmed mine device. */
export function assertMinePeerOrigin(origin: string): string {
  const o = origin.trim().replace(/\/+$/, '')
  if (!o || !isMinePeerOrigin(o)) {
    throw new EnvironmentError(
      'peer_not_mine',
      '只有「我的设备」才能跨设备调用动作或宿主能力',
    )
  }
  return o
}
