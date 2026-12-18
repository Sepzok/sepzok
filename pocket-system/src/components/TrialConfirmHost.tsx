import { useCallback, useEffect, useRef, useState } from 'react'
import type { PocketApp } from '../types'
import {
  formatTrialExpiry,
  saveSkipOpenTrialConfirm,
  shouldSkipTrialOpenConfirm,
  trialOpenConfirmBodyKey,
} from '../lib/officialTemplates/trial.ts'
import { useT } from '../lib/i18n/react'
import { Modal } from './Modal'
import { RememberAskCard } from './RememberAskCard'
import { REMEMBER_CHOICE_DEFAULT } from '../lib/rememberedChoices.ts'

type OpenState = {
  kind: 'open'
  app: PocketApp
  expiresAt: number
  resolve: (ok: boolean) => void
}

type ResetState = {
  kind: 'reset'
  one?: boolean
  name?: string
  resolve: (ok: boolean) => void
}

type PendingState = OpenState | ResetState

let pushConfirm: ((state: PendingState) => void) | null = null

/**
 * Confirm before opening a trial. Honors skip preference; returns true when
 * host UI is unavailable (same as former window.confirm absence).
 */
export function requestTrialOpenConfirm(app: PocketApp): Promise<boolean> {
  if (shouldSkipTrialOpenConfirm(app)) return Promise.resolve(true)
  const origin = app.origin
  if (origin?.type !== 'official-trial') return Promise.resolve(true)
  return new Promise((resolve) => {
    if (!pushConfirm) {
      resolve(true)
      return
    }
    pushConfirm({
      kind: 'open',
      app,
      expiresAt: origin.expiresAt,
      resolve,
    })
  })
}

/** Confirm before resetting all trial apps. No skip preference. */
export function requestTrialResetConfirm(): Promise<boolean> {
  return new Promise((resolve) => {
    if (!pushConfirm) {
      resolve(true)
      return
    }
    pushConfirm({ kind: 'reset', resolve })
  })
}

/** Confirm before resetting one trial app. No skip preference. */
export function requestTrialResetOneConfirm(name: string): Promise<boolean> {
  return new Promise((resolve) => {
    if (!pushConfirm) {
      resolve(true)
      return
    }
    pushConfirm({ kind: 'reset', one: true, name: name.trim(), resolve })
  })
}

export function TrialConfirmHost() {
  const t = useT()
  const [pending, setPending] = useState<PendingState | null>(null)
  const [skipRemind, setSkipRemind] = useState(REMEMBER_CHOICE_DEFAULT)
  const pendingRef = useRef(pending)
  const skipRemindRef = useRef(skipRemind)
  pendingRef.current = pending
  skipRemindRef.current = skipRemind

  useEffect(() => {
    pushConfirm = (state) => {
      setSkipRemind(REMEMBER_CHOICE_DEFAULT)
      setPending((prev) => {
        prev?.resolve(false)
        return state
      })
    }
    return () => {
      pushConfirm = null
    }
  }, [])

  const finish = useCallback((ok: boolean) => {
    const current = pendingRef.current
    if (!current) return
    if (ok && current.kind === 'open' && skipRemindRef.current) {
      saveSkipOpenTrialConfirm(true)
    }
    current.resolve(ok)
    pendingRef.current = null
    setPending((prev) => (prev === current ? null : prev))
    setSkipRemind(REMEMBER_CHOICE_DEFAULT)
  }, [])

  if (!pending) return null

  if (pending.kind === 'reset') {
    const one = pending.one === true
    return (
      <Modal
        className="decision-surface"
        title={
          one
            ? t('library.trial.resetOneTitle', { name: pending.name || '' })
            : t('library.trial.resetTitle')
        }
        danger
        confirmLabel={
          one ? t('library.trial.resetOne') : t('library.trial.reset')
        }
        onCancel={() => finish(false)}
        onConfirm={() => finish(true)}
      >
        <p>
          {one
            ? t('library.trial.resetOneConfirm')
            : t('library.trial.resetConfirm')}
        </p>
      </Modal>
    )
  }

  const date = formatTrialExpiry(pending.expiresAt)
  const bodyKey = trialOpenConfirmBodyKey(pending.expiresAt)

  return (
    <RememberAskCard
      placement="host"
      title={t('library.trial.confirmOpenTitle')}
      remember={{
        checked: skipRemind,
        label: t('library.trial.skipOpenConfirm'),
        onChange: setSkipRemind,
      }}
      confirmLabel={t('library.trial.confirmOpenAction')}
      cancelLabel={t('prompts.modal.cancel')}
      onConfirm={() => finish(true)}
      onCancel={() => finish(false)}
    >
      <p>{t(bodyKey, { name: pending.app.name, date })}</p>
    </RememberAskCard>
  )
}
