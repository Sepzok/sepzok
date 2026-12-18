import {
  LOCAL_ENV_ID,
  type EnvIdString,
} from '../../../src/lib/environment/ids.ts'
import { EnvironmentError } from '../../../src/lib/environment/types.ts'
import type { AppBinding } from '../../../src/lib/meshBridge.ts'
import { peerEnvId } from './environment/peerEnv.ts'

export function meshPeerEnvIdFromOrigin(origin: string): EnvIdString {
  return peerEnvId(origin)
}

export function meshEnvIdForHomeScope(
  scope: 'mine' | 'linked' | 'local' | 'cloud',
  opts?: { peerOrigin?: string; cloudProviderId?: string },
): EnvIdString {
  if (scope === 'mine' || scope === 'local' || scope === 'cloud') return LOCAL_ENV_ID
  const origin = String(opts?.peerOrigin || '').trim()
  if (!origin) {
    throw new EnvironmentError('unbound_peer', 'linked scope requires a selected peer origin')
  }
  return peerEnvId(origin)
}

export function meshBindingForPeerOrigin(peerOrigin: string): AppBinding {
  return { envId: peerEnvId(peerOrigin) }
}