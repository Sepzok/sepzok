import { join, resolve as pathResolve } from 'node:path'
import { homedir, platform } from 'node:os'
import { resolvePocketDataDirForHost } from '../../../../scripts/lib/sepzok-data-dir.mjs'

/**
 * Data root for the DSH desktop peer「轻应用」project.
 * Same tree as macOS Sepzok Desktop: Application Support/sepzok-data.
 * Explicit --data / SEPZOK_DATA_DIR still win.
 *
 * @param {string | null | undefined} explicit
 * @param {NodeJS.ProcessEnv} [env]
 * @param {string} [home]
 * @param {NodeJS.Platform} [plat]
 */
export function resolveDshDesktopDataRoot(
  explicit,
  env = process.env,
  home,
  plat = platform(),
) {
  const trimmed = typeof explicit === 'string' ? explicit.trim() : ''
  if (trimmed) return pathResolve(trimmed)
  const host = plat === 'darwin' ? 'macos' : 'web'
  return resolvePocketDataDirForHost(host, env, home)
}

/**
 * On-disk file store root for record-store (spaces.json tree).
 * RECORD_STORE_PATH / explicit argument win; else host default registry.
 *
 * @param {string | null | undefined} explicit
 * @param {NodeJS.ProcessEnv} [env]
 * @param {string} [home]
 * @param {NodeJS.Platform} [plat]
 */
export function resolveRecordStoreRoot(
  explicit,
  env = process.env,
  home,
  plat = platform(),
) {
  const trimmed = typeof explicit === 'string' ? explicit.trim() : ''
  if (trimmed) return pathResolve(trimmed)
  const fromEnv = String(env.RECORD_STORE_PATH || '').trim()
  if (fromEnv) return pathResolve(fromEnv)
  const h = home || homedir()
  if (plat === 'darwin' || process.platform === 'darwin') {
    return join(h, 'Library', 'Application Support', 'record-store')
  }
  if (plat === 'win32' || process.platform === 'win32') {
    const appData = String(env.APPDATA || '').trim()
    if (appData) return join(appData, 'record-store')
    return join(h, 'AppData', 'Roaming', 'record-store')
  }
  return join(h, '.record-store')
}
