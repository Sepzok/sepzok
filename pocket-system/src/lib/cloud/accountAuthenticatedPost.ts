import { storeGranted, appleStoreBuild } from '../billing/testFlightBalance.ts'
import { businessApi } from './providers/api-client.ts'

/** POST on the account business API as the signed-in account. */
export async function accountAuthenticatedPost<T>(
  path: string,
  init?: { body?: string },
): Promise<T> {
  const result = await businessApi<T>('account', path, {
    method: 'POST',
    ...(init?.body ? { body: init.body } : {}),
  })
  if (appleStoreBuild && path === '/v1/store/transactions' &&
      (result as { ok?: boolean } | null)?.ok === true) {
    window.dispatchEvent(new Event(storeGranted))
  }
  return result
}
