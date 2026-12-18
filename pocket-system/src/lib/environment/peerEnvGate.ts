const CLOUD_PREFIX = 'cloud:' as const

/** True when the id shape is reserved for peer env without naming the prefix in core. */
export function requiresPeerEnvPlugin(envId: string): boolean {
  const s = envId.trim()
  if (!s || s === 'local') return false
  if (s.startsWith(CLOUD_PREFIX)) return false
  return s.includes(':')
}