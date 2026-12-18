import { useT } from '../lib/i18n/react'
import { Modal } from './Modal'

type Props = {
  name: string
  onCancel: () => void
  onConfirm: () => void
}

/** Shared destructive confirm for removing / forgetting a device. */
export function DeviceRemoveConfirm({ name, onCancel, onConfirm }: Props) {
  const t = useT()
  return (
    <Modal
      className="decision-surface"
      title={t('chrome.home.removeDeviceConfirmTitle')}
      confirmLabel={t('chrome.home.removeDevice')}
      confirmTestId="device-remove-confirm-ok"
      danger
      onCancel={onCancel}
      onConfirm={onConfirm}
    >
      <p data-testid="device-remove-confirm-body">
        {t('chrome.home.removeDeviceConfirmBody', { name })}
      </p>
    </Modal>
  )
}
