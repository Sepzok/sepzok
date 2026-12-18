import { currentMineBridge } from '../../../../src/lib/mineBridge.ts'
import { EnvironmentError, type ParsedEnvId } from '../../../../src/lib/environment/types.ts'
import type { EnvIdString } from '../../../../src/lib/environment/ids.ts'

const PEER_PREFIX = 'peer:' as const

function normalizeBondId(raw: string): string {
  const mine = currentMineBridge()
  if (mine) return mine.normalizePeerId(raw)
  return raw.trim()
}

export function peerEnvId(origin: string): EnvIdString {
  const bond = normalizeBondId(origin)
  if (!bond) {
    throw new EnvironmentError('bad_env', 'peer env requires bondId')
  }
  return `${PEER_PREFIX}${bond}`
}

export function formatPeerEnvId(parsed: Extract<ParsedEnvId, { kind: 'peer' }>): EnvIdString {
  return peerEnvId(parsed.bondId)
}

export function parsePeerEnvIdString(raw: string): ParsedEnvId | null {
  const s = raw.trim()
  if (!s.startsWith(PEER_PREFIX)) return null
  const bondId = normalizeBondId(s.slice(PEER_PREFIX.length))
  if (!bondId) {
    throw new EnvironmentError('bad_env', 'peer envId missing bondId')
  }
  return { kind: 'peer', bondId }
}

export function parsePeerEnvIdForProvider(envId: string): { kind: 'peer'; id: string } | null {
  const parsed = parsePeerEnvIdString(envId)
  if (!parsed || parsed.kind !== 'peer') return null
  return { kind: 'peer', id: parsed.bondId }
}