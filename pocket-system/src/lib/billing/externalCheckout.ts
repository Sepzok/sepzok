export type SubscribeOutcome =
  | { kind: 'opened' }
  | { kind: 'failed'; error: unknown }

/** Whether this build can open an external card checkout (commercial intl plugin replaces). */
export async function externalCheckoutAvailable(): Promise<boolean> {
  return false
}

/** Account settings rows for external checkout (commercial overseas IAP plugin replaces). */
export function externalCheckoutAccountRowsVisible(_health: {
  paymentProvider: string
  billingAccess?: 'open' | 'closed'
}): boolean {
  return false
}

export async function openExternalCheckout(): Promise<SubscribeOutcome> {
  return { kind: 'failed', error: new Error('external checkout unavailable') }
}

export async function openExternalBillingPortal(): Promise<
  { url: string } | { error: unknown }
> {
  return { error: new Error('external billing portal unavailable') }
}

export type TrialActivationPreview =
  | { trialing: false }
  | {
      trialing: true
      planId: string
      daysRemaining: number
      amount: string
      currency: string
      interval: 'day' | 'week' | 'month' | 'year'
      frequency: number
      consentPending: boolean
    }

/** Open build: no card trial. The overseas billing plugin replaces this. */
export async function loadTrialActivationPreview(): Promise<TrialActivationPreview> {
  return { trialing: false }
}

/** Open build: activation is not available. The overseas billing plugin replaces this. */
export async function activateTrialSubscription(): Promise<
  { ok: true } | { ok: false; error: unknown }
> {
  return { ok: false, error: new Error('trial activation unavailable') }
}