// @ts-check

/**
 * Parse argv for `e2e:iter` (narrow iteration runner).
 * @param {string[]} argv
 */
function parseIterArgs(argv) {
  /** @type {{ only: string[], locale: string | null, mode: string | null, preflight: boolean, rest: string[] }} */
  const out = {
    only: [],
    locale: null,
    mode: null,
    preflight: false,
    rest: [],
  }
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]
    if (arg === '--only') {
      out.only = String(argv[++i] || '')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
    } else if (arg === '--locale') {
      out.locale = String(argv[++i] || '').trim() || null
    } else if (arg === '--mode') {
      out.mode = String(argv[++i] || '').trim() || null
    } else if (arg === '--preflight') {
      out.preflight = true
    } else {
      out.rest.push(arg)
    }
  }
  return out
}

/**
 * @param {{ only: string[] }} parsed
 */
function assertHasOnly(parsed) {
  if (!parsed.only || parsed.only.length === 0) {
    throw new Error(
      'e2e:iter requires --only <flowId>[,flowId…]. ' +
        'Iteration must not run the full suite. Example: npm run e2e:iter -- --only create-expense',
    )
  }
}

/**
 * Build argv for `run.mjs` (defaults: fast + zh-CN).
 * @param {ReturnType<typeof parseIterArgs>} parsed
 * @returns {string[]}
 */
function buildRunArgv(parsed) {
  assertHasOnly(parsed)
  const mode = parsed.mode && parsed.mode !== '' ? parsed.mode : 'fast'
  const locale = parsed.locale && parsed.locale !== '' ? parsed.locale : 'zh-CN'
  return [
    '--mode',
    mode,
    '--locale',
    locale,
    '--only',
    parsed.only.join(','),
    ...parsed.rest,
  ]
}

module.exports = {
  parseIterArgs,
  assertHasOnly,
  buildRunArgv,
}
