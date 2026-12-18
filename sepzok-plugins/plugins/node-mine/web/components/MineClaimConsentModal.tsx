import { Modal } from '../../../../src/components/Modal'
import { useT } from '../../../../src/lib/i18n/react'
import {
  pickFriendlyDeviceName,
  type ReplicaMineClaim,
} from '../../../../src/lib/replicaBridge.ts'

type Props = {
  claim: ReplicaMineClaim
  busy?: boolean
  onAllow: () => void
  onReject: () => void
}

/**
 * Target-side safety gate before allowing another device to mark this one as mine.
 */
export function MineClaimConsentModal({
  claim,
  busy,
  onAllow,
  onReject,
}: Props) {
  const t = useT()
  const name =
    pickFriendlyDeviceName({
      candidates: [claim.fromDisplayName],
      rejectIds: [
        claim.fromDeviceId,
        claim.fromAnonymousId,
        claim.fromOrigin,
      ],
      skipShortCode: true,
      fallback: t('chrome.home.mineClaimUnknownPeer'),
    }) || t('chrome.home.mineClaimUnknownPeer')

  return (
    <Modal
      className="decision-surface"
      title={t('chrome.home.mineClaimIncomingTitle')}
      confirmLabel={t('chrome.home.mineClaimAllow')}
      cancelLabel={t('chrome.home.mineClaimReject')}
      confirmDisabled={busy === true}
      busy={busy}
      onCancel={onReject}
      onConfirm={onAllow}
    >
      <div data-testid="mine-claim-consent-modal">
        <p className="field-hint" data-testid="mine-claim-consent-body">
          {t('chrome.home.mineClaimIncomingBody', { name })}
        </p>
        <p className="field-hint" data-testid="mine-claim-consent-warn">
          {t('chrome.home.mineClaimIncomingWarn')}
        </p>
      </div>
    </Modal>
  )
}
