import { cancelMineJoin, proposeMineJoin } from './join.ts'
import { ensureLocalMineDevice, loadMineDevicesStore } from './store.ts'
import { prepareOfficialHostedClaim } from './hostedOwnerBind.ts'
import {
  fetchReplicaStatus,
  requestMineClaim,
} from '../../../../src/lib/replicaBridge.ts'
import type { StartMineClaimInput } from '../../../../src/lib/mineBridge.ts'
export type { StartMineClaimInput } from '../../../../src/lib/mineBridge.ts'

function normalizePeerOrigin(raw: string): string {
  return String(raw || '')
    .trim()
    .replace(/\/+$/, '')
}



/**
 * Initiator path: local pending row + replica mine-claim request.
 * Does not enter mine circle until the peer accepts.
 * A paired node that advertises owner_bind requires an account permit.
 */
export async function startMineClaimRequest(
  input: StartMineClaimInput,
): Promise<{ claimId: string }> {
  const origin = normalizePeerOrigin(String(input.origin || ''))
  if (!origin) {
    throw new Error('mine_claim_need_pair')
  }
  const status = await fetchReplicaStatus()
  const paired = (status.peers ?? []).some(
    (p) => p.paired && normalizePeerOrigin(p.origin) === origin,
  )
  if (!paired) {
    throw new Error('mine_claim_need_pair')
  }
  const prep = await prepareOfficialHostedClaim(origin)
  ensureLocalMineDevice()
  proposeMineJoin({
    deviceId: input.deviceId,
    suggestedName: input.name,
    origin,
    anonymousId: input.anonymousId,
    ownerBind: prep.ownerBind,
  })
  const localId = loadMineDevicesStore().localDeviceId
  try {
    return await requestMineClaim({
      peerOrigin: origin,
      targetDeviceId: input.deviceId,
      targetName: input.name,
      fromDeviceId: localId,
      claimPermit: prep.claimPermit,
    })
  } catch (err) {
    cancelMineJoin(input.deviceId)
    throw err
  }
}
