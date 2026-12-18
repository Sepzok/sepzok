import {
  isLightAppConnectionId,
  listLightAppLibrary,
  matchAppForConnection,
} from '../lib/capability/lightAppInvoke.ts'
import { capabilityRequestKey } from '../lib/studio/capabilityLabels.ts'
import type { CapabilityRequest, PocketApp } from '../types'

export type LightAppGrantLabelState = 'resolved' | 'missing'

export type LightAppGrantLabel = {
  name: string
  state: LightAppGrantLabelState
}

/** Installed library name for a pkg: / light: row. Caller description is not a name. */
export function resolveLightAppPeerName(
  apps: readonly PocketApp[],
  connectionId: string,
): LightAppGrantLabel {
  const id = connectionId.trim()
  if (!isLightAppConnectionId(id)) return { name: '', state: 'missing' }
  const name = matchAppForConnection(apps, id)?.name?.trim() || ''
  return name ? { name, state: 'resolved' } : { name: '', state: 'missing' }
}

export async function resolveLightAppGrantLabelMap(
  requests: readonly CapabilityRequest[],
  loadApps: () => Promise<readonly PocketApp[]> = listLightAppLibrary,
): Promise<Map<string, LightAppGrantLabel>> {
  const apps = await loadApps()
  const out = new Map<string, LightAppGrantLabel>()
  for (const req of requests) {
    out.set(
      capabilityRequestKey(req),
      resolveLightAppPeerName(apps, req.connectionId?.trim() || ''),
    )
  }
  return out
}

export function lightAppGrantLabelsEpoch(
  requests: readonly CapabilityRequest[],
): string {
  return requests.map((req) => capabilityRequestKey(req)).join('\n')
}
