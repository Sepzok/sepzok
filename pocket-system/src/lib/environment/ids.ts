import {
  EnvironmentError,
  type EnvIdString,
  type ParsedEnvId,
} from './types.ts'
import { parseEnvIdViaContributions } from '../capability/contributions.ts'
import { requiresPeerEnvPlugin } from './peerEnvGate.ts'

export type { EnvIdString, ParsedEnvId } from './types.ts'

export const LOCAL_ENV_ID = 'local' as const
export const OFFICIAL_CLOUD_PROVIDER_ID = 'sepzok-official' as const
const CLOUD_PREFIX = 'cloud:' as const

export function formatEnvId(parsed: ParsedEnvId): EnvIdString {
  if (parsed.kind === 'local') return LOCAL_ENV_ID
  if (parsed.kind === 'peer') {
    throw new EnvironmentError(
      'peer_unavailable',
      '对端环境绑定需要互联插件',
    )
  }
  const providerId = parsed.providerId.trim()
  if (!providerId) {
    throw new EnvironmentError('bad_env', 'cloud env requires providerId')
  }
  return `${CLOUD_PREFIX}${providerId}`
}

export function cloudEnvId(
  providerId: string = OFFICIAL_CLOUD_PROVIDER_ID,
): EnvIdString {
  return formatEnvId({ kind: 'cloud', providerId })
}

/** Parse env id. Illegal shapes throw (no silent local fallback). */
export function parseEnvId(raw: unknown): ParsedEnvId {
  if (raw === 'local' || raw === LOCAL_ENV_ID) return { kind: 'local' }
  if (typeof raw !== 'string') {
    throw new EnvironmentError('bad_env', 'envId must be a string')
  }
  const s = raw.trim()
  if (!s) throw new EnvironmentError('bad_env', 'envId empty')
  if (s === 'local') return { kind: 'local' }
  if (s.startsWith(CLOUD_PREFIX)) {
    const providerId = s.slice(CLOUD_PREFIX.length).trim()
    if (!providerId) {
      throw new EnvironmentError('bad_env', 'cloud envId missing providerId')
    }
    return { kind: 'cloud', providerId }
  }
  const fromProvider = parseEnvIdViaContributions(s)
  if (fromProvider) return fromProvider
  if (requiresPeerEnvPlugin(s)) {
    throw new EnvironmentError(
      'peer_unavailable',
      '对端环境 id 需要互联插件',
    )
  }
  throw new EnvironmentError('bad_env', `unrecognized envId: ${s}`)
}

export function isEnvIdString(raw: unknown): raw is EnvIdString {
  try {
    parseEnvId(raw)
    return true
  } catch {
    return false
  }
}
