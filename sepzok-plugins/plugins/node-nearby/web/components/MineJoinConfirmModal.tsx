import { useState } from 'react'
import { Modal } from '../../../../src/components/Modal'
import { useT } from '../../../../src/lib/i18n/react'
import { pickFriendlyDeviceName } from '../../../../src/lib/replicaBridge.ts'

export type MineJoinConfirmTarget = {
  deviceId: string
  suggestedName: string
  origin?: string
  anonymousId?: string
}

type Props = {
  target: MineJoinConfirmTarget
  onCancel: () => void
  onConfirm: (name: string) => void
  busy?: boolean
}

function initialSuggestName(target: MineJoinConfirmTarget): string {
  return pickFriendlyDeviceName({
    candidates: [target.suggestedName],
    rejectIds: [target.deviceId, target.anonymousId, target.origin],
    skipShortCode: true,
  })
}

/**
 * Kid-clear safety gate: name the device + explicit 「是我的」before mine join.
 */
export function MineJoinConfirmModal({
  target,
  onCancel,
  onConfirm,
  busy,
}: Props) {
  const t = useT()
  const [name, setName] = useState(() => initialSuggestName(target))
  const trimmed = name.trim()

  return (
    <Modal
      className="decision-surface"
      title={t('settings.mineDevices.confirmTitle')}
      confirmLabel={t('settings.mineDevices.confirmJoin')}
      cancelLabel={t('settings.mineDevices.confirmCancel')}
      confirmDisabled={!trimmed || busy === true}
      confirmTestId="mine-join-confirm-submit"
      busy={busy}
      onCancel={onCancel}
      onConfirm={() => {
        if (!trimmed || busy) return
        onConfirm(trimmed)
      }}
    >
      <div
        data-testid="mine-join-confirm-modal"
        data-mine-join-origin={target.origin || ''}
        data-mine-join-device={target.deviceId}
      >
        <p className="field-hint" data-testid="mine-join-confirm-body">
          {t('settings.mineDevices.confirmBody')}
        </p>
        <p className="field-hint" data-testid="mine-join-sync-boundary">
          {t('settings.mineDevices.syncBoundary')}
        </p>
        <label className="field-hint">
          {t('settings.mineDevices.nameLabel')}
          <input
            type="text"
            className="field"
            data-testid="mine-join-confirm-name"
            placeholder={t('settings.mineDevices.namePlaceholder')}
            value={name}
            autoFocus
            maxLength={64}
            onChange={(e) => setName(e.target.value.slice(0, 64))}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && trimmed && !busy) {
                e.preventDefault()
                onConfirm(trimmed)
              }
            }}
          />
        </label>
      </div>
    </Modal>
  )
}
