/**
 * Phone side of a LAN pair: show the code and wait until the computer allows it.
 */
import { useEffect, useRef, useState } from 'react'
import { Notice } from '../Notice'
import { SettingsActionRow } from '../SettingsActionRow'
import { SettingsGroup } from '../SettingsGroup'
import { useT } from '../../lib/i18n/react'
import { setCloudEnabled } from '../../lib/cloud/index.ts'
import { completeMineLanPairLogin } from '../../lib/cloud/providers/api-client.ts'
import type { CloudAccount } from '../../lib/cloud/types.ts'
import {
  beginMineLanPair,
  pollMineLanPair,
} from '../../lib/cloud/mineLanPair.ts'

export function MineLanPairPanel({
  apiBase,
  onAccepted,
}: {
  apiBase: string
  onAccepted: (user: CloudAccount) => void | Promise<void>
}) {
  const t = useT()
  const [attempt, setAttempt] = useState(0)
  const [code, setCode] = useState('')
  const [error, setError] = useState('')
  const onAcceptedRef = useRef(onAccepted)
  onAcceptedRef.current = onAccepted

  useEffect(() => {
    const ac = new AbortController()
    let stopped = false
    let timer: ReturnType<typeof setTimeout> | undefined

    const fail = (err: unknown) => {
      if (stopped || ac.signal.aborted) return
      const expired =
        err &&
        typeof err === 'object' &&
        (err as { code?: string }).code === 'expired'
      setError(
        expired
          ? t('settings.online.selfhost.lanExpired')
          : err instanceof Error
            ? err.message
            : t('settings.online.selfhost.lanModeUnknown'),
      )
    }

    const run = async () => {
      setError('')
      setCode('')
      try {
        setCloudEnabled(true)
        const started = await beginMineLanPair(apiBase, ac.signal)
        if (stopped) return
        setCode(started.code)
        const tick = async () => {
          if (stopped) return
          try {
            const poll = await pollMineLanPair(apiBase, started.offerId, ac.signal)
            if (stopped) return
            if (poll.status === 'accepted') {
              const user = await completeMineLanPairLogin(poll)
              if (stopped) return
              await onAcceptedRef.current(user)
              return
            }
            if (Date.now() >= poll.expiresAt) {
              fail(Object.assign(new Error('expired'), { code: 'expired' }))
              return
            }
            timer = setTimeout(() => void tick(), 1000)
          } catch (err) {
            fail(err)
          }
        }
        timer = setTimeout(() => void tick(), 1000)
      } catch (err) {
        fail(err)
      }
    }

    void run()
    return () => {
      stopped = true
      ac.abort()
      if (timer) clearTimeout(timer)
    }
  }, [apiBase, attempt, t])

  return (
    <div className="settings-stack" data-testid="online.mine.lan-pair">
      <SettingsGroup footer={t('settings.online.selfhost.lanHint')}>
        {code ? (
          <p className="mine-lan-code" data-testid="online.mine.lan-code">
            {code}
          </p>
        ) : error ? null : (
          <Notice>{t('settings.online.selfhost.lanStarting')}</Notice>
        )}
      </SettingsGroup>
      {error ? <p className="field-error">{error}</p> : null}
      {error ? (
        <SettingsGroup>
          <SettingsActionRow
            title={t('settings.online.selfhost.lanRetry')}
            onClick={() => setAttempt((n) => n + 1)}
          />
        </SettingsGroup>
      ) : null}
    </div>
  )
}
