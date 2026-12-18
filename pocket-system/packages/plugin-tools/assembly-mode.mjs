/** Commercial-unit tests run only when SEPZOK_ASSEMBLY_ROOT is set. */
export const OPEN_ONLY_SKIP_REASON = 'open-only mode: no assembly root'

export function assemblyRootFromEnv() {
  const raw = process.env.SEPZOK_ASSEMBLY_ROOT
  if (raw == null) return null
  const trimmed = raw.trim()
  return trimmed === '' ? null : trimmed
}

/**
 * @param {typeof import('node:test').it} it
 */
export function itAssembledFrom(it) {
  if (assemblyRootFromEnv()) return it
  return (name, options, fn) => {
    if (typeof options === 'function' || options === undefined) {
      return it(name, { skip: OPEN_ONLY_SKIP_REASON }, options)
    }
    const opts = options && typeof options === 'object' ? { ...options } : {}
    if (!opts.skip) opts.skip = OPEN_ONLY_SKIP_REASON
    return it(name, opts, fn)
  }
}
