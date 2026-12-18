import { useCallback, useEffect, useState } from 'react'
import { Modal } from './Modal'
import { useT } from '../lib/i18n/react'
import type { StudioLiveLimitReason } from '../lib/studio/session'

type LiveLimitState = {
  projected: number
  limit: number
  reason: StudioLiveLimitReason
  resolve: (ok: boolean) => void
}

let pushLiveLimitConfirm: ((state: LiveLimitState) => void) | null = null

export function requestStudioLiveLimitConfirm(payload: {
  projected: number
  limit: number
  reason: StudioLiveLimitReason
}): Promise<boolean> {
  return new Promise((resolve) => {
    if (!pushLiveLimitConfirm) {
      if (import.meta.env.DEV) {
        console.warn(
          '[pocket] StudioLiveLimitHost is not mounted; live limit confirm declined',
        )
      }
      resolve(false)
      return
    }
    pushLiveLimitConfirm({ ...payload, resolve })
  })
}

function liveLimitBodyKey(reason: StudioLiveLimitReason): string {
  if (reason === 'open') return 'studio.liveLimit.bodyOpen'
  if (reason === 'park') return 'studio.liveLimit.bodyPark'
  return 'studio.liveLimit.bodyRun'
}

export function StudioLiveLimitHost() {
  const t = useT()
  const [pending, setPending] = useState<LiveLimitState | null>(null)

  useEffect(() => {
    pushLiveLimitConfirm = (state) => setPending(state)
    return () => {
      pushLiveLimitConfirm = null
    }
  }, [])

  const finish = useCallback((ok: boolean) => {
    pending?.resolve(ok)
    setPending(null)
  }, [pending])

  if (!pending) return null

  return (
    <Modal
      className="decision-surface"
      title={t('studio.liveLimit.title')}
      confirmLabel={t('studio.liveLimit.confirm')}
      cancelLabel={t('studio.liveLimit.cancel')}
      onCancel={() => finish(false)}
      onConfirm={() => finish(true)}
    >
      <p>
        {t(liveLimitBodyKey(pending.reason), {
          projected: String(pending.projected),
          limit: String(pending.limit),
        })}
      </p>
    </Modal>
  )
}
