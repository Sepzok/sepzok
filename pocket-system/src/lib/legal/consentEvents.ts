/**
 * Legal consent changed (accepted somewhere, or a reconsent was declined).
 *
 * Work that touches the network because of the app — not because the person
 * asked for it — waits for consent. It needs one signal to re-arm afterwards.
 */
export const LEGAL_CONSENT_CHANGED_EVENT = 'sepzok-legal-consent-changed'

export function notifyLegalConsentChanged(): void {
  if (typeof window === 'undefined') return
  window.dispatchEvent(new Event(LEGAL_CONSENT_CHANGED_EVENT))
}

export function subscribeLegalConsentChanged(listener: () => void): () => void {
  if (typeof window === 'undefined') return () => {}
  window.addEventListener(LEGAL_CONSENT_CHANGED_EVENT, listener)
  return () => window.removeEventListener(LEGAL_CONSENT_CHANGED_EVENT, listener)
}
