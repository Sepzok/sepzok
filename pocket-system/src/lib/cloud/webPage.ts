import type { SharedPageSnapshot } from '../webPage.ts'
import { businessApi } from './providers/api-client.ts'

export { formatPageFetchError } from '../webPage.ts'

export async function fetchSharedPage(url: string): Promise<SharedPageSnapshot> {
  return businessApi<SharedPageSnapshot>('web_search', '/v1/web-page', {
    method: 'POST',
    body: JSON.stringify({ url }),
  })
}
