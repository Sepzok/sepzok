import { parseEnvId, type EnvIdString } from './ids.ts'
import { EnvironmentError, type ParsedEnvId } from './types.ts'

export type EnvAppAddress = {
  env: ParsedEnvId
  packageKey: string
}

export type EnvActionAddress = EnvAppAddress & {
  actionOrPortId: string
}

/** Parse env/{envId}/app/{package_key} */
export function parseEnvAppAddress(raw: string): EnvAppAddress {
  const s = String(raw || '').trim()
  const m = /^env\/(.+)\/app\/(.+)$/.exec(s)
  if (!m) {
    throw new EnvironmentError(
      'bad_address',
      'expected env/{envId}/app/{package_key}',
    )
  }
  const envId = decodeURIComponent(m[1]!) as EnvIdString
  const packageKey = decodeURIComponent(m[2]!).trim()
  if (!packageKey) {
    throw new EnvironmentError('bad_address', 'package_key empty')
  }
  return { env: parseEnvId(envId), packageKey }
}

/** Parse env/{envId}/action/{package_key}/{action_or_port_id} */
export function parseEnvActionAddress(raw: string): EnvActionAddress {
  const s = String(raw || '').trim()
  const m = /^env\/(.+)\/action\/(.+)\/(.+)$/.exec(s)
  if (!m) {
    throw new EnvironmentError(
      'bad_address',
      'expected env/{envId}/action/{package_key}/{action_or_port_id}',
    )
  }
  const envId = decodeURIComponent(m[1]!) as EnvIdString
  const packageKey = decodeURIComponent(m[2]!).trim()
  const actionOrPortId = decodeURIComponent(m[3]!).trim()
  if (!packageKey || !actionOrPortId) {
    throw new EnvironmentError('bad_address', 'action address incomplete')
  }
  return {
    env: parseEnvId(envId),
    packageKey,
    actionOrPortId,
  }
}

export function formatEnvAppAddress(
  envId: EnvIdString,
  packageKey: string,
): string {
  return `env/${encodeURIComponent(envId)}/app/${encodeURIComponent(packageKey.trim())}`
}

export function formatEnvActionAddress(
  envId: EnvIdString,
  packageKey: string,
  actionOrPortId: string,
): string {
  return `env/${encodeURIComponent(envId)}/action/${encodeURIComponent(packageKey.trim())}/${encodeURIComponent(actionOrPortId.trim())}`
}
