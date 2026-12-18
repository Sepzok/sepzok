/**
 * Single public entry for Session Views local consoles.
 * One ops gateway port; path prefixes; no per-console public ports.
 */
export const OPS_HUB_PORT_DEFAULT = 39180
export const OPS_HUB_TASK_ID = 'dev-ops-hub'
export const OPS_HUB_TASK_TITLE = '本机运维台'

/**
 * @typedef {{
 *   id: string,
 *   title: string,
 *   prefix: string,
 *   loopbackOnly: boolean,
 *   mount: 'inprocess' | 'child',
 *   healthPath: string,
 *   child?: {
 *     script: string,
 *     scriptFrom: 'app' | 'assembly' | 'ops',
 *     portEnv: string,
 *     bindEnv: string,
 *     legacyPort: number,
 *   },
 * }} HubConsole
 */

/** @type {HubConsole[]} */
export const HUB_CONSOLES = Object.freeze([
  {
    id: 'worktree',
    title: '工作树池',
    prefix: '/worktree',
    loopbackOnly: true,
    mount: 'child',
    healthPath: '/health',
    child: {
      script: 'scripts/dev-worktree-hub/server.mjs',
      scriptFrom: 'app',
      portEnv: 'DEV_WORKTREE_HUB_PORT',
      bindEnv: 'DEV_WORKTREE_HUB_BIND',
      legacyPort: 39192,
    },
  },
  {
    id: 'feedback',
    title: '用户反馈',
    prefix: '/feedback',
    loopbackOnly: true,
    mount: 'child',
    healthPath: '/api/health',
    child: {
      script: 'private/scripts/dev-feedback-hub/server.mjs',
      scriptFrom: 'assembly',
      portEnv: 'DEV_FEEDBACK_HUB_PORT',
      bindEnv: 'DEV_FEEDBACK_HUB_BIND',
      legacyPort: 39191,
    },
  },
  {
    id: 'release',
    title: '发版台',
    prefix: '/release',
    loopbackOnly: false,
    mount: 'child',
    healthPath: '/health',
    child: {
      script: 'scripts/dev-release-hub/server.mjs',
      scriptFrom: 'app',
      portEnv: 'DEV_RELEASE_HUB_PORT',
      bindEnv: 'DEV_RELEASE_HUB_BIND',
      legacyPort: 39189,
    },
  },
  {
    id: 'device',
    title: '设备台',
    prefix: '/device',
    loopbackOnly: false,
    mount: 'child',
    healthPath: '/api/health',
    child: {
      script: 'private/scripts/dev-device-hub/server.mjs',
      scriptFrom: 'assembly',
      portEnv: 'DEV_DEVICE_HUB_PORT',
      bindEnv: 'DEV_DEVICE_HUB_BIND',
      legacyPort: 39188,
    },
  },
  {
    id: 'plugin-arch',
    title: '插件架构',
    prefix: '/plugin-arch',
    loopbackOnly: false,
    mount: 'child',
    healthPath: '/health',
    child: {
      script: 'private/scripts/dev-plugin-arch-hub/server.mjs',
      scriptFrom: 'assembly',
      portEnv: 'DEV_PLUGIN_ARCH_HUB_PORT',
      bindEnv: 'DEV_PLUGIN_ARCH_HUB_BIND',
      legacyPort: 39190,
    },
  },
  {
    id: 'paths',
    title: '本机路径',
    prefix: '/paths',
    loopbackOnly: false,
    mount: 'child',
    healthPath: '/api/board',
    child: {
      script: 'server.mjs',
      scriptFrom: 'ops',
      portEnv: 'LOCAL_PATHS_PORT',
      bindEnv: 'LOCAL_PATHS_BIND',
      legacyPort: 39187,
    },
  },
])

/**
 * @param {number} [port]
 * @param {NodeJS.ProcessEnv} [env]
 */
export function resolveOpsHubPort(port, env = process.env) {
  if (Number.isFinite(Number(port)) && Number(port) > 0 && Number(port) < 65536) {
    return Number(port)
  }
  const raw = Number(env.DSH_OPS_HUB_PORT || env.OPS_HUB_PORT || '')
  if (Number.isFinite(raw) && raw > 0 && raw < 65536) return raw
  return OPS_HUB_PORT_DEFAULT
}

/**
 * @param {number} [port]
 * @param {NodeJS.ProcessEnv} [env]
 */
export function opsHubOrigin(port, env = process.env) {
  return `http://127.0.0.1:${resolveOpsHubPort(port, env)}`
}

/**
 * @param {string} consoleId
 * @param {number} [port]
 * @param {NodeJS.ProcessEnv} [env]
 */
export function consoleOrigin(consoleId, port, env = process.env) {
  const row = HUB_CONSOLES.find((c) => c.id === consoleId)
  if (!row) throw new Error(`unknown hub console ${consoleId}`)
  return `${opsHubOrigin(port, env)}${row.prefix}`
}

/** Legacy public ports that must not appear in new menu seeds. */
export const FORBIDDEN_PUBLIC_HUB_PORTS = Object.freeze([
  39187, 39188, 39189, 39190, 39191, 39192,
])
