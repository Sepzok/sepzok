import { useEffect, useRef, useState } from 'react'
import { Modal } from '../Modal'
import { SettingsNavRow } from '../SettingsNavRow'
import { formatUnknownError } from '../../lib/cloud/index.ts'
import {
  activateTrialSubscription,
  loadTrialActivationPreview,
  openExternalBillingPortal,
} from '../../lib/billing/externalCheckout.ts'
import {
  watchTrialPreview,
  type TrialPreviewState,
  formatTrialPrice,
  trialActivationErrorKey,
  trialCyclePhrase,
  trialPlanPhrase,
  trialRowMode,
} from '../../lib/billing/trialActivationView.ts'
import { openSubscribe } from '../../lib/billing/subscribeEntry.ts'
import { openExternalUrl, openExternalUrlErrorMessage } from '../../lib/openExternalUrl.ts'
import { useT } from '../../lib/i18n/react'

type Props = {
  accountId: string
  busy: boolean
  setBusy: (busy: boolean) => void
  billingHealthReady: boolean
  externalCheckoutLive: boolean
  planLabel: string
  onError?: (message: string) => void
  onMessage?: (message: string) => void
  reloadCloudMe: () => Promise<void>
}

/** Existing subscribe row. A trialing preview turns the same row into early activation. */
export function TrialSubscribeRow(props: Props) {
  return <AccountTrialRow key={props.accountId} {...props} />
}

function AccountTrialRow({
  accountId,
  busy,
  setBusy,
  billingHealthReady,
  externalCheckoutLive,
  planLabel,
  onError,
  onMessage,
  reloadCloudMe,
}: Props) {
  const t = useT()
  const [state, setState] = useState<TrialPreviewState>({ phase: 'loading' })
  const previewWatch = useRef<ReturnType<typeof watchTrialPreview> | null>(null)
  const trialPreviewPhase = state.phase
  const trialPreview = state.phase === 'ready' ? state.preview : null
  const [trialConfirmOpen, setTrialConfirmOpen] = useState(false)
  const [trialActivateError, setTrialActivateError] = useState<string | null>(null)
  const trialQuotaTimer = useRef<number | null>(null)

  useEffect(() => {
    if (!accountId) return undefined
    const watch = watchTrialPreview(loadTrialActivationPreview, (next) => {
      // A new quote must be confirmed again, even for the same account.
      if (next.phase === 'loading') setTrialConfirmOpen(false)
      setState(next)
    })
    previewWatch.current = watch
    return () => {
      watch.dispose()
      previewWatch.current = null
      if (trialQuotaTimer.current != null) window.clearTimeout(trialQuotaTimer.current)
    }
  }, [accountId])

  const openPortal = () => {
    void (async () => {
      try {
        const portal = await openExternalBillingPortal()
        if ('error' in portal) {
          onError?.(formatUnknownError(portal.error))
          return
        }
        const openErr = openExternalUrlErrorMessage(openExternalUrl(portal.url))
        if (openErr) onError?.(openErr)
      } catch (err) {
        onError?.(formatUnknownError(err))
      }
    })()
  }

  return (
    <>
      <SettingsNavRow
        title={t(
          state.phase === 'error'
            ? 'settings.cloud.account.retry'
            : trialPreview?.trialing
              ? 'settings.cloud.account.endTrial'
              : 'settings.cloud.account.checkout',
        )}
        detail={
          trialPreview?.trialing
            ? trialPreview.consentPending
              ? t('settings.cloud.account.endTrialConsent')
              : t('settings.cloud.account.endTrialDetail', {
                  plan: trialPlanPhrase(trialPreview.planId, t),
                  when:
                    trialPreview.daysRemaining < 1
                      ? t('settings.cloud.account.endTrialSoon')
                      : t('settings.cloud.account.endTrialDays', {
                          count: trialPreview.daysRemaining,
                        }),
                  price: formatTrialPrice(trialPreview.amount, trialPreview.currency),
                  cycle: trialCyclePhrase(trialPreview.interval, trialPreview.frequency, t),
                })
            : state.phase === 'error'
              ? t(state.messageKey)
              : planLabel || undefined
        }
        disabled={
          busy || !billingHealthReady || !externalCheckoutLive || trialPreviewPhase === 'loading'
        }
        onClick={() => {
          if (trialPreviewPhase !== 'ready') {
            if (trialPreviewPhase === 'error') void previewWatch.current?.refresh()
            return
          }
          const mode = trialRowMode(state.preview)
          if (mode === 'consent') {
            openPortal()
            return
          }
          if (mode === 'activate') {
            setTrialActivateError(null)
            setTrialConfirmOpen(true)
            return
          }
          void openSubscribe().then((out) => {
            if (out.kind === 'failed') onError?.(formatUnknownError(out.error))
          })
        }}
      />
      {trialConfirmOpen && trialPreview?.trialing && !trialPreview.consentPending ? (
        <Modal
          title={t('settings.cloud.account.endTrial')}
          busy={busy}
          confirmLabel={t('settings.cloud.account.endTrialConfirm')}
          confirmTestId="end-trial-confirm"
          onCancel={() => {
            if (!busy) setTrialConfirmOpen(false)
          }}
          onConfirm={() => {
            void (async () => {
              setBusy(true)
              try {
                const out = await activateTrialSubscription()
                if (out.ok === false) {
                  const key = trialActivationErrorKey(out.error)
                  const message = key ? t(key) : formatUnknownError(out.error)
                  setTrialActivateError(message)
                  onError?.(message)
                  return
                }
                setTrialActivateError(null)
                setTrialConfirmOpen(false)
                onMessage?.(t('settings.cloud.account.endTrialOk'))
                await reloadCloudMe()
                await previewWatch.current?.refresh()
                if (!previewWatch.current) return
                if (trialQuotaTimer.current != null) {
                  window.clearTimeout(trialQuotaTimer.current)
                }
                const refreshQuota = (delayMs: number, followMs?: number) => {
                  trialQuotaTimer.current = window.setTimeout(() => {
                    void reloadCloudMe()
                    if (followMs != null) refreshQuota(followMs)
                  }, delayMs)
                }
                refreshQuota(2000, 3000)
              } finally {
                setBusy(false)
              }
            })()
          }}
        >
          {trialActivateError ? (
            <p className="field-error" role="alert">
              {trialActivateError}
            </p>
          ) : null}
          <p>
            {t('settings.cloud.account.endTrialConfirmBody', {
              plan: trialPlanPhrase(trialPreview.planId, t),
              price: formatTrialPrice(trialPreview.amount, trialPreview.currency),
              cycle: trialCyclePhrase(trialPreview.interval, trialPreview.frequency, t),
            })}
          </p>
        </Modal>
      ) : null}
    </>
  )
}
