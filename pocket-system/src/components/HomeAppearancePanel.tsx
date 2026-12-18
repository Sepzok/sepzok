import { useState } from 'react'
import { SettingsGroup } from './SettingsGroup'
import { SkinPicker } from './SkinPicker'
import { HostToast } from './HostToast'
import { useT } from '../lib/i18n/react'

interface Props {
  onHomeChanged?: () => void
}

/** Builtin theme swatches only — no AI / import create path. */
export function HomeAppearancePanel({ onHomeChanged }: Props) {
  const t = useT()
  const [skinRefresh, setSkinRefresh] = useState(0)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  return (
    <div className="settings-stack home-appearance-panel">
      <HostToast message={message} onDismiss={() => setMessage('')} />
      <HostToast message={error} tone="error" onDismiss={() => setError('')} />

      <SettingsGroup footer={t('settings.nav.homeAppearance.preview')}>
        <SkinPicker
          variant="list"
          builtinOnly
          refreshToken={skinRefresh}
          onSelected={(_id, warning) => {
            onHomeChanged?.()
            setSkinRefresh((n) => n + 1)
            if (warning) setMessage(warning)
          }}
          onError={setError}
        />
      </SettingsGroup>
    </div>
  )
}
