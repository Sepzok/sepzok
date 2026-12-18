/** Host-side sepzok.cloud.capability. Live library methods are retired. */

import { cloudCapLibraryRetired } from '../cloud/capability/errors.ts'

export type CloudCapBridgeRequest = {
  source: 'sepzok-cloud-cap'
  type: 'request'
  id: number
  method: string
  params?: Record<string, unknown>
}

export function isCloudCapBridgeRequest(data: unknown): data is CloudCapBridgeRequest {
  if (!data || typeof data !== 'object') return false
  const row = data as Record<string, unknown>
  return row.source === 'sepzok-cloud-cap' && row.type === 'request' && typeof row.id === 'number'
}

/** Library and process methods no longer run. getApiBase stays on sepzok.cloud. */
export async function handleCloudCapBridgeRequest(
  _req: CloudCapBridgeRequest,
): Promise<never> {
  throw cloudCapLibraryRetired()
}
