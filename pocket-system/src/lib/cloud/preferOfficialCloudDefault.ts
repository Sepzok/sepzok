/**
 * Pack-time default for 自备密钥 first vs 随造云 first.
 *
 * Set `VITE_PREFER_OFFICIAL_CLOUD` on the existing pack (`0`/`own` or
 * `1`/`cloud`), e.g. `npm run shell:release:ops`. Not a second command.
 * Unset follows `DEFAULT_AI_PRIORITY` on commercial / L2 bakes. Official
 * packages stay `'cloud'`. Invalid values fail the build — do not ignore.
 *
 * Vite and the runtime both import this file so the bake is one helper.
 */
export type DefaultAiPriority = 'own' | 'cloud'

/** Repo default when the pack env is unset. `'cloud'` = 随造云优先. */
export const DEFAULT_AI_PRIORITY: DefaultAiPriority = 'cloud'

export const PREFER_OFFICIAL_CLOUD_BUILD_DEFAULT =
  DEFAULT_AI_PRIORITY === 'cloud'

/** `null` = unset (follow bake constant). Throws on unknown tokens. */
export function parsePreferOfficialCloudEnv(
  raw?: string | null,
): boolean | null {
  if (raw == null) return null
  const value = raw.trim()
  if (!value) return null
  const folded = value.toLowerCase()
  if (folded === '0' || folded === 'false' || folded === 'own') return false
  if (folded === '1' || folded === 'true' || folded === 'cloud') return true
  throw new Error(
    `VITE_PREFER_OFFICIAL_CLOUD must be 0|1|own|cloud (got ${JSON.stringify(raw)})`,
  )
}

export function resolvePreferOfficialCloudBake(input: {
  env?: string | null
  isCommercial: boolean
  defaultPriority?: DefaultAiPriority
}): boolean {
  const parsed = parsePreferOfficialCloudEnv(input.env)
  if (parsed !== null) return parsed
  const preferCloud =
    (input.defaultPriority ?? DEFAULT_AI_PRIORITY) === 'cloud'
  return input.isCommercial && preferCloud
}
