import { useVisiblePoll } from '../../../../src/lib/useVisiblePoll'
import { useCallback, useRef, useState } from 'react'
import { MineClaimConsentModal } from './MineClaimConsentModal'
import { useT } from '../../../../src/lib/i18n/react'
import { cancelMineJoin, confirmMineJoin, joinMineDevice, syncMinePeerAfterJoin } from '../../../../src/lib/mineBridge.ts'
import { pickFriendlyDeviceName } from '../../../../src/lib/replicaBridge.ts'
import {
  acceptMineClaim,
  fetchReplicaStatus,
  isOpenAppReplicaAvailable,
  rejectMineClaim,
  setMinePeerOrigin,
  takeMineClaimResolved,
  type ReplicaMineClaim,
} from '../../../../src/lib/replicaBridge.ts'
import { recordAndSoftMessage } from '../../../../src/lib/diagnostics/userFacingError.ts'

type Props = {
  onMessage?: (msg: string) => void
  onError?: (msg: string) => void
}

/**
 * Host-wide mine-claim inbox: B sees safety consent; A finishes join after accept.
 * Mount once on the host chrome path so mine home / scan still get the gate.
 */
export function MineClaimHostBridge({ onMessage, onError }: Props) {
  const t = useT()
  const [incoming, setIncoming] = useState<ReplicaMineClaim | null>(null)
  const [busy, setBusy] = useState(false)
  const handlingResolvedRef = useRef(new Set<string>())

  const tick = useCallback(async () => {
    if (!isOpenAppReplicaAvailable()) return
    try {
      const next = await fetchReplicaStatus()
      setIncoming(next.incomingMineClaims[0] ?? null)
      for (const row of next.resolvedMineClaims) {
        if (handlingResolvedRef.current.has(row.claimId)) continue
        handlingResolvedRef.current.add(row.claimId)
        const resolved = (await takeMineClaimResolved(row.claimId)) ?? row
        if (resolved.accepted) {
          try {
            const joined = confirmMineJoin(
              resolved.targetDeviceId,
              resolved.targetName,
            )
            try {
              await setMinePeerOrigin(resolved.peerOrigin, true)
            } catch {
              /* replica stopped */
            }
            onMessage?.(t('settings.mineDevices.joined'))
            void syncMinePeerAfterJoin(joined)
          } catch (err) {
            onError?.(recordAndSoftMessage(err, { tags: ['MineClaimHostBridge'] }))
          }
        } else {
          cancelMineJoin(resolved.targetDeviceId)
          onMessage?.(t('chrome.home.mineClaimRejected'))
        }
      }
    } catch {
      /* replica not ready */
    }
  }, [onError, onMessage, t])

  useVisiblePoll(tick, 1500)

  if (!incoming) return null

  return (
    <MineClaimConsentModal
      claim={incoming}
      busy={busy}
      onReject={async () => {
        setBusy(true)
        try {
          await rejectMineClaim(incoming.claimId)
          setIncoming(null)
        } catch (err) {
          onError?.(recordAndSoftMessage(err, { tags: ['MineClaimHostBridge'] }))
        } finally {
          setBusy(false)
        }
      }}
      onAllow={async () => {
        const claim = incoming
        setBusy(true)
        try {
          const label =
            pickFriendlyDeviceName({
              candidates: [claim.fromDisplayName, claim.nameForTarget],
              rejectIds: [
                claim.fromDeviceId,
                claim.fromAnonymousId,
                claim.fromOrigin,
              ],
              skipShortCode: true,
              fallback: t('chrome.mine.defaultDeviceName'),
            }) || t('chrome.mine.defaultDeviceName')
          const joined = joinMineDevice({
            deviceId: claim.fromDeviceId,
            name: label,
            suggestedName: label,
            origin: claim.fromOrigin,
            anonymousId: claim.fromAnonymousId || undefined,
          })
          try {
            await setMinePeerOrigin(claim.fromOrigin, true)
          } catch {
            /* replica stopped */
          }
          await acceptMineClaim(claim.claimId)
          setIncoming(null)
          onMessage?.(t('settings.mineDevices.joined'))
          void syncMinePeerAfterJoin(joined)
        } catch (err) {
          onError?.(recordAndSoftMessage(err, { tags: ['MineClaimHostBridge'] }))
        } finally {
          setBusy(false)
        }
      }}
    />
  )
}
