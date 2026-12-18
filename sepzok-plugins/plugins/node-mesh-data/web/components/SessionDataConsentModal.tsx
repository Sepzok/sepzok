import { useEffect, useState } from 'react'
import { Modal } from '../../../../src/components/Modal'
import { useT } from '../../../../src/lib/i18n/react'
import {
  bindSessionDataConsent,
  bindSessionDataSpacePick,
} from '../../../../src/lib/meshBridge.ts'

type ConsentState = {
  appName: string
  spaceName: string
  allowWrite: boolean
  resolve: (ok: boolean) => void
} | null

type SpacePickState = {
  spaces: { id: string; name: string }[]
  resolve: (id: string | null) => void
} | null

export function SessionDataConsentModal() {
  const t = useT()
  const [consent, setConsent] = useState<ConsentState>(null)
  const [spacePick, setSpacePick] = useState<SpacePickState>(null)

  useEffect(() => {
    bindSessionDataConsent((opts) => {
      return new Promise((resolve) => {
        setConsent({ ...opts, resolve })
      })
    })
    bindSessionDataSpacePick((spaces) => {
      return new Promise((resolve) => {
        if (spaces.length === 0) {
          resolve(null)
          return
        }
        if (spaces.length === 1) {
          resolve(spaces[0]!.id)
          return
        }
        setSpacePick({ spaces, resolve })
      })
    })
    return () => {
      bindSessionDataConsent(null)
      bindSessionDataSpacePick(null)
    }
  }, [])

  if (spacePick) {
    return (
      <Modal
        className="decision-surface"
        title={t('settings.mineDevices.sessionSpacePickTitle')}
        cancelLabel={t('settings.mineDevices.sensorDeny')}
        onCancel={() => {
          const r = spacePick.resolve
          setSpacePick(null)
          r(null)
        }}
      >
        <div data-testid="session-data-space-pick">
          <p className="field-hint">
            {t('settings.mineDevices.sessionSpacePickBody')}
          </p>
          <ul className="mine-devices-list">
            {spacePick.spaces.map((s) => (
              <li key={s.id}>
                <button
                  type="button"
                  className="btn btn-secondary"
                  data-testid={`session-data-space-${s.id}`}
                  onClick={() => {
                    const r = spacePick.resolve
                    setSpacePick(null)
                    r(s.id)
                  }}
                >
                  {s.name}
                </button>
              </li>
            ))}
          </ul>
        </div>
      </Modal>
    )
  }

  if (!consent) return null

  const mode = consent.allowWrite
    ? t('settings.mineDevices.sessionConsentModify')
    : t('settings.mineDevices.sessionConsentView')
  const body = t('settings.mineDevices.sessionConsentBody', {
    app: consent.appName,
    space: consent.spaceName,
    mode,
  })

  return (
    <Modal
      className="decision-surface"
      title={t('settings.mineDevices.sessionConsentTitle')}
      confirmLabel={t('settings.mineDevices.sensorAllow')}
      cancelLabel={t('settings.mineDevices.sensorDeny')}
      onConfirm={() => {
        const r = consent.resolve
        setConsent(null)
        r(true)
      }}
      onCancel={() => {
        const r = consent.resolve
        setConsent(null)
        r(false)
      }}
    >
      <div data-testid="session-data-consent-modal">
        <p className="field-hint" data-testid="session-data-consent-body">
          {body}
        </p>
      </div>
    </Modal>
  )
}
