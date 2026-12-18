import { useMemo, useState } from 'react'
import { Modal } from './Modal'
import { SettingsActionRow } from './SettingsActionRow'
import {
  acceptRemoteProposal,
  applyAcceptedProposalToLocalTip,
  listPendingRemoteProposalsForAuthority,
  rejectRemoteProposal,
  type RemoteProposal,
} from '../lib/openApp/remoteProposal.ts'
import { useT } from '../lib/i18n/react'

interface Props {
  open: boolean
  onClose: () => void
  /** Origins for which this device is authority (replica status.origin). */
  authorityOrigins: string[]
  /** After accept + tip apply. */
  onAccepted?: (row: RemoteProposal) => void
  onError?: (message: string) => void
}

export function RemoteProposalInbox({
  open,
  onClose,
  authorityOrigins,
  onAccepted,
  onError,
}: Props) {
  const t = useT()
  const [tick, setTick] = useState(0)
  const [busyId, setBusyId] = useState<string | null>(null)
  const pending = useMemo(() => {
    void tick
    return listPendingRemoteProposalsForAuthority(authorityOrigins)
  }, [tick, open, authorityOrigins])

  if (!open) return null

  return (
    <div data-testid="remote-proposal-inbox">
      <Modal
        className="decision-surface"
        title={t('chrome.home.proposalInbox')}
        onCancel={onClose}
        cancelLabel={t('prompts.modal.cancel')}
        showCancel
      >
        {pending.length === 0 ? (
          <p className="linked-home-empty" data-testid="remote-proposal-empty">
            {t('chrome.home.proposalInboxEmpty')}
          </p>
        ) : (
          <div
            className="remote-proposal-list"
            data-testid="remote-proposal-list"
          >
            {pending.map((row) => (
              <div
                key={row.id}
                className="remote-proposal-card"
                data-testid={`remote-proposal-${row.id}`}
              >
                <p className="remote-proposal-name">{row.packageName}</p>
                <p className="remote-proposal-summary">{row.summary}</p>
                <div className="remote-proposal-actions">
                  <SettingsActionRow
                    title={t('chrome.home.proposalAccept')}
                    testId={`remote-proposal-accept-${row.id}`}
                    disabled={busyId === row.id}
                    onClick={() => {
                      void (async () => {
                        setBusyId(row.id)
                        try {
                          const next = acceptRemoteProposal(row.id)
                          if (!next) return
                          const applied = await applyAcceptedProposalToLocalTip(
                            next.id,
                          )
                          if (!applied.ok) {
                            onError?.(
                              t('chrome.home.proposalApplyFailed'),
                            )
                            return
                          }
                          onAccepted?.(next)
                          setTick((n) => n + 1)
                        } finally {
                          setBusyId(null)
                        }
                      })()
                    }}
                  />
                  <SettingsActionRow
                    title={t('chrome.home.proposalReject')}
                    testId={`remote-proposal-reject-${row.id}`}
                    disabled={busyId === row.id}
                    onClick={() => {
                      rejectRemoteProposal(row.id)
                      setTick((n) => n + 1)
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
        )}
      </Modal>
    </div>
  )
}
