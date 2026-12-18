import { useVisiblePoll } from '../../../../src/lib/useVisiblePoll'
import { useCallback, useRef, useState } from 'react'
import { Modal } from '../../../../src/components/Modal'
import { SettingsToggleRow } from '../../../../src/components/SettingsToggleRow'
import { useT } from '../../../../src/lib/i18n/react'
import {
  acceptReplicaOffer,
  fetchReplicaStatus,
  isOpenAppReplicaAvailable,
  rejectReplicaOffer,
  type ReplicaOffer,
} from '../../../../src/lib/replicaBridge.ts'
import { recordAndSoftMessage } from '../../../../src/lib/diagnostics/userFacingError.ts'

type Props = {
  onMessage?: (msg: string) => void
  onError?: (msg: string) => void
}

/**
 * Host-wide incoming pair confirm (Allow / Reject).
 * Mount once on host chrome so「发现我」被扫后，不依赖 Linked 面板是否在前台。
 * Same placement contract as MineClaimHostBridge.
 */
export function PairOfferHostBridge({ onMessage, onError }: Props) {
  const t = useT()
  const [incoming, setIncoming] = useState<ReplicaOffer | null>(null)
  const [autoConnect, setAutoConnect] = useState(true)
  const [markFrequent, setMarkFrequent] = useState(false)
  const [busy, setBusy] = useState(false)
  const incomingIdRef = useRef('')

  const tick = useCallback(async () => {
    if (!isOpenAppReplicaAvailable()) return
    try {
      const next = await fetchReplicaStatus()
      const stillOpen = incomingIdRef.current
        ? next.incomingOffers.find((o) => o.offerId === incomingIdRef.current)
        : undefined
      if (incomingIdRef.current && !stillOpen) {
        incomingIdRef.current = ''
        setIncoming(null)
      } else if (!incomingIdRef.current && next.incomingOffers[0]) {
        const first = next.incomingOffers[0]
        incomingIdRef.current = first.offerId
        setIncoming(first)
        setAutoConnect(true)
        setMarkFrequent(false)
      } else if (stillOpen) {
        setIncoming(stillOpen)
      }
    } catch {
      /* replica not ready */
    }
  }, [])

  useVisiblePoll(tick, 1500)

  if (!incoming) return null

  return (
    <Modal
      className="decision-surface"
      title={t('library.runStore.incomingTitle')}
      confirmLabel={t('library.runStore.allow')}
      cancelLabel={t('library.runStore.reject')}
      busy={busy}
      confirmDisabled={busy}
      onConfirm={async () => {
        const offer = incoming
        setBusy(true)
        try {
          await acceptReplicaOffer(
            offer.offerId,
            autoConnect || markFrequent,
            markFrequent ? 'frequent' : 'none',
          )
          incomingIdRef.current = ''
          setIncoming(null)
          onMessage?.(
            t('library.runStore.connected', { name: offer.displayName }),
          )
        } catch (err) {
          onError?.(recordAndSoftMessage(err, { tags: ['PairOfferHostBridge'] }))
        } finally {
          setBusy(false)
        }
      }}
      onCancel={async () => {
        setBusy(true)
        try {
          await rejectReplicaOffer(incoming.offerId)
          incomingIdRef.current = ''
          setIncoming(null)
          onMessage?.(t('library.runStore.rejected'))
        } catch (err) {
          onError?.(recordAndSoftMessage(err, { tags: ['PairOfferHostBridge'] }))
        } finally {
          setBusy(false)
        }
      }}
    >
      <p data-testid="pair-offer-host-name">{incoming.displayName}</p>
      <p className="pair-code" data-testid="pair-offer-host-code">
        {incoming.pairCode}
      </p>
      <SettingsToggleRow
        title={t('library.runStore.autoConnect')}
        checked={autoConnect || markFrequent}
        onChange={(on) => {
          setAutoConnect(on)
          if (!on) setMarkFrequent(false)
        }}
      />
      <SettingsToggleRow
        title={t('library.runStore.markFrequent')}
        checked={markFrequent}
        onChange={(on) => {
          setMarkFrequent(on)
          if (on) setAutoConnect(true)
        }}
      />
    </Modal>
  )
}
