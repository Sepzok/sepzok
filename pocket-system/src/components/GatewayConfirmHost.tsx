import { useCallback, useEffect, useState } from 'react'
import { Modal } from '../components/Modal'
import { useT } from '../lib/i18n/react'

interface ConfirmState {
  summary: string
  connectionId: string
  name: string
  principal: string
  resolve: (ok: boolean) => void
}

let pushConfirm: ((state: ConfirmState) => void) | null = null

export function requestUserConfirm(payload: {
  summary: string
  connectionId: string
  name: string
  principal: string
}): Promise<boolean> {
  return new Promise((resolve) => {
    if (!pushConfirm) {
      resolve(false)
      return
    }
    pushConfirm({ ...payload, resolve })
  })
}

export function GatewayConfirmHost() {
  const t = useT()
  const [pending, setPending] = useState<ConfirmState | null>(null)

  useEffect(() => {
    pushConfirm = (state) => setPending(state)
    return () => {
      pushConfirm = null
    }
  }, [])

  const finish = useCallback((ok: boolean) => {
    pending?.resolve(ok)
    setPending(null)
  }, [pending])

  if (!pending) return null

  const principalDisplay = pending.principal.startsWith('app:')
    ? t('prompts.gatewayConfirm.principalAppPrefix', {
        appId: pending.principal.slice('app:'.length),
      })
    : pending.principal

  return (
    <Modal
      className="decision-surface"
      title={t('prompts.gatewayConfirm.title')}
      danger
      confirmLabel={t('prompts.gatewayConfirm.confirm')}
      onCancel={() => finish(false)}
      onConfirm={() => finish(true)}
    >
      <p>{pending.summary}</p>
      <p className="field-hint">
        {t('prompts.gatewayConfirm.from', { principal: principalDisplay })}
        <br />
        {t('prompts.gatewayConfirm.action', { name: pending.name })}
      </p>
    </Modal>
  )
}
