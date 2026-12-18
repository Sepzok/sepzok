/**
 * DSH-dialog MCP tools for sepzok-dsh-desktop light apps.
 * List/get use plugin listApps (workspaces tree); create/verify reuse desktop kit scripts.
 */
import { existsSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import {
  createDesktopApp,
  verifyDesktopApp,
  versionDesktopApp,
} from '../../../scripts/lib/sepzok-desktop-mcp-core.mjs'
import {
  clearActiveLightApp,
  readActiveLightApp,
  writeActiveLightApp,
  writeDevelopSession,
} from '../../../scripts/lib/sepzok-light-app-develop.mjs'
import {
  listLightAppsAtRoot,
  resolveAppsDir,
} from '../src/shared/listApps.mjs'

export const DSH_MCP_SERVER_NAME = 'sepzok-dsh'

export const DSH_MCP_TOOLS = [
  {
    name: 'data_root',
    description: 'Return the resolved Sepzok data root (SEPZOK_DATA_DIR).',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
  },
  {
    name: 'list_apps',
    description:
      'List light apps under the data root (id, name, updatedAt). Reads workspaces/<applied>/apps when present.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
  },
  {
    name: 'get_app',
    description: 'Return one light app meta plus on-disk paths.',
    inputSchema: {
      type: 'object',
      properties: {
        appId: { type: 'string', minLength: 1 },
      },
      required: ['appId'],
      additionalProperties: false,
    },
  },
  {
    name: 'create_app',
    description:
      'Create an empty light app via data-root create-app.mjs (same contract as desktop MCP).',
    inputSchema: {
      type: 'object',
      properties: {
        name: { type: 'string', minLength: 1, maxLength: 64 },
      },
      required: ['name'],
      additionalProperties: false,
    },
  },
  {
    name: 'verify_app',
    description:
      'Run verify-app.mjs for an app id. requireTests defaults true (pass false to skip).',
    inputSchema: {
      type: 'object',
      properties: {
        appId: { type: 'string', minLength: 1 },
        only: {
          type: 'string',
          enum: ['meta', 'syntax', 'preview', 'test'],
        },
        requireTests: { type: 'boolean' },
      },
      required: ['appId'],
      additionalProperties: false,
    },
  },
  {
    name: 'version_app',
    description:
      'Run version-app.mjs list|commit|restore for an app id (Studio-compatible versions/).',
    inputSchema: {
      type: 'object',
      properties: {
        appId: { type: 'string', minLength: 1 },
        cmd: { type: 'string', enum: ['list', 'commit', 'restore'] },
        label: { type: 'string' },
        versionId: { type: 'string' },
      },
      required: ['appId', 'cmd'],
      additionalProperties: false,
    },
  },
  {
    name: 'get_active_app',
    description: 'Return the disk sidecar for the currently selected light app under「我的」.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
  },
  {
    name: 'set_active_app',
    description:
      'Select a light app by id (paths resolved on the host). Pass clear:true to clear.',
    inputSchema: {
      type: 'object',
      properties: {
        appId: { type: 'string', minLength: 1 },
        clear: { type: 'boolean' },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'run_url',
    description:
      'Build the host run URL (?pocket-dsh-run=<appId>) for the DSH light-app pane.',
    inputSchema: {
      type: 'object',
      properties: {
        appId: { type: 'string', minLength: 1 },
      },
      required: ['appId'],
      additionalProperties: false,
    },
  },
  {
    name: 'studio_url',
    description:
      'Build the host studio URL (?pocket-dsh-studio=<appId>) for dialogs / external links.',
    inputSchema: {
      type: 'object',
      properties: {
        appId: { type: 'string', minLength: 1 },
      },
      required: ['appId'],
      additionalProperties: false,
    },
  },
  {
    name: 'host_status',
    description:
      'GET {host}/__sepzok_dsh/ok. Fails visibly when the Vite host is down.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
  },
]

/**
 * @param {NodeJS.ProcessEnv} [env]
 */
export function resolveDshMcpDataRoot(env = process.env) {
  const root = String(env.SEPZOK_DATA_DIR || '').trim()
  if (!root) {
    throw new Error('SEPZOK_DATA_DIR is required')
  }
  if (!existsSync(root) || !statSync(root).isDirectory()) {
    throw new Error(`sepzok-data missing: ${root}`)
  }
  return root
}

/**
 * @param {NodeJS.ProcessEnv} [env]
 */
export function resolveDshMcpHostBase(env = process.env) {
  const raw = String(env.SEPZOK_DSH_HOST_BASE || 'http://127.0.0.1:5173').trim()
  return raw.replace(/\/+$/, '') || 'http://127.0.0.1:5173'
}

/**
 * @param {string} dataRoot
 * @param {string} appId
 */
export function getLightAppAtRoot(dataRoot, appId) {
  const id = String(appId || '').trim()
  if (!id) throw new Error('appId is required')
  const apps = listLightAppsAtRoot(dataRoot)
  const row = apps.find((a) => a.id === id)
  if (!row) throw new Error(`app not found: ${id}`)
  const appsDir = resolveAppsDir(dataRoot)
  const appDir = join(appsDir, id)
  const metaPath = join(appDir, 'meta.json')
  if (!existsSync(metaPath)) {
    throw new Error(`meta.json missing: ${metaPath}`)
  }
  let meta
  try {
    meta = JSON.parse(readFileSync(metaPath, 'utf8'))
  } catch (err) {
    throw new Error(
      `读取 meta 失败：${id}（${err instanceof Error ? err.message : String(err)}）`,
    )
  }
  return {
    id: row.id,
    name: row.name,
    updatedAt: row.updatedAt,
    icon: row.icon,
    path: appDir,
    metaPath,
    meta,
  }
}

/**
 * @param {string} hostBase
 * @param {string} appId
 * @param {'run' | 'studio'} kind
 */
export function buildDshAppUrl(hostBase, appId, kind) {
  const id = String(appId || '').trim()
  if (!id) throw new Error('appId is required')
  const base = String(hostBase || '').replace(/\/+$/, '')
  if (!base) throw new Error('host base is empty')
  const key = kind === 'studio' ? 'pocket-dsh-studio' : 'pocket-dsh-run'
  return `${base}/?${key}=${encodeURIComponent(id)}`
}

/**
 * @param {string} hostBase
 */
export async function checkDshHostStatus(hostBase) {
  const base = String(hostBase || '').replace(/\/+$/, '')
  if (!base) throw new Error('host base is empty')
  const url = `${base}/__sepzok_dsh/ok`
  let res
  try {
    res = await fetch(url, { redirect: 'manual' })
  } catch (err) {
    throw new Error(
      `host unreachable: ${url} (${err instanceof Error ? err.message : String(err)})`,
    )
  }
  if (!res.ok) {
    throw new Error(`host status ${res.status}: ${url}`)
  }
  let body = null
  const text = await res.text()
  try {
    body = text ? JSON.parse(text) : null
  } catch {
    body = text || null
  }
  return { ok: true, url, status: res.status, body }
}

/**
 * @param {string} dataRoot
 * @param {string} name
 * @param {Record<string, unknown>} [args]
 * @param {{ hostBase?: string }} [opts]
 */
export async function callDshMcpTool(dataRoot, name, args = {}, opts = {}) {
  const hostBase = opts.hostBase || resolveDshMcpHostBase()
  switch (name) {
    case 'data_root':
      return { dataRoot: resolveDshMcpDataRoot({ SEPZOK_DATA_DIR: dataRoot }) }
    case 'list_apps': {
      const root = resolveDshMcpDataRoot({ SEPZOK_DATA_DIR: dataRoot })
      const apps = listLightAppsAtRoot(root).map((row) => ({
        id: row.id,
        name: row.name,
        updatedAt: row.updatedAt,
      }))
      return { apps }
    }
    case 'get_app': {
      const root = resolveDshMcpDataRoot({ SEPZOK_DATA_DIR: dataRoot })
      return getLightAppAtRoot(root, String(args.appId || ''))
    }
    case 'create_app': {
      const appName = String(args.name || '').trim()
      if (!appName) throw new Error('name is required')
      return createDesktopApp(dataRoot, appName)
    }
    case 'verify_app': {
      const appId = String(args.appId || '').trim()
      if (!appId) throw new Error('appId is required')
      const only = args.only ? String(args.only) : undefined
      return verifyDesktopApp(dataRoot, appId, only, {
        requireTests: args.requireTests !== false,
      })
    }
    case 'version_app': {
      const appId = String(args.appId || '').trim()
      if (!appId) throw new Error('appId is required')
      const cmd = String(args.cmd || '').trim()
      return versionDesktopApp(dataRoot, appId, /** @type {'list'|'commit'|'restore'} */ (cmd), {
        label: args.label ? String(args.label) : undefined,
        versionId: args.versionId ? String(args.versionId) : undefined,
      })
    }
    case 'get_active_app': {
      const root = resolveDshMcpDataRoot({ SEPZOK_DATA_DIR: dataRoot })
      return { active: readActiveLightApp(root) }
    }
    case 'set_active_app': {
      const root = resolveDshMcpDataRoot({ SEPZOK_DATA_DIR: dataRoot })
      if (args.clear === true) {
        clearActiveLightApp(root)
        return { active: null }
      }
      const appId = String(args.appId || '').trim()
      if (!appId) throw new Error('appId is required')
      const active = writeActiveLightApp(root, appId)
      writeDevelopSession(root, { mineActive: true })
      return { active }
    }
    case 'run_url':
      return {
        url: buildDshAppUrl(hostBase, String(args.appId || ''), 'run'),
      }
    case 'studio_url':
      return {
        url: buildDshAppUrl(hostBase, String(args.appId || ''), 'studio'),
      }
    case 'host_status':
      return checkDshHostStatus(hostBase)
    default:
      throw new Error(`unknown tool: ${name}`)
  }
}
