import type { SubscribeOutcome } from './externalCheckout.ts'

/** Store billing is absent until a channel build replaces this module. */
export function storeSubscribeVisible(): boolean {
  return false
}

/** Store billing is absent until a channel build replaces this module. */
export async function storeCheckoutAvailable(): Promise<boolean> {
  return false
}

export async function openStoreCheckout(): Promise<SubscribeOutcome> {
  return { kind: 'failed', error: new Error('store checkout unavailable') }
}
