/**
 * Channel role → plugin id. Plugin manifests declare bridgeRole.
 * The generated module is the only map the kernel reads.
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { wordsFromManifests } from './guards/terms.mjs'
import { resolveAssemblyRoot } from './assembly-root.mjs'
import { buildRootOptions, loadAllPlugins, loadChannelsByRoot, loadPluginsByRoot, pluginRoots } from './plugin-roots.mjs'

const here = dirname(fileURLToPath(import.meta.url))
export const OPEN_ROOT = join(here, '../..')
export const GENERATED_TS = 'src/lib/capability/pluginBridgeRoles.generated.ts'
export const EXTRA_BRIDGE_MODULE = 'src/lib/capability/pluginBridgeRoles.extra.ts'
export const EXTRA_BRIDGE_FILE = 'generated/web/pluginBridgeRoles.extra.ts'

const ROLE_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

const CLOSED_ABSENT = {
  default: {
    ok: false,
    status: 404,
    body: { error: 'bridge role absent', code: 'bridge_role_absent' },
  },
}

function readJson(path) {
  return JSON.parse(readFileSync(path, 'utf8'))
}

function walk(dir, out, nameTest) {
  if (!existsSync(dir)) return
  for (const name of readdirSync(dir)) {
    if (name === 'node_modules' || name === 'dist' || name === 'build') continue
    const path = join(dir, name)
    if (statSync(path).isDirectory()) walk(path, out, nameTest)
    else if (nameTest(name)) out.push(path)
  }
}

function sortValue(value) {
  if (Array.isArray(value)) return value.map(sortValue)
  if (!value || typeof value !== 'object') return value
  /** @type {Record<string, unknown>} */
  const out = {}
  for (const key of Object.keys(value).sort((a, b) => a.localeCompare(b))) {
    out[key] = sortValue(value[key])
  }
  return out
}

/**
 * @param {unknown} raw
 * @param {string} label
 */
function takeRole(raw, label) {
  if (raw == null) return null
  if (typeof raw !== 'string' || !ROLE_RE.test(raw)) {
    throw new Error(`${label} bridgeRole is invalid`)
  }
  return raw
}

/**
 * @param {any} plugin
 */
function manifestRole(plugin) {
  const top = takeRole(plugin.bridgeRole, plugin.id || plugin.dir)
  const contributed = plugin.contributes
    ? takeRole(plugin.contributes.bridgeRole, `${plugin.id} contributes`)
    : null
  if (top && contributed && top !== contributed) {
    throw new Error(`${plugin.id} bridgeRole disagrees with contributes.bridgeRole`)
  }
  return top || contributed
}

/**
 * @param {any} plugin
 */
function pointRole(plugin) {
  /** @type {string[]} */
  const files = []
  walk(plugin.dir, files, (name) => name.endsWith('.point.json'))
  /** @type {string | null} */
  let role = null
  for (const file of files) {
    const row = readJson(file)
    if (!row || row.bridgeRole == null) continue
    const declared = takeRole(row.bridgeRole, file)
    if (!declared) continue
    if (role && role !== declared) {
      throw new Error(`${plugin.id} declares bridge roles ${role} and ${declared}`)
    }
    role = declared
  }
  return role
}

/**
 * @param {string} pluginDir
 */
function loadAbsent(pluginDir) {
  const path = join(pluginDir, 'absent.json')
  if (!existsSync(path)) return CLOSED_ABSENT
  const parsed = readJson(path)
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed) || !parsed.default) {
    throw new Error(`${path} absent.json needs a default object`)
  }
  return parsed
}

/**
 * Role table for the open and assembly plugins. External plugins never reach this table:
 * they may not declare bridge roles at all (see externalBridgeDeclarationErrors).
 * @param {Map<string, any>} plugins
 */
function roleTable(plugins) {
  const vocab = wordsFromManifests([...plugins.values()])
  const banned = new Set([...vocab.boundary, ...vocab.literal])
  /** @type {Map<string, { pluginId: string, absent: unknown }>} */
  const byRole = new Map()
  /** @type {Map<string, string>} */
  const roleByPlugin = new Map()
  for (const plugin of plugins.values()) {
    const fromManifest = manifestRole(plugin)
    const fromPoint = pointRole(plugin)
    if (fromManifest && fromPoint && fromManifest !== fromPoint) {
      throw new Error(`${plugin.id} bridgeRole disagrees with its point file`)
    }
    const role = fromManifest || fromPoint
    if (!role) continue
    if (banned.has(role)) {
      throw new Error(`${plugin.id} bridgeRole ${role} is a plugin id`)
    }
    const previous = byRole.get(role)
    if (previous) {
      throw new Error(`bridge role ${role} is declared by ${previous.pluginId} and ${plugin.id}`)
    }
    byRole.set(role, { pluginId: plugin.id, absent: sortValue(loadAbsent(plugin.dir)) })
    roleByPlugin.set(plugin.id, role)
  }
  return { byRole, roleByPlugin }
}

/**
 * @param {{ openRoot?: string, assemblyRoot?: string }} [opts]
 */
export function collectBridgeRoles(opts = {}) {
  const openRoot = opts.openRoot ?? OPEN_ROOT
  const assemblyRoot = opts.assemblyRoot === undefined ? resolveAssemblyRoot() : opts.assemblyRoot
  const plugins = loadAllPlugins({ openRoot, assemblyRoot, includeExternal: false })
  const { byRole, roleByPlugin } = roleTable(plugins)
  /** @type {Map<string, string[]>} */
  const channelsByRole = new Map([...byRole.keys()].map((role) => [role, []]))
  const channels = loadChannelsByRoot({ openRoot, assemblyRoot, includeExternal: false }).flatMap((row) => row.channels)
  const seenChannel = new Set()
  for (const channel of channels) {
    if (seenChannel.has(channel.id)) throw new Error(`channel ${channel.id} is declared twice`)
    seenChannel.add(channel.id)
    /** @type {Set<string>} */
    const seenRole = new Set()
    for (const pluginId of channel.plugins || []) {
      const role = roleByPlugin.get(pluginId)
      if (!role) continue
      if (seenRole.has(role)) {
        throw new Error(`${channel.id} bridge role ${role} is filled twice`)
      }
      seenRole.add(role)
      channelsByRole.get(role).push(channel.id)
    }
  }
  /** @type {Record<string, { absent: unknown, channels: string[], pluginId: string }>} */
  const roles = {}
  for (const role of [...byRole.keys()].sort((a, b) => a.localeCompare(b))) {
    const row = byRole.get(role)
    roles[role] = {
      absent: row.absent,
      channels: channelsByRole.get(role).sort((a, b) => a.localeCompare(b)),
      pluginId: row.pluginId,
    }
  }
  return roles
}

/**
 * @param {ReturnType<typeof collectBridgeRoles>} roles
 */
export function renderBridgeRolesTs(roles) {
  const body = JSON.stringify(roles, null, 2)
  return `/* AUTO-GENERATED by packages/plugin-tools/bridge-roles.mjs — do not edit. */

export type BridgeRoleRecord = {
  pluginId: string
  channels: readonly string[]
  absent: {
    default: Record<string, unknown>
    methods?: Record<string, Record<string, unknown>>
    routes?: readonly Record<string, unknown>[]
  }
}

export const BRIDGE_ROLES = ${body} as const

export function bridgeRoleRecord(role: string): BridgeRoleRecord | null {
  const row = (BRIDGE_ROLES as Record<string, BridgeRoleRecord>)[role]
  return row ?? null
}

export function bridgeRolePluginId(channelId: string, role: string): string | null {
  const row = bridgeRoleRecord(role)
  if (!row || !row.channels.includes(channelId)) return null
  return row.pluginId
}
`
}

/** Predicate: the open repository or an external root owns `pluginId`. External plugins count as open. */
function openPluginPredicate(openRoot) {
  const rows = pluginRoots({ openRoot, assemblyRoot: null, includeExternal: false })
  return (pluginId) => rows.some((row) => existsSync(join(row.path, 'plugins', pluginId, 'plugin.json')))
}

/**
 * Per external root: the bridge roles that its external channels install. A role here is a
 * role of an open or assembly plugin; external plugins never carry one.
 * @param {{ openRoot?: string, assemblyRoot?: string | null }} [opts]
 * @returns {{ root: string, roles: Record<string, { absent: unknown, channels: string[], pluginId: string }> }[]}
 */
export function externalBridgeRoleTables(opts = {}) {
  const openRoot = opts.openRoot ?? OPEN_ROOT
  const assemblyRoot = opts.assemblyRoot === undefined ? resolveAssemblyRoot(openRoot) : opts.assemblyRoot
  const includeCommercialExternal = Boolean(assemblyRoot)
  const plugins = loadAllPlugins({ openRoot, assemblyRoot, includeExternal: false })
  const { byRole, roleByPlugin } = roleTable(plugins)
  return loadChannelsByRoot({ openRoot, assemblyRoot, includeCommercialExternal })
    .filter((row) => row.role === 'external')
    .map((row) => {
      /** @type {Map<string, string[]>} */
      const channelsByRole = new Map()
      for (const channel of row.channels) {
        /** @type {Set<string>} */
        const seenRole = new Set()
        for (const pluginId of channel.plugins || []) {
          const role = roleByPlugin.get(pluginId)
          if (!role) continue
          if (seenRole.has(role)) throw new Error(`${channel.id} bridge role ${role} is filled twice`)
          seenRole.add(role)
          if (!channelsByRole.has(role)) channelsByRole.set(role, [])
          channelsByRole.get(role).push(channel.id)
        }
      }
      /** @type {Record<string, { absent: unknown, channels: string[], pluginId: string }>} */
      const roles = {}
      for (const role of [...channelsByRole.keys()].sort((a, b) => a.localeCompare(b))) {
        const declared = byRole.get(role)
        roles[role] = {
          absent: declared.absent,
          channels: channelsByRole.get(role).sort((a, b) => a.localeCompare(b)),
          pluginId: declared.pluginId,
        }
      }
      return { root: row.root, roles }
    })
}

/**
 * External plugins may not declare a bridge role; the host contract owns the role list.
 * @param {string} [openRoot]
 * @param {string | null} [assemblyRoot]
 */
export function externalBridgeDeclarationErrors(openRoot = OPEN_ROOT, assemblyRoot = resolveAssemblyRoot(openRoot)) {
  /** @type {string[]} */
  const errors = []
  const includeCommercialExternal = Boolean(assemblyRoot)
  for (const row of loadPluginsByRoot({ openRoot, assemblyRoot, includeCommercialExternal })) {
    if (row.role !== 'external') continue
    for (const plugin of row.plugins.values()) {
      if (manifestRole(plugin) || pointRole(plugin)) {
        errors.push(
          `${plugin.id} declares bridgeRole outside the open and assembly trees; bridge roles belong to the host contract`,
        )
      }
    }
  }
  return errors
}

/**
 * Write `<external root>/generated/web/pluginBridgeRoles.extra.ts` for every external root.
 * A root with no role-carrying external channel still gets an empty table.
 * @param {string} [openRoot]
 * @param {string | null} [assemblyRoot]
 */
export function writeExternalBridgeRoles(openRoot = OPEN_ROOT, assemblyRoot = resolveAssemblyRoot(openRoot)) {
  const tables = externalBridgeRoleTables({ openRoot, assemblyRoot })
  for (const row of tables) {
    const path = join(row.root, EXTRA_BRIDGE_FILE)
    mkdirSync(dirname(path), { recursive: true })
    writeFileSync(path, renderExtraBridgeRolesTs(row.roles))
  }
  return tables.length
}

/**
 * Bridge role alias for one external channel bundle: the extra module of the root that owns the channel.
 * @param {string} bundleId
 * @param {string} [openRoot]
 * @param {string | null} [assemblyRoot]
 */
export function externalBridgeRoleAlias(bundleId, openRoot = OPEN_ROOT, assemblyRoot = resolveAssemblyRoot(openRoot)) {
  const row = loadChannelsByRoot(buildRootOptions(openRoot, assemblyRoot)).find(
    (entry) => entry.role === 'external' && entry.channels.some((channel) => channel.id === bundleId),
  )
  if (!row) return []
  const target = join(row.root, EXTRA_BRIDGE_FILE)
  if (!existsSync(target)) throw new Error(`missing ${target}; run node packages/plugin-tools/write-generated.mjs`)
  return [[EXTRA_BRIDGE_MODULE, target]]
}

export function channelDistributions(openRoot, assemblyRoot = null) {
  const map = new Map()
  for (const row of loadChannelsByRoot({ openRoot, assemblyRoot, includeExternal: false })) {
    for (const channel of row.channels) {
      if (map.has(channel.id)) throw new Error(`channel ${channel.id} is declared twice`)
      if (channel.distribution !== 'open' && channel.distribution !== 'commercial') {
        throw new Error(`${channel.id} distribution must be open or commercial`)
      }
      map.set(channel.id, channel.distribution)
    }
  }
  return map
}

export function openBridgeRoleChannelErrors(openRoles, distributions) {
  /** @type {string[]} */
  const errors = []
  for (const [role, row] of Object.entries(openRoles || {})) {
    for (const id of row?.channels || []) {
      if (distributions.get(id) !== 'open') {
        errors.push(`open bridge role ${role} lists non-open channel ${id}`)
      }
    }
  }
  return errors
}

export function partitionBridgeRoles(roles, openRoot, assemblyRoot = null) {
  const distributions = channelDistributions(openRoot, assemblyRoot)
  const isOpenPlugin = openPluginPredicate(openRoot)
  /** @type {Record<string, (typeof roles)[string]>} */
  const openRoles = {}
  /** @type {Record<string, (typeof roles)[string]>} */
  const extraRoles = {}
  for (const role of Object.keys(roles)) {
    const row = roles[role]
    const openChannels = []
    const commercialChannels = []
    for (const id of row.channels || []) {
      const kind = distributions.get(id)
      if (!kind) throw new Error(`bridge role ${role} lists unknown channel ${id}`)
      if (kind === 'open') openChannels.push(id)
      else commercialChannels.push(id)
    }
    if (isOpenPlugin(row.pluginId)) {
      openRoles[role] = { ...row, channels: openChannels }
      if (commercialChannels.length) extraRoles[role] = { ...row, channels: commercialChannels }
    } else {
      if (openChannels.length) {
        throw new Error(`assembly bridge role ${role} is selected by open channel ${openChannels[0]}`)
      }
      extraRoles[role] = { ...row, channels: commercialChannels }
    }
  }
  const leaked = openBridgeRoleChannelErrors(openRoles, distributions)
  if (leaked.length) throw new Error(leaked.join('\n'))
  return { openRoles, extraRoles }
}

export function renderExtraBridgeRolesTs(roles) {
  const body = JSON.stringify(roles, null, 2)
  return `/* AUTO-GENERATED by packages/plugin-tools/bridge-roles.mjs — do not edit. */

export const EXTRA_BRIDGE_ROLES = ${body} as const
`
}

/**
 * Commercial bundles alias the empty extra module to the assembly file.
 * Open bundles keep the empty module.
 * @param {string} bundleId
 * @param {string} [openRoot]
 * @param {string | null} [assemblyRoot]
 */
export function extraBridgeRoleAlias(bundleId, openRoot = OPEN_ROOT, assemblyRoot = resolveAssemblyRoot(openRoot)) {
  if (!assemblyRoot || !bundleId) return []
  if (bundleId === 'kernel' || bundleId.endsWith('-oss') || bundleId.endsWith('-oss-x')) return []
  return extraBridgeRolesForDev(openRoot, assemblyRoot)
}

/** Dev and commercial test runs load every installed role. Open bundles do not. */
export function extraBridgeRolesForDev(openRoot = OPEN_ROOT, assemblyRoot = resolveAssemblyRoot(openRoot)) {
  if (!assemblyRoot) return []
  const target = join(assemblyRoot, EXTRA_BRIDGE_FILE)
  if (!existsSync(target)) return []
  return [[EXTRA_BRIDGE_MODULE, target]]
}

/**
 * External roots: declarations and the per-root extra file. Runs with or without an assembly root.
 * @param {string} [openRoot]
 * @param {string | null} [assemblyRoot]
 */
export function externalBridgeErrors(openRoot = OPEN_ROOT, assemblyRoot = resolveAssemblyRoot(openRoot)) {
  try {
    /** @type {string[]} */
    const errors = [...externalBridgeDeclarationErrors(openRoot, assemblyRoot)]
    for (const row of externalBridgeRoleTables({ openRoot, assemblyRoot })) {
      const externalPath = join(row.root, EXTRA_BRIDGE_FILE)
      const externalDisk = existsSync(externalPath) ? readFileSync(externalPath, 'utf8') : ''
      if (externalDisk !== renderExtraBridgeRolesTs(row.roles)) {
        errors.push(`${externalPath} drifted or missing; run node packages/plugin-tools/write-generated.mjs`)
      }
    }
    return errors
  } catch (err) {
    return [err instanceof Error ? err.message : String(err)]
  }
}

/**
 * @param {string} [openRoot]
 * @param {string} [assemblyRoot]
 */
export function bridgeRoleErrors(openRoot = OPEN_ROOT, assemblyRoot) {
  /** @type {string[]} */
  const errors = []
  try {
    const resolved = assemblyRoot === undefined ? resolveAssemblyRoot(openRoot) : assemblyRoot
    const roles = collectBridgeRoles({ openRoot, assemblyRoot: resolved })
    const { openRoles, extraRoles } = partitionBridgeRoles(roles, openRoot, resolved)
    const rendered = renderBridgeRolesTs(openRoles)
    const path = join(openRoot, GENERATED_TS)
    const disk = existsSync(path) ? readFileSync(path, 'utf8') : ''
    if (disk !== rendered) errors.push(`${GENERATED_TS} drifted from open bridgeRole declarations`)
    if (resolved) {
      const extraRendered = renderExtraBridgeRolesTs(extraRoles)
      const extraPath = join(resolved, EXTRA_BRIDGE_FILE)
      const extraDisk = existsSync(extraPath) ? readFileSync(extraPath, 'utf8') : ''
      if (extraDisk !== extraRendered) errors.push(`${EXTRA_BRIDGE_FILE} drifted from assembly bridgeRole declarations`)
    }
    errors.push(...externalBridgeErrors(openRoot, resolved))
  } catch (err) {
    return [err instanceof Error ? err.message : String(err)]
  }
  return errors
}

/**
 * @param {string} [openRoot]
 * @param {string} [assemblyRoot]
 */
export function writeBridgeRoles(openRoot = OPEN_ROOT, assemblyRoot) {
  const resolved = assemblyRoot === undefined ? resolveAssemblyRoot(openRoot) : assemblyRoot
  const roles = collectBridgeRoles({ openRoot, assemblyRoot: resolved })
  const { openRoles, extraRoles } = partitionBridgeRoles(roles, openRoot, resolved)
  const path = join(openRoot, GENERATED_TS)
  mkdirSync(dirname(path), { recursive: true })
  writeFileSync(path, renderBridgeRolesTs(openRoles))
  if (resolved) {
    const extraPath = join(resolved, EXTRA_BRIDGE_FILE)
    mkdirSync(dirname(extraPath), { recursive: true })
    writeFileSync(extraPath, renderExtraBridgeRolesTs(extraRoles))
  }
  return roles
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const roles = writeBridgeRoles()
  console.log(`bridge roles: ${Object.keys(roles).length}`)
}
