/**
 * Desktop coding-agent MCP tools over a sepzok-data root.
 * No Studio tool loop — create / list / verify / data root only.
 */
import { spawnSync } from 'node:child_process'
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'

export const DESKTOP_MCP_TOOLS = [
  {
    name: 'sepzok_data_root',
    description: 'Return the Sepzok desktop app library root (sepzok-data).',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
  },
  {
    name: 'sepzok_list_apps',
    description: 'List registered apps under the desktop app library.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
  },
  {
    name: 'sepzok_create_app',
    description:
      'Register a new empty app with create-app.mjs. Pass a short display name.',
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
    name: 'sepzok_verify_app',
    description:
      'Run verify-app.mjs for an app id. Same contract as Studio verify.',
    inputSchema: {
      type: 'object',
      properties: {
        appId: { type: 'string', minLength: 1 },
        only: {
          type: 'string',
          enum: ['meta', 'syntax', 'preview', 'test'],
        },
      },
      required: ['appId'],
      additionalProperties: false,
    },
  },
]

/**
 * @param {string} dataRoot
 */
export function resolveDesktopMcpRoot(dataRoot) {
  const root = String(dataRoot || '').trim()
  if (!root) throw new Error('SEPZOK_DATA_DIR is empty')
  if (!existsSync(root) || !statSync(root).isDirectory()) {
    throw new Error(`sepzok-data missing: ${root}`)
  }
  return root
}

/**
 * @param {string} dataRoot
 */
export function listDesktopApps(dataRoot) {
  const root = resolveDesktopMcpRoot(dataRoot)
  const indexPath = join(root, 'index.json')
  if (existsSync(indexPath)) {
    const raw = JSON.parse(readFileSync(indexPath, 'utf8'))
    const apps = Array.isArray(raw?.apps) ? raw.apps : []
    return apps.map((row) => ({
      id: String(row.id || ''),
      name: String(row.name || row.id || ''),
      packageKey: row.packageKey ? String(row.packageKey) : undefined,
    })).filter((row) => row.id)
  }
  const appsDir = join(root, 'apps')
  if (!existsSync(appsDir)) return []
  const out = []
  for (const id of readdirSync(appsDir)) {
    const metaPath = join(appsDir, id, 'meta.json')
    if (!existsSync(metaPath)) continue
    let name = id
    try {
      const meta = JSON.parse(readFileSync(metaPath, 'utf8'))
      if (meta?.name) name = String(meta.name)
    } catch {
      /* keep id */
    }
    out.push({ id, name })
  }
  return out
}

/**
 * @param {string} dataRoot
 * @param {string} name
 */
export function createDesktopApp(dataRoot, name) {
  const root = resolveDesktopMcpRoot(dataRoot)
  const script = join(root, 'create-app.mjs')
  if (!existsSync(script)) {
    throw new Error('create-app.mjs missing; open Sepzok Desktop once to seed the kit')
  }
  const result = spawnSync(process.execPath, [script, '--name', String(name)], {
    cwd: root,
    encoding: 'utf8',
  })
  const stdout = String(result.stdout || '').trim()
  const stderr = String(result.stderr || '').trim()
  if (result.status !== 0) {
    throw new Error(stderr || stdout || `create-app exited ${result.status}`)
  }
  return JSON.parse(stdout)
}

/**
 * @param {string} dataRoot
 * @param {string} appId
 * @param {string} [only]
 * @param {{ requireTests?: boolean }} [opts]
 */
export function verifyDesktopApp(dataRoot, appId, only, opts = {}) {
  const root = resolveDesktopMcpRoot(dataRoot)
  const script = join(root, 'verify-app.mjs')
  if (!existsSync(script)) {
    throw new Error('verify-app.mjs missing; open Sepzok Desktop once to seed the kit')
  }
  const args = [script, '--app', String(appId)]
  if (only) args.push('--only', only)
  if (opts.requireTests !== false) args.push('--require-tests')
  const result = spawnSync(process.execPath, args, {
    cwd: root,
    encoding: 'utf8',
  })
  const stdout = String(result.stdout || '').trim()
  const stderr = String(result.stderr || '').trim()
  let body
  try {
    body = stdout ? JSON.parse(stdout) : { ok: result.status === 0 }
  } catch {
    body = { ok: result.status === 0, raw: stdout, stderr }
  }
  if (result.status !== 0) {
    const err = new Error(stderr || body?.error || `verify-app exited ${result.status}`)
    /** @type {Error & { body?: unknown }} */
    const typed = err
    typed.body = body
    throw typed
  }
  return body
}

/**
 * @param {string} dataRoot
 * @param {string} appId
 * @param {'list'|'commit'|'restore'} cmd
 * @param {{ label?: string, versionId?: string }} [opts]
 */
export function versionDesktopApp(dataRoot, appId, cmd, opts = {}) {
  const root = resolveDesktopMcpRoot(dataRoot)
  const script = join(root, 'version-app.mjs')
  if (!existsSync(script)) {
    throw new Error('version-app.mjs missing; open Sepzok Desktop once to seed the kit')
  }
  const action = String(cmd || '').trim()
  if (!['list', 'commit', 'restore'].includes(action)) {
    throw new Error('cmd must be list|commit|restore')
  }
  const args = [script, action, '--app', String(appId)]
  if (action === 'commit' && opts.label) {
    args.push('--label', String(opts.label))
  }
  if (action === 'restore') {
    const versionId = String(opts.versionId || '').trim()
    if (!versionId) throw new Error('versionId is required for restore')
    args.push('--version', versionId)
  }
  const result = spawnSync(process.execPath, args, {
    cwd: root,
    encoding: 'utf8',
  })
  const stdout = String(result.stdout || '').trim()
  const stderr = String(result.stderr || '').trim()
  let body
  try {
    body = stdout ? JSON.parse(stdout) : { ok: result.status === 0 }
  } catch {
    body = { ok: result.status === 0, raw: stdout, stderr }
  }
  if (result.status !== 0) {
    throw new Error(stderr || body?.error || `version-app exited ${result.status}`)
  }
  return body
}

/**
 * @param {string} dataRoot
 * @param {string} name
 * @param {Record<string, unknown>} [args]
 */
export function callDesktopMcpTool(dataRoot, name, args = {}) {
  switch (name) {
    case 'sepzok_data_root':
      return { dataRoot: resolveDesktopMcpRoot(dataRoot) }
    case 'sepzok_list_apps':
      return { apps: listDesktopApps(dataRoot) }
    case 'sepzok_create_app': {
      const appName = String(args.name || '').trim()
      if (!appName) throw new Error('name is required')
      return createDesktopApp(dataRoot, appName)
    }
    case 'sepzok_verify_app': {
      const appId = String(args.appId || '').trim()
      if (!appId) throw new Error('appId is required')
      const only = args.only ? String(args.only) : undefined
      return verifyDesktopApp(dataRoot, appId, only, {
        requireTests: args.requireTests !== false,
      })
    }
    default:
      throw new Error(`unknown tool: ${name}`)
  }
}
