/**
 * Disk contract for DSH「我的」→ Cursor Headless light-app develop path.
 * Browser writes via Vite `/__sepzok_dsh/*`; Node external-tools reads the same files.
 */
import { existsSync, mkdirSync, readFileSync, renameSync, unlinkSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { resolveAppsDir } from '../../apps/dsh-desktop/src/shared/listApps.mjs'

export const ACTIVE_APP_FILENAME = '.dsh-active-light-app.json'
export const DEVELOP_SESSION_FILENAME = '.dsh-develop-session.json'

/**
 * @param {string} abs
 * @param {string} text
 */
function writeAtomic(abs, text) {
  mkdirSync(dirname(abs), { recursive: true })
  const tmp = `${abs}.tmp`
  writeFileSync(tmp, text, 'utf8')
  if (existsSync(abs)) unlinkSync(abs)
  renameSync(tmp, abs)
}

/**
 * @param {string} abs
 * @param {unknown} value
 */
function writeJsonAtomic(abs, value) {
  writeAtomic(abs, `${JSON.stringify(value, null, 2)}\n`)
}

/**
 * @param {string} abs
 */
function readJson(abs) {
  if (!existsSync(abs)) return null
  try {
    return JSON.parse(readFileSync(abs, 'utf8'))
  } catch {
    return null
  }
}

/**
 * @param {string} dataRoot
 */
export function developSessionPath(dataRoot) {
  return join(String(dataRoot || '').trim(), DEVELOP_SESSION_FILENAME)
}

/**
 * @param {string} dataRoot
 */
export function activeAppPath(dataRoot) {
  return join(String(dataRoot || '').trim(), ACTIVE_APP_FILENAME)
}

/**
 * @param {string} dataRoot
 * @returns {{
 *   mineActive: boolean,
 *   dataRoot: string,
 *   scope: string | null,
 *   cwd: string | null,
 *   appId: string | null,
 *   updatedAt: number,
 * } | null}
 */
export function readDevelopSession(dataRoot) {
  const root = String(dataRoot || '').trim()
  if (!root) return null
  const raw = readJson(developSessionPath(root))
  if (!raw || typeof raw !== 'object') return null
  const row = /** @type {Record<string, unknown>} */ (raw)
  const scope =
    typeof row.scope === 'string' && row.scope.trim() ? row.scope.trim() : null
  const cwd =
    typeof row.cwd === 'string' && row.cwd.trim() ? row.cwd.trim() : null
  const appId =
    typeof row.appId === 'string' && row.appId.trim() ? row.appId.trim() : null
  return {
    mineActive: row.mineActive === true,
    dataRoot:
      typeof row.dataRoot === 'string' && row.dataRoot.trim()
        ? row.dataRoot.trim()
        : root,
    scope,
    cwd,
    appId,
    updatedAt: typeof row.updatedAt === 'number' ? row.updatedAt : 0,
  }
}

/**
 * @param {string} dataRoot
 * @param {{
 *   mineActive?: boolean,
 *   scope?: string | null,
 *   cwd?: string | null,
 *   appId?: string | null,
 * }} opts
 */
export function writeDevelopSession(dataRoot, opts) {
  const root = String(dataRoot || '').trim()
  if (!root) throw new Error('dataRoot is required')
  const mineActive = opts.mineActive === true
  const scope =
    opts.scope === null
      ? null
      : typeof opts.scope === 'string' && opts.scope.trim()
        ? opts.scope.trim()
        : mineActive
          ? 'sepzok:mine'
          : null
  const cwd =
    opts.cwd === null
      ? null
      : typeof opts.cwd === 'string' && opts.cwd.trim()
        ? opts.cwd.trim()
        : scope
          ? root
          : null
  const appId =
    opts.appId === null
      ? null
      : typeof opts.appId === 'string' && opts.appId.trim()
        ? opts.appId.trim()
        : null
  writeJsonAtomic(developSessionPath(root), {
    mineActive,
    dataRoot: root,
    scope,
    cwd,
    appId,
    updatedAt: Date.now(),
  })
  return readDevelopSession(root)
}

/**
 * @param {string} dataRoot
 * @returns {{
 *   appId: string,
 *   name: string,
 *   filesDir: string,
 *   appRoot: string,
 *   metaPath: string,
 *   updatedAt: number,
 * } | null}
 */
export function readActiveLightApp(dataRoot) {
  const root = String(dataRoot || '').trim()
  if (!root) return null
  const raw = readJson(activeAppPath(root))
  if (!raw || typeof raw !== 'object') return null
  const row = /** @type {Record<string, unknown>} */ (raw)
  const appId = typeof row.appId === 'string' ? row.appId.trim() : ''
  if (!appId) return null
  const filesDir = typeof row.filesDir === 'string' ? row.filesDir.trim() : ''
  const appRoot = typeof row.appRoot === 'string' ? row.appRoot.trim() : ''
  const metaPath = typeof row.metaPath === 'string' ? row.metaPath.trim() : ''
  if (!filesDir || !appRoot || !metaPath) return null
  return {
    appId,
    name:
      typeof row.name === 'string' && row.name.trim() ? row.name.trim() : appId,
    filesDir,
    appRoot,
    metaPath,
    updatedAt: typeof row.updatedAt === 'number' ? row.updatedAt : 0,
  }
}

/**
 * Resolve paths server-side from appId only (never trust client paths).
 * @param {string} dataRoot
 * @param {string} appId
 */
export function resolveActiveLightApp(dataRoot, appId) {
  const root = String(dataRoot || '').trim()
  const id = String(appId || '').trim()
  if (!root) throw new Error('dataRoot is required')
  if (!id) throw new Error('appId is required')
  if (id.includes('..') || id.includes('/') || id.includes('\\')) {
    throw new Error('invalid appId')
  }
  const appsDir = resolveAppsDir(root)
  const appRoot = join(appsDir, id)
  const metaPath = join(appRoot, 'meta.json')
  const filesDir = join(appRoot, 'files')
  if (!existsSync(metaPath)) {
    throw new Error(`app not found: ${id}`)
  }
  let name = id
  try {
    const meta = JSON.parse(readFileSync(metaPath, 'utf8'))
    if (typeof meta?.name === 'string' && meta.name.trim()) name = meta.name.trim()
  } catch {
    /* keep id */
  }
  return {
    appId: id,
    name,
    filesDir,
    appRoot,
    metaPath,
    updatedAt: Date.now(),
  }
}

/**
 * @param {string} dataRoot
 * @param {string} appId
 */
export function writeActiveLightApp(dataRoot, appId) {
  const active = resolveActiveLightApp(dataRoot, appId)
  writeJsonAtomic(activeAppPath(dataRoot), active)
  return active
}

/**
 * @param {string} dataRoot
 */
export function clearActiveLightApp(dataRoot) {
  const abs = activeAppPath(dataRoot)
  if (existsSync(abs)) unlinkSync(abs)
}

/**
 * @param {{
 *   appId: string,
 *   name: string,
 *   filesDir: string,
 *   metaPath: string,
 * }} active
 */
export function buildLightAppPromptPrefix(active) {
  const id = String(active.appId || '').trim()
  const name = String(active.name || id).trim()
  const filesDir = String(active.filesDir || '').trim()
  const metaPath = String(active.metaPath || '').trim()
  return [
    '[Sepzok light app]',
    `appId: ${id}`,
    `name: ${name}`,
    `filesDir: ${filesDir}`,
    `meta.json: ${metaPath}`,
    'Edit only files under filesDir and the sibling meta.json.',
    `Then run from the app library root: node version-app.mjs commit --app ${id} --label …`,
    `Then: node verify-app.mjs --app ${id} --require-tests`,
    '',
    '---',
    '',
  ].join('\n')
}

/**
 * Apply Sepzok develop overrides for an external-tools send.
 * Sidecar must already carry resolved scope + cwd; mismatch fails visibly
 * (never silently fall back to whole-library dataRoot).
 * @param {{
 *   prompt: string,
 *   cwd: string,
 *   dataRoot?: string | null,
 * }} opts
 * @returns {{
 *   ok: true,
 *   prompt: string,
 *   cwd: string,
 *   active: ReturnType<typeof readActiveLightApp>,
 * } | {
 *   ok: false,
 *   error: string,
 * }}
 */
export function applyLightAppDevelopSend(opts) {
  const envRoot = String(
    opts.dataRoot || process.env.SEPZOK_DATA_DIR || '',
  ).trim()
  if (!envRoot) {
    return { ok: true, prompt: String(opts.prompt || ''), cwd: String(opts.cwd || ''), active: null }
  }
  const session = readDevelopSession(envRoot)
  const scope = session?.scope || null
  const mineActive = session?.mineActive === true
  if (!session || (!mineActive && !scope)) {
    return { ok: true, prompt: String(opts.prompt || ''), cwd: String(opts.cwd || ''), active: null }
  }
  const dataRoot = session.dataRoot || envRoot
  if (!dataRoot || !existsSync(dataRoot)) {
    return {
      ok: false,
      error: '轻应用开发目录不可用；请先跑 npm run dev:dsh-desktop',
    }
  }

  const sidecarCwd =
    typeof session.cwd === 'string' && session.cwd.trim() ? session.cwd.trim() : ''
  if (!sidecarCwd) {
    return {
      ok: false,
      error: '开发范围缺少 cwd；请重新点选左侧 Sepzok 根 / 我的 / 应用',
    }
  }

  const active = readActiveLightApp(dataRoot)
  const scopeKey = scope || (mineActive ? 'sepzok:mine' : '')
  let expectedCwd = ''
  if (scopeKey.startsWith('sepzok:app:')) {
    const expectedId = scopeKey.slice('sepzok:app:'.length)
    if (!active) {
      return { ok: false, error: '请先在左侧点选或新建轻应用' }
    }
    if (active.appId !== expectedId) {
      return {
        ok: false,
        error: `应用范围与选中不一致（范围 ${expectedId}，选中 ${active.appId}）`,
      }
    }
    expectedCwd = active.filesDir
  } else if (
    scopeKey === 'sepzok:mine' ||
    scopeKey === 'sepzok:root' ||
    scopeKey === 'sepzok:linked'
  ) {
    expectedCwd = dataRoot
  } else if (mineActive) {
    // Legacy mineActive without scope: library cwd; still require an active app
    // only when sending with the old contract that prepends app context.
    if (!active) {
      return { ok: false, error: '请先在左侧点选或新建轻应用' }
    }
    expectedCwd = dataRoot
  } else {
    return {
      ok: false,
      error: `未知开发范围：${scopeKey}`,
    }
  }

  if (sidecarCwd !== expectedCwd) {
    return {
      ok: false,
      error: `开发范围 cwd 与解析结果不一致（sidecar ${sidecarCwd}，期望 ${expectedCwd}）`,
    }
  }

  const incoming = String(opts.cwd || '').trim()
  if (incoming && incoming !== expectedCwd) {
    return {
      ok: false,
      error: `发送 cwd 与开发范围不一致（发送 ${incoming}，范围 ${expectedCwd}）`,
    }
  }

  const user = String(opts.prompt || '')
  // Only explicit app-author scope gets the filesDir prefix. Folder scopes
  // (mine / root / linked) stay project conversation even when a run app is active.
  if (scopeKey.startsWith('sepzok:app:') && active) {
    return {
      ok: true,
      prompt: `${buildLightAppPromptPrefix(active)}${user}`,
      cwd: expectedCwd,
      active,
    }
  }
  return { ok: true, prompt: user, cwd: expectedCwd, active: active || null }
}
