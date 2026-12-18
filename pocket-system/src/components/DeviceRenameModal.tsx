import { useState } from 'react'
import { useT } from '../lib/i18n/react'
import { Modal } from './Modal'
import { TextInput } from './Field'

type Props = {
  name: string
  onCancel: () => void
  onConfirm: (name: string) => void
}

/** Shared rename dialog for mine-circle devices. */
export function DeviceRenameModal({ name, onCancel, onConfirm }: Props) {
  const t = useT()
  const [value, setValue] = useState(name)
  const trimmed = value.trim()
  return (
    <Modal
      title={t('chrome.home.renameDeviceTitle')}
      confirmTestId="device-rename-confirm-ok"
      confirmDisabled={!trimmed}
      onCancel={onCancel}
      onConfirm={() => {
        if (trimmed) onConfirm(trimmed)
      }}
    >
      <TextInput
        data-testid="device-rename-input"
        value={value}
        maxLength={32}
        autoFocus
        placeholder={t('settings.mineDevices.namePlaceholder')}
        onChange={(e) => setValue(e.target.value)}
      />
    </Modal>
  )
}
