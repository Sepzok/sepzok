/**
 * SaaS home directory — never falls back to desk sepzok-data.
 */
import { homedir } from 'node:os'
import { join, resolve, relative, isAbsolute } from 'node:path'
import { resolvePocketDataDirForHost } from '../../../scripts/lib/sepzok-data-dir.mjs'

export const SAAS_HOME_ENV = 'SEPZOK_SAAS_HOME'

/**
 * @param {NodeJS.ProcessEnv} [env]
 * @param {string} [home]
 * @param {NodeJS.Platform} [platform]
 */
export function resolveSaasHome(
  env = process.env,
  home = homedir(),
  platform = process.platform,
) {
  const override = String(env[SAAS_HOME_ENV] || '').trim()
  if (override) return resolve(override)
  if (platform === 'darwin') {
    return join(home, 'Library', 'Application Support', 'sepzok-saas')
  }
  const xdg = String(env.XDG_DATA_HOME || '').trim()
  if (xdg) return join(xdg, 'sepzok-saas')
  return join(home, '.local', 'share', 'sepzok-saas')
}

/**
 * Desk product data root (sepzok-data).
 * @param {NodeJS.ProcessEnv} [env]
 * @param {string} [home]
 */
export function resolveDeskDataRoot(env = process.env, home = homedir()) {
  return resolvePocketDataDirForHost('macos', env, home)
}

/**
 * True when candidate is desk root or lives under it.
 * @param {string} candidate
 * @param {string} deskRoot
 */
export function isUnderDeskData(candidate, deskRoot) {
  const c = resolve(candidate)
  const d = resolve(deskRoot)
  if (c === d) return true
  const rel = relative(d, c)
  return rel !== '' && !rel.startsWith('..') && !isAbsolute(rel)
}

/**
 * @param {string} saasHome
 * @param {NodeJS.ProcessEnv} [env]
 * @param {string} [home]
 * @returns {{ ok: true, home: string } | { ok: false, error: string }}
 */
export function assertSaasHomeAllowed(saasHome, env = process.env, home = homedir()) {
  const resolved = resolve(saasHome)
  let desk
  try {
    desk = resolveDeskDataRoot(env, home)
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err)
    return { ok: false, error: msg }
  }
  if (isUnderDeskData(resolved, desk)) {
    return {
      ok: false,
      error: `SaaS 目录不能使用桌上 sepzok-data（拒绝 ${resolved}；桌上根 ${desk}）`,
    }
  }
  return { ok: true, home: resolved }
}

/**
 * @param {string} dataRoot
 * @param {NodeJS.ProcessEnv} [env]
 * @param {string} [home]
 */
export function assertDataRootAllowed(dataRoot, env = process.env, home = homedir()) {
  let desk
  try {
    desk = resolveDeskDataRoot(env, home)
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err)
    return { ok: false, error: msg }
  }
  if (isUnderDeskData(dataRoot, desk)) {
    return {
      ok: false,
      error: `服务数据目录不能落在桌上 sepzok-data（拒绝 ${resolve(dataRoot)}）`,
    }
  }
  return { ok: true }
}
