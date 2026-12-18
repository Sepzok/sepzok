import type { RewardedPlan } from '../points/rewardedPlan.ts'
import { cloudCreatePayTicket } from '../cloud/index.ts'
import { domesticPayAvailable, openDomesticPricing } from './domesticPay.ts'
import {
  externalCheckoutAvailable,
  openExternalCheckout,
  type SubscribeOutcome as CheckoutOutcome,
} from './externalCheckout.ts'
import { openStoreCheckout, storeCheckoutAvailable, storeSubscribeVisible } from './storeCheckout.ts'

export type SubscribeOutcome = CheckoutOutcome & { granted?: true }
export type StoreSelection = {
  plans?: readonly RewardedPlan[]
  planId?: string
  signal: AbortSignal
  onPickerChange?: (visible: boolean) => void
}

/** Synchronous: the account row must not appear after the other rows have painted. */
export function inAppStoreSubscribeVisible(): boolean {
  return storeSubscribeVisible()
}

/** Whether this build can take a subscription at all. */
export async function subscribeAvailableOnBuild(): Promise<boolean> {
  if (domesticPayAvailable()) return true
  if (await storeCheckoutAvailable()) return true
  return externalCheckoutAvailable()
}

export type SubscribeDeps = {
  domesticAvailable: () => boolean
  createPayTicket: () => Promise<{ ticket: string }>
  openDomesticPricing: (ticket: string) => boolean
  storeAvailable: () => Promise<boolean>
  openStoreCheckout: (selection?: StoreSelection) => Promise<SubscribeOutcome>
  externalCheckout: () => Promise<SubscribeOutcome>
}

export function defaultSubscribeDeps(): SubscribeDeps {
  return {
    domesticAvailable: domesticPayAvailable,
    createPayTicket: cloudCreatePayTicket,
    openDomesticPricing,
    storeAvailable: storeCheckoutAvailable,
    openStoreCheckout,
    externalCheckout: openExternalCheckout,
  }
}

/**
 * Domestic: fetch a pay ticket for the signed-in account first, then open the
 * CN pricing / business-contact page with it. A ticket failure never reaches the plugin.
 * Store checkout is the build that sells inside the store.
 * External checkout is the build that opens a card checkout (intl Paddle only).
 */
export async function openSubscribe(
  deps: SubscribeDeps = defaultSubscribeDeps(),
  selection?: StoreSelection,
): Promise<SubscribeOutcome> {
  try {
    if (selection) {
      if (selection.signal.aborted) return { kind: 'opened' }
      if (!(await deps.storeAvailable())) throw new Error('store unavailable')
      return await deps.openStoreCheckout(selection)
    }
    if (deps.domesticAvailable()) {
      const { ticket } = await deps.createPayTicket()
      if (!deps.openDomesticPricing(ticket)) {
        return { kind: 'failed', error: new Error('domestic pricing did not open') }
      }
      return { kind: 'opened' }
    }
    if (await deps.storeAvailable()) return await deps.openStoreCheckout()
    return await deps.externalCheckout()
  } catch (error) {
    return { kind: 'failed', error }
  }
}