import { useEffect, useSyncExternalStore } from 'react'
import { createPortal } from 'react-dom'
import {
  allowPairOffer,
  clearPairDecided,
  getPairInboxSnapshot,
  rejectPairOfferNow,
  subscribePairInbox,
} from './pairInboxStore.ts'

type TFn = (key: string) => string

/**
 * `shell.overlay` host: the single pair door. Portals to document.body
 * because Session Views clips overflow / stacking.
 */
export function PairInboxOverlay({ t }: { t: TFn }) {
  const snap = useSyncExternalStore(
    subscribePairInbox,
    getPairInboxSnapshot,
    getPairInboxSnapshot,
  )

  useEffect(() => {
    if (!snap.decided) return
    const id = window.setTimeout(clearPairDecided, 4000)
    return () => window.clearTimeout(id)
  }, [snap.decided])

  if (typeof document === 'undefined') return null
  const offer = snap.current?.offer
  if (!offer && !snap.decided) return null

  return createPortal(
    offer ? (
      <div
        className="sepzok-saas-pair-modal"
        role="dialog"
        aria-modal="true"
        data-testid="sepzok-saas-pair-modal"
      >
        <div className="sepzok-saas-pair-card">
          <h2 className="sepzok-saas-pair-title">{t('pair.incomingTitle')}</h2>
          <p className="sepzok-saas-pair-hint">{t('pair.hint')}</p>
          <p
            className="sepzok-saas-pair-name"
            data-testid="sepzok-saas-pair-name"
          >
            {offer.display_name || offer.from_origin}
          </p>
          <p
            className="sepzok-saas-pair-code"
            data-testid="sepzok-saas-pair-code"
          >
            {offer.pair_code}
          </p>
          {snap.error ? (
            <p className="sepzok-saas-error" role="alert">
              {snap.error}
            </p>
          ) : null}
          <div className="sepzok-saas-pair-actions">
            <button
              type="button"
              className="sepzok-saas-btn sepzok-saas-btn-primary"
              data-testid="sepzok-saas-pair-allow"
              disabled={snap.busy}
              onClick={() => void allowPairOffer()}
            >
              {t('pair.allow')}
            </button>
            <button
              type="button"
              className="sepzok-saas-btn"
              data-testid="sepzok-saas-pair-reject"
              disabled={snap.busy}
              onClick={() => void rejectPairOfferNow()}
            >
              {t('pair.reject')}
            </button>
          </div>
        </div>
      </div>
    ) : (
      <p
        className="sepzok-saas-pair-toast"
        role="status"
        data-testid="sepzok-saas-pair-toast"
      >
        {snap.decided === 'allowed' ? t('pair.allowed') : t('pair.rejected')}
      </p>
    ),
    document.body,
  )
}
