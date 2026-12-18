import type { TrialActivationPreview } from './externalCheckout.ts'
import { onBillingReturn } from './billingReturn.ts'

export type TrialRowMode = 'subscribe' | 'activate' | 'consent'

export type TrialPreviewState =
  | { phase: 'loading' }
  | { phase: 'error'; messageKey: string }
  | { phase: 'ready'; preview: TrialActivationPreview }

/** One account per subscription. A return can arrive before the initial read finishes. */
export function watchTrialPreview(
  load: () => Promise<TrialActivationPreview>,
  publish: (state: TrialPreviewState) => void,
  subscribe = onBillingReturn,
) {
  let generation = 0
  let disposed = false
  const refresh = async () => {
    if (disposed) return
    const request = ++generation
    publish({ phase: 'loading' })
    let preview: TrialActivationPreview
    try {
      preview = acceptTrialActivationPreview(await load())
    } catch (err) {
      if (request === generation) {
        publish({
          phase: 'error',
          messageKey: trialActivationErrorKey(err) ?? 'settings.cloud.account.endTrialPreviewFail',
        })
      }
      return
    }
    if (request === generation) publish({ phase: 'ready', preview })
  }
  const unsubscribe = subscribe(refresh)
  void refresh()
  return {
    refresh,
    dispose() {
      disposed = true
      generation++
      unsubscribe()
    },
  }
}

type Translator = (key: string, vars?: Record<string, string | number>) => string

const TRIAL_PLAN_LABEL_KEYS: Record<string, string> = {
  starter: 'studio.points.plan.starter',
  pro: 'studio.points.plan.pro',
  advanced: 'studio.points.plan.advanced',
}

const TRIAL_INTERVALS = new Set(['day', 'week', 'month', 'year'])

/** Subscribe stays the row until a trialing preview is in hand. Consent never charges here. */
export function trialRowMode(preview: TrialActivationPreview | null): TrialRowMode {
  if (!preview || preview.trialing !== true) return 'subscribe'
  if (preview.consentPending) return 'consent'
  return 'activate'
}

export function trialPlanPhrase(planId: string, t: Translator): string {
  if (Object.prototype.hasOwnProperty.call(TRIAL_PLAN_LABEL_KEYS, planId)) {
    return t(TRIAL_PLAN_LABEL_KEYS[planId])
  }
  if (!planId) return ''
  return planId.charAt(0).toUpperCase() + planId.slice(1)
}

/** Fail closed: a charge row needs the server preview fields intact. */
export function acceptTrialActivationPreview(raw: unknown): TrialActivationPreview {
  if (!raw || typeof raw !== 'object') {
    throw Object.assign(new Error('trial preview unavailable'), { code: 'preview_unavailable' })
  }
  const row = raw as Record<string, unknown>
  if (row.trialing === false) return { trialing: false }
  if (row.trialing !== true) {
    throw Object.assign(new Error('trial preview unavailable'), { code: 'preview_unavailable' })
  }
  const interval = row.interval
  const frequency = row.frequency
  const amount = row.amount
  const currency = row.currency
  const daysRemaining = row.daysRemaining
  const planId = row.planId
  const consentPending = row.consentPending
  if (
    typeof interval !== 'string' ||
    !TRIAL_INTERVALS.has(interval) ||
    typeof frequency !== 'number' ||
    !Number.isInteger(frequency) ||
    frequency < 1 ||
    typeof amount !== 'string' ||
    !/^\d+(\.\d+)?$/.test(amount) ||
    typeof currency !== 'string' ||
    !/^[A-Z]{3}$/.test(currency) ||
    typeof daysRemaining !== 'number' ||
    !Number.isInteger(daysRemaining) ||
    daysRemaining < 0 ||
    typeof planId !== 'string' ||
    !planId.trim() ||
    typeof consentPending !== 'boolean'
  ) {
    throw Object.assign(new Error('trial preview unavailable'), { code: 'preview_unavailable' })
  }
  return {
    trialing: true,
    planId: planId.trim(),
    daysRemaining,
    amount,
    currency,
    interval: interval as 'day' | 'week' | 'month' | 'year',
    frequency,
    consentPending,
  }
}

export function trialCyclePhrase(
  interval: 'day' | 'week' | 'month' | 'year',
  frequency: number,
  t: Translator,
): string {
  if (frequency === 1 && interval === 'month') return t('settings.cloud.account.endTrialPerMonth')
  if (frequency === 1 && interval === 'year') return t('settings.cloud.account.endTrialPerYear')
  if (frequency === 1 && interval === 'week') return t('settings.cloud.account.endTrialPerWeek')
  if (frequency === 1 && interval === 'day') return t('settings.cloud.account.endTrialPerDay')
  if (interval === 'month') {
    return t('settings.cloud.account.endTrialPerNMonth', { count: frequency })
  }
  if (interval === 'year') {
    return t('settings.cloud.account.endTrialPerNYear', { count: frequency })
  }
  if (interval === 'week') {
    return t('settings.cloud.account.endTrialPerNWeek', { count: frequency })
  }
  return t('settings.cloud.account.endTrialPerNDay', { count: frequency })
}

export function formatTrialPrice(amount: string, currency: string): string {
  const value = Number(amount)
  if (!Number.isFinite(value)) return `${amount} ${currency}`
  try {
    return new Intl.NumberFormat(undefined, { style: 'currency', currency }).format(value)
  } catch {
    return `${amount} ${currency}`
  }
}

const TRIAL_ACTIVATION_ERROR_KEYS: Record<string, string> = {
  no_payment_method: 'settings.cloud.account.endTrialNoMethod',
  consent_required: 'settings.cloud.account.endTrialConsent',
  payment_failed: 'settings.cloud.account.endTrialPayFailed',
  trial_ambiguous: 'settings.cloud.account.endTrialAmbiguous',
  not_trialing: 'settings.cloud.account.endTrialNone',
  preview_unavailable: 'settings.cloud.account.endTrialPreviewFail',
  unknown_price: 'settings.cloud.account.endTrialPreviewFail',
  unsupported_currency: 'settings.cloud.account.endTrialPreviewFail',
}

export function trialActivationErrorKey(err: unknown): string | null {
  if (!err || typeof err !== 'object' || !('code' in err)) return null
  const code = (err as { code?: unknown }).code
  if (typeof code !== 'string' || !Object.prototype.hasOwnProperty.call(TRIAL_ACTIVATION_ERROR_KEYS, code)) {
    return null
  }
  return TRIAL_ACTIVATION_ERROR_KEYS[code]
}
