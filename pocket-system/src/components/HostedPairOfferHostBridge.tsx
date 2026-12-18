import { useVisiblePoll } from '../lib/useVisiblePoll'
import { useCallback, useRef, useState } from 'react'
import { Modal } from './Modal'
import { useT } from '../lib/i18n/react'
import {
  acceptHostedPairOffer,
  fetchHostedPairInbox,
  rejectHostedPairOffer,
  type HostedPairOffer,
} from '../lib/cloud/hostedMine.ts'
import { recordAndSoftMessage } from '../lib/diagnostics/userFacingError.ts'

type Props = {
  onMessage?: (msg: string) => void
  onError?: (msg: string) => void
}

/**
 * Host-wide Allow/Reject for pair offers on the signed-in user's hosted SaaS node.
 * Uses official `/v1/mine-host/pair-*` (cloud → worker control) — no loopback needed on phone.
 */
export function HostedPairOfferHostBridge({ onMessage, onError }: Props) {
  const t = useT()
  const [incoming, setIncoming] = useState<HostedPairOffer | null>(null)
  const [busy, setBusy] = useState(false)
  const incomingIdRef = useRef('')

  const tick = useCallback(async () => {
    try {
      const offers = await fetchHostedPairInbox()
      const first = offers[0]
      if (!first) {
        if (incomingIdRef.current) {
          incomingIdRef.current = ''
          setIncoming(null)
        }
        return
      }
      if (incomingIdRef.current !== first.offer_id) {
        incomingIdRef.current = first.offer_id
        setIncoming(first)
      } else {
        setIncoming(first)
      }
    } catch {
      /* not signed in / no hosted node / transient */
    }
  }, [])

  useVisiblePoll(tick, 2500)

  if (!incoming) return null

  return (
    <Modal
      className="decision-surface"
      title={t('library.runStore.incomingTitle')}
      confirmLabel={t('library.runStore.allow')}
      cancelLabel={t('library.runStore.reject')}
      busy={busy}
      confirmDisabled={busy}
      onConfirm={() => {
        const offer = incoming
        setBusy(true)
        void (async () => {
          try {
            await acceptHostedPairOffer(offer.offer_id)
            incomingIdRef.current = ''
            setIncoming(null)
            onMessage?.(
              t('library.runStore.connected', {
                name: offer.display_name || offer.from_origin,
              }),
            )
          } catch (err) {
            onError?.(recordAndSoftMessage(err, { tags: ['HostedPairOfferHostBridge'] }))
          } finally {
            setBusy(false)
          }
        })()
      }}
      onCancel={() => {
        setBusy(true)
        void (async () => {
          try {
            await rejectHostedPairOffer(incoming.offer_id)
            incomingIdRef.current = ''
            setIncoming(null)
            onMessage?.(t('library.runStore.rejected'))
          } catch (err) {
            onError?.(recordAndSoftMessage(err, { tags: ['HostedPairOfferHostBridge'] }))
          } finally {
            setBusy(false)
          }
        })()
      }}
    >
      <p data-testid="hosted-pair-offer-name">
        {incoming.display_name || incoming.from_origin}
      </p>
      <p className="pair-code" data-testid="hosted-pair-offer-code">
        {incoming.pair_code}
      </p>
    </Modal>
  )
}
