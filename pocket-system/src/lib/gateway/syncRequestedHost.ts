import type { CapabilityRequest } from '../../types'
import { rewriteOfficialConnectionId } from '../capability/officialConnectionIds.ts'
import {
  syncHostLlmToGatewayIfReady,
  type SyncLlmOutcome,
} from './syncLlm'
import {
  syncHostSlmToGatewayIfReady,
  type SyncSlmOutcome,
} from './syncSlm'
import {
  syncHostSpeechToGatewayIfReady,
  type SyncSpeechOutcome,
} from './syncSpeech'
import {
  syncHostWebSearchToGatewayIfReady,
  type SyncWebSearchOutcome,
} from './syncWebSearch'

export type HostSyncConnectionId =
  | 'sepzok-llm'
  | 'sepzok-reply'
  | 'sepzok-speech'
  | 'sepzok-web'

const HOST_SYNC_IDS: HostSyncConnectionId[] = [
  'sepzok-llm',
  'sepzok-reply',
  'sepzok-speech',
  'sepzok-web',
]

/** Which built-in host connections this app asked for. */
export function hostConnectionsToSync(
  requests?: CapabilityRequest[] | undefined,
): HostSyncConnectionId[] {
  if (!requests?.length) return []
  const ids = new Set(
    requests
      .map((r) => rewriteOfficialConnectionId(r.connectionId?.trim()))
      .filter(Boolean),
  )
  return HOST_SYNC_IDS.filter((id) => ids.has(id))
}

export type SyncRequestedHostOutcome = {
  llm?: SyncLlmOutcome
  slm?: SyncSlmOutcome
  speech?: SyncSpeechOutcome
  web?: SyncWebSearchOutcome
}

/**
 * Push host AI / speech / web into the device gateway when the app
 * requested those connections. Skips (does not throw) when prereqs
 * are missing — caller decides whether to surface the skip.
 */
export async function syncRequestedHostConnections(
  requests?: CapabilityRequest[],
): Promise<SyncRequestedHostOutcome> {
  const wanted = hostConnectionsToSync(requests)
  const out: SyncRequestedHostOutcome = {}
  if (wanted.includes('sepzok-llm')) {
    out.llm = await syncHostLlmToGatewayIfReady()
  }
  if (wanted.includes('sepzok-reply')) {
    out.slm = await syncHostSlmToGatewayIfReady()
  }
  if (wanted.includes('sepzok-speech')) {
    out.speech = await syncHostSpeechToGatewayIfReady()
  }
  if (wanted.includes('sepzok-web')) {
    out.web = await syncHostWebSearchToGatewayIfReady()
  }
  return out
}
