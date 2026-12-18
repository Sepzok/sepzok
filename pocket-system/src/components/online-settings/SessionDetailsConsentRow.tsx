import { useEffect, useState } from 'react'
import { SettingsToggleRow } from '../SettingsToggleRow'
import { useT } from '../../lib/i18n/react'
import {
  cloudGrantSessionDetailsConsent,
  cloudRevokeSessionDetailsConsent,
  formatUnknownError,
  getCloudSessionToken,
} from '../../lib/cloud/index.ts'
import {
  isSessionDetailsEnabled,
  setSessionDetailsEnabled,
} from '../../lib/cloud/serviceProfile.ts'

/** Experience-style switch. Consequence copy stays on the row subtitle. */
export function SessionDetailsConsentRow({
  disabled = false,
  onMessage,
  onError,
}: {
  disabled?: boolean
  onMessage?: (msg: string) => void
  onError?: (msg: string) => void
}) {
  const t = useT()
  const [on, setOn] = useState(() => isSessionDetailsEnabled())
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (disabled) {
      setOn(false)
      return
    }
    setOn(isSessionDetailsEnabled())
  }, [disabled])

  return (
    <SettingsToggleRow
      title={t('settings.online.sessionDetails.toggle')}
      hint={t('settings.online.sessionDetails.hint')}
      checked={on}
      disabled={disabled || busy}
      onChange={(next) => {
        void (async () => {
          if (next) {
            setBusy(true)
            try {
              if (getCloudSessionToken()) {
                await cloudGrantSessionDetailsConsent()
              }
              setSessionDetailsEnabled(true)
              setOn(true)
              onMessage?.(t('settings.online.sessionDetails.enabled'))
            } catch (err) {
              const msg = formatUnknownError(err)
              if (onError) onError(msg)
              else onMessage?.(msg)
            } finally {
              setBusy(false)
            }
            return
          }
          setBusy(true)
          try {
            await cloudRevokeSessionDetailsConsent()
          } catch {
            /* local clear still */
          }
          setSessionDetailsEnabled(false)
          setOn(false)
          setBusy(false)
          onMessage?.(t('settings.online.sessionDetails.disabled'))
        })()
      }}
    />
  )
}
