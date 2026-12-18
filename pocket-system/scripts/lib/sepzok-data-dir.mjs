import { existsSync, statSync } from 'node:fs'
import { homedir } from 'node:os'
import { basename, dirname, join, resolve } from 'node:path'

/** Home-tree generations, newest first. */
export const DATA_HOME_GENERATIONS = [['.sepzok', 'sepzok-data']]

/** Env overrides, newest first. */
export const DATA_DIR_ENV_KEYS = ['SEPZOK_DATA_DIR']

/** @typedef {'web' | 'macos' | 'windows'} PocketDataHost */

export function isExistingDir(path) {
  try {
    return existsSync(path) && statSync(path).isDirectory()
  } catch {
    return false
  }
}

/**
 * Refuse macOS Application Support container as a product data root.
 * Classic failure: unquoted shell export truncates at the space, or a
 * dirname() of sepzok-data — both poison SEPZOK_DATA_DIR and make
 * sibling sepzok-saas look "under desk".
 * @param {string} root
 * @returns {string} resolved root
 */
export function assertPocketDataRootShape(root) {
  const resolved = resolve(String(root || '').trim())
  if (!resolved || resolved === '.') {
    throw new Error('SEPZOK_DATA_DIR 为空')
  }
  const leaf = basename(resolved)
  if (leaf === 'Application Support') {
    throw new Error(
      `SEPZOK_DATA_DIR 不能是 Application Support 容器（收到 ${resolved}）；应为 …/sepzok-data`,
    )
  }
  // Unquoted shell: …/Application Support/sepzok-data → …/Library/Application
  if (leaf === 'Application' && basename(dirname(resolved)) === 'Library') {
    throw new Error(
      `SEPZOK_DATA_DIR 像被空格截断（收到 ${resolved}）；应为 …/Application Support/sepzok-data`,
    )
  }
  return resolved
}

/**
 * One-way home-tree pick: use `next` if that directory exists (even empty);
 * else `old` if it exists; else `next` as a path (do not mkdir here).
 * @param {string} home
 * @param {string[]} nextParts
 * @param {string[]} oldParts
 */
export function resolveOneWayHomeDir(home, nextParts, oldParts) {
  const next = join(home, ...nextParts)
  const old = join(home, ...oldParts)
  if (!isExistingDir(next) && isExistingDir(old)) return old
  return next
}

/**
 * Multi-generation home-tree pick (newest first). First existing leaf wins;
 * else return the newest path without mkdir.
 * @param {string} home
 * @param {string[][]} [generations]
 */
export function resolveHomeDirChain(home, generations = DATA_HOME_GENERATIONS) {
  for (const parts of generations) {
    const path = join(home, ...parts)
    if (isExistingDir(path)) return path
  }
  return join(home, ...generations[0])
}

/**
 * Default disk root for a desktop host. SEPZOK_DATA_DIR always wins.
 * Web / Vite on Darwin: Application Support/sepzok-data (same as macos-store).
 * Web / Vite elsewhere: ~/.sepzok/sepzok-data chain.
 * macOS native host: Application Support/sepzok-data.
 * Windows: %AppData%/sepzok-data (placeholder until the Windows host ships).
 * @param {PocketDataHost} [host]
 * @param {NodeJS.ProcessEnv} [env]
 * @param {string} [home]
 */
export function resolvePocketDataDirForHost(
  host = 'web',
  env = process.env,
  home = homedir(),
) {
  for (const key of DATA_DIR_ENV_KEYS) {
    const raw = String(env[key] || '').trim()
    if (raw) return assertPocketDataRootShape(raw)
  }
  const h = String(host || 'web').toLowerCase()
  if (h === 'macos') {
    return join(home, 'Library', 'Application Support', 'sepzok-data')
  }
  if (h === 'windows') {
    const appData = String(env.APPDATA || '').trim()
    if (appData) return join(appData, 'sepzok-data')
    return join(home, 'AppData', 'Roaming', 'sepzok-data')
  }
  // Web / Vite on Darwin shares Application Support with macos-store + DSH
  // (single tree). Non-Darwin keeps ~/.…/sepzok-data chain.
  if (process.platform === 'darwin') {
    return join(home, 'Library', 'Application Support', 'sepzok-data')
  }
  return resolveHomeDirChain(home)
}

/**
 * Web / Vite default (same as resolvePocketDataDirForHost('web')).
 * @param {NodeJS.ProcessEnv} [env]
 * @param {string} [home]
 */
export function resolvePocketDataDir(env = process.env, home = homedir()) {
  return resolvePocketDataDirForHost('web', env, home)
}

/** @deprecated use resolvePocketDataDir — kept for leftover import sites */
export const resolveSepzokDataDir = resolvePocketDataDir
