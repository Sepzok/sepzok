/**
 * Shipping builds import only the host units whose plugins are in that asset's
 * channel list. Android sideload/release share full-{region}; Play store flavors
 * use store-{region}. Dev server keeps the full index.
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, realpathSync, statSync, unlinkSync, writeFileSync } from 'node:fs'
import { basename, dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { hostUnitIndex, pluginsForProfile } from './catalog.mjs'
import { canonicalCheckout, resolveAssemblyRoot } from './assembly-root.mjs'
import { buildRootOptions, loadAllPlugins, loadChannelsByRoot, pluginRoots } from './plugin-roots.mjs'

const root = join(dirname(fileURLToPath(import.meta.url)), '../..')

const BUNDLE_IDS = [
  'full-cn',
  'full-intl',
  'full-oss',
  'full-oss-x',
  'store-cn',
  'store-intl',
  'player-cn',
  'player-intl',
  'player-oss-x',
  'ios-cn',
  'ios-intl',
  'ios-oss-x',
  'macos-cn',
  'macos-intl',
  'macos-oss-x',
  'web-cn',
  'web-intl',
  // Build check only. Not a shipping channel and not a region.
  'kernel',
]

export const HOST_BUNDLES = BUNDLE_IDS.map((id) => ({
  id,
  file: `src/lib/capability/hostPlugins.bundle-${id}.generated.ts`,
  registrars: `src/lib/capability/registrars.bundle-${id}.generated.ts`,
}))

/**
 * Channel registrar declarations under one `plugins/` directory, with absolute module paths.
 * Rows are not yet relative to any output file; callers compute the import specifier.
 */
function registrarDeclarations(pluginsDir) {
  const rows = []
  if (!existsSync(pluginsDir)) return rows
  for (const name of readdirSync(pluginsDir).sort()) {
    const manifestPath = join(pluginsDir, name, 'plugin.json')
    if (!existsSync(manifestPath)) continue
    const doc = JSON.parse(readFileSync(manifestPath, 'utf8'))
    if (doc.channelRegistrars == null) continue
    if (!Array.isArray(doc.channelRegistrars)) {
      throw new Error(`${name} channelRegistrars must be an array`)
    }
    for (const row of doc.channelRegistrars) {
      if (
        !row ||
        typeof row.module !== 'string' ||
        typeof row.export !== 'string' ||
        !Number.isInteger(row.order)
      ) {
        throw new Error(`${name} channel registrar needs module, export, and order`)
      }
      const abs = row.module.startsWith('./')
        ? join(pluginsDir, name, row.module)
        : join(dirname(pluginsDir), row.module)
      if (!existsSync(abs)) throw new Error(`${name} channel registrar missing ${row.module}`)
      const source = readFileSync(abs, 'utf8')
      if (!new RegExp(`export function ${row.export}\\b`).test(source)) {
        throw new Error(`${name} does not export function ${row.export}`)
      }
      rows.push({
        pluginId: typeof doc.id === 'string' ? doc.id : name,
        dirName: name,
        abs,
        fn: row.export,
        order: row.order,
      })
    }
  }
  rows.sort(
    (a, b) => a.order - b.order || a.pluginId.localeCompare(b.pluginId) || a.fn.localeCompare(b.fn),
  )
  return rows
}

/** Channel registrars declared on plugin.json. Bundles keep a row only when the plugin is included. */
export function loadChannelRegistrars(openRoot = root) {
  const fromDir = join(openRoot, 'src/lib/capability')
  return registrarDeclarations(join(openRoot, 'plugins')).map((row) => ({
    pluginId: row.pluginId,
    module: posixSpec(fromDir, row.abs),
    fn: row.fn,
    order: row.order,
  }))
}

export const REGISTRAR_FILE = 'src/lib/capability/registrars.assembled.ts'

export const CAPABILITY_ROWS_FILE = 'src/lib/capability/modules/pluginCapabilityRows.assembled.ts'
export const ROUTE_ROWS_FILE = 'src/lib/capability/pluginRouteRows.assembled.ts'

export const HOST_ORDER_FILE = 'src/lib/capability/hostPlugins.order.json'

export function capabilityRowsBundle(bundleId) {
  return `src/lib/capability/modules/pluginCapabilityRows.bundle-${bundleId}.generated.ts`
}

export function profilesForHostBundle(bundleId, profiles) {
  if (bundleId === 'kernel') return []
  const kind = bundleId.slice(0, bundleId.indexOf('-'))
  const region = bundleId.slice(kind.length + 1)
  let matched
  if (kind === 'full') {
    matched = profiles.filter(
      (profile) =>
        profile.platform === 'android' &&
        profile.region === region &&
        profile.tier !== 'player' &&
        profile.channel !== 'store',
    )
  } else if (kind === 'store') {
    matched = profiles.filter(
      (profile) => profile.platform === 'android' && profile.region === region && profile.channel === 'store',
    )
  } else if (kind === 'player') {
    matched = profiles.filter((profile) => profile.id === `android-player-${region}-sideload`)
  } else if (kind === 'ios' || kind === 'macos') {
    matched = profiles.filter((profile) => profile.platform === kind && profile.region === region)
  } else if (kind === 'web') {
    matched = profiles.filter((profile) => profile.id === `web-${region}`)
  } else {
    throw new Error(`unknown host bundle ${bundleId}`)
  }
  if (matched.length === 0) throw new Error(`${bundleId} matches no shipping profile`)
  return matched
}

/**
 * Whether a host unit ships in a bundle whose channel plugins are `pluginIds`.
 * `listed` is the id set of hostPlugins.order.json. A listed unit with no file in the
 * loaded roots is not in this checkout, so no bundle carries it. An id that is neither
 * classified by the index nor listed throws.
 * @param {string} id
 * @param {Set<string>} pluginIds
 * @param {{ kernel: string[], owners: Record<string, string[]>, unfinished: string[] }} index
 * @param {Set<string>} listed
 */
export function unitIncluded(id, pluginIds, index, listed) {
  if (index.kernel.includes(id)) return true
  if (index.unfinished.includes(id)) return false
  if (Object.prototype.hasOwnProperty.call(index.owners, id)) {
    return index.owners[id].some((pluginId) => pluginIds.has(pluginId))
  }
  if (listed.has(id)) return false
  throw new Error(`unclassified host plugin ${id}`)
}

function parseAssembled(source) {
  return [...source.matchAll(/^import \{ hostPlugin as (\w+), hostRegistration as (\w+) \} from '([^']+)'$/gm)].map((match) => ({
    binding: match[1],
    registration: match[2],
    spec: match[3],
  }))
}

export const ASSEMBLY_BUNDLE_DIR = 'generated/host-bundles'
export const DEV_HOST_INDEX = 'hostPlugins.dev.ts'
export const BUNDLE_PLUGINS_FILE = 'bundle-plugins.json'

function camel(id) {
  return id.replace(/-([a-z0-9])/g, (_, char) => char.toUpperCase())
}

function posixSpec(fromDir, target) {
  let spec = relative(fromDir, target).split('\\').join('/')
  if (!spec.startsWith('.')) spec = `./${spec}`
  return spec
}

function walkHostUnits(dir, out) {
  let names = []
  try {
    names = readdirSync(dir)
  } catch {
    return
  }
  for (const name of names) {
    if (name === 'node_modules' || name === 'dist' || name === 'generated') continue
    const path = join(dir, name)
    if (statSync(path).isDirectory()) walkHostUnits(path, out)
    else if (name.endsWith('.ts') && !name.endsWith('.test.ts') && path.includes('/web/host-units/')) {
      out.push(path)
    }
  }
}

const sep = '/'

function unitIdFromSpec(spec) {
  return spec.match(/\/([^/]+)\.ts$/)?.[1] ?? ''
}

export function renderHostBundle(units, pluginIds, options = {}) {
  const typeSpec = options.typeSpec ?? '.'
  const bundled = Object.prototype.hasOwnProperty.call(options, 'bundled')
    ? options.bundled
    : [...pluginIds].sort()
  const lines = [
    '/* Generated by packages/plugin-tools/host-bundle-index.mjs. Do not edit. */',
    `import type { HostPlugin } from '${typeSpec}/hostPluginTypes.ts'`,
    `import type { HostUnitRegistration } from '${typeSpec}/hostUnitRegistration.ts'`,
  ]
  for (const unit of units) {
    lines.push(`import { hostPlugin as ${unit.binding}, hostRegistration as ${unit.registration} } from '${unit.spec}'`)
  }
  lines.push('')
  lines.push('export const HOST_PLUGIN_UNITS: { plugin: HostPlugin, registration: HostUnitRegistration }[] = [')
  for (const unit of units) {
    lines.push(`  { plugin: ${unit.binding}, registration: ${unit.registration} },`)
  }
  lines.push(']')
  lines.push('export const HOST_PLUGINS: HostPlugin[] = HOST_PLUGIN_UNITS.map((unit) => unit.plugin)')
  lines.push(`export const BUNDLED_CHANNEL_PLUGINS: readonly string[] | null = ${bundled === null ? 'null' : JSON.stringify(bundled)}`)
  lines.push('')
  return lines.join('\n')
}

function renderRegistrars(rows) {
  const lines = [
    '/* Generated by packages/plugin-tools/host-bundle-index.mjs. Do not edit. */',
  ]
  for (const row of rows) {
    lines.push(`import { ${row.fn} } from '${row.module}'`)
  }
  lines.push('')
  lines.push('export function registerChannelRegistrars(): void {')
  for (const row of rows) lines.push(`  ${row.fn}()`)
  lines.push('}')
  lines.push('')
  return lines.join('\n')
}

function capabilityModulePlugins(openRoot) {
  const dir = join(openRoot, 'plugins')
  return readdirSync(dir)
    .filter((name) => existsSync(join(dir, name, 'web/capability-modules.ts')))
    .sort()
}

function capabilityBinding(id) {
  const camel = id.replace(/-([a-z0-9])/g, (_, char) => char.toUpperCase())
  return `${camel}Modules`
}

/** `entries` are `{ id, spec }`; `spec` is already relative to the output file. */
function renderCapabilityRowEntries(entries) {
  const lines = [
    '/* Generated by packages/plugin-tools/host-bundle-index.mjs. Do not edit. */',
  ]
  for (const { id, spec } of entries) {
    lines.push(`import { capabilityModules as ${capabilityBinding(id)} } from '${spec}'`)
  }
  lines.push('')
  lines.push('export const PLUGIN_CAPABILITY_ROWS = [')
  for (const { id } of entries) lines.push(`  ...${capabilityBinding(id)},`)
  lines.push(']')
  lines.push('')
  return lines.join('\n')
}

function renderCapabilityRows(pluginIds) {
  return renderCapabilityRowEntries(
    pluginIds.map((id) => ({ id, spec: `../../../../plugins/${id}/web/capability-modules.ts` })),
  )
}

function routePlugins(openRoot) {
  const dir = join(openRoot, 'plugins')
  return readdirSync(dir)
    .filter((name) => existsSync(join(dir, name, 'web/routes.ts')))
    .sort()
}

function routeBinding(id) {
  const camel = id.replace(/-([a-z0-9])/g, (_, char) => char.toUpperCase())
  return `${camel}Routes`
}

export function routeRowsBundle(bundleId) {
  return `src/lib/capability/pluginRouteRows.bundle-${bundleId}.generated.ts`
}

/** `entries` are `{ id, spec }`; `spec` is already relative to the output file. */
function renderRouteRowEntries(entries) {
  const lines = [
    '/* Generated by packages/plugin-tools/host-bundle-index.mjs. Do not edit. */',
  ]
  for (const { id, spec } of entries) {
    lines.push(`import { routes as ${routeBinding(id)} } from '${spec}'`)
  }
  lines.push('')
  lines.push('export const PLUGIN_ROUTE_ROWS = [')
  for (const { id } of entries) lines.push(`  ...${routeBinding(id)},`)
  lines.push(']')
  lines.push('')
  return lines.join('\n')
}

function renderRouteRows(pluginIds) {
  return renderRouteRowEntries(
    pluginIds.map((id) => ({ id, spec: `../../../plugins/${id}/web/routes.ts` })),
  )
}

export function pluginIdsForBundle(bundleId, profiles) {
  const pluginIds = new Set()
  for (const profile of profilesForHostBundle(bundleId, profiles)) {
    for (const id of pluginsForProfile(profile)) pluginIds.add(id)
  }
  return pluginIds
}

/**
 * External roots: their host units are commercial-style units (absolute file, no
 * open-tree spec). Only external channel bundles and the dev index import them.
 */
function unitsById(openRoot, assemblyRoot, externalRoots = []) {
  const assembled = readFileSync(join(openRoot, 'src/lib/capability/hostPlugins.assembled.ts'), 'utf8')
  const capabilityDir = join(openRoot, 'src/lib/capability')
  /** @type {Map<string, { id: string, binding: string, registration: string, spec: string, file: string, commercial: boolean }>} */
  const byId = new Map()
  for (const row of parseAssembled(assembled)) {
    const id = unitIdFromSpec(row.spec)
    if (!id) throw new Error(`host unit import has no file name: ${row.spec}`)
    if (byId.has(id)) throw new Error(`host unit ${id} is declared more than once`)
    byId.set(id, { ...row, id, file: resolve(capabilityDir, row.spec), commercial: false })
  }
  const assemblyPresent = Boolean(assemblyRoot) && existsSync(join(assemblyRoot, 'plugins'))
  const sources = [
    ...(assemblyPresent ? [join(assemblyRoot, 'plugins')] : []),
    ...externalRoots.map((path) => join(path, 'plugins')).filter((dir) => existsSync(dir)),
  ]
  for (const pluginsDir of sources) {
    const files = []
    walkHostUnits(pluginsDir, files)
    for (const file of files) {
      const id = basename(file, '.ts')
      if (byId.has(id)) throw new Error(`host unit ${id} is declared more than once`)
      const binding = camel(id)
      byId.set(id, {
        id,
        binding,
        registration: `${binding}Registration`,
        spec: '',
        file,
        commercial: true,
      })
    }
  }
  const bindings = new Set()
  for (const unit of byId.values()) {
    if (bindings.has(unit.binding)) throw new Error(`host unit binding ${unit.binding} is used twice`)
    bindings.add(unit.binding)
  }
  return { byId, assemblyPresent }
}

/**
 * Order pin first (hostPlugins.order.json, as listed), then every other wired unit by
 * (owning plugin id, unit id). Kernel units have no owner, so they sort first.
 */
function unitSequence(order, byId, index) {
  const listed = new Set(order)
  const ownerOf = (id) =>
    Object.prototype.hasOwnProperty.call(index.owners, id) ? index.owners[id][0] : ''
  const rest = [...byId.keys()]
    .filter((id) => !listed.has(id))
    .sort((a, b) => ownerOf(a).localeCompare(ownerOf(b)) || a.localeCompare(b))
  return [...order, ...rest]
}

export function selectUnits(order, pluginIds, byId, index) {
  const listed = new Set(order)
  const units = []
  const missing = []
  for (const id of unitSequence(order, byId, index)) {
    if (pluginIds && !unitIncluded(id, pluginIds, index, listed)) continue
    const unit = byId.get(id)
    if (!unit) missing.push(id)
    else units.push(unit)
  }
  return { units, missing }
}

function rebaseToCheckout(abs, fromRoot, toRoot) {
  if (!fromRoot || !toRoot || fromRoot === toRoot) return abs
  const prefix = fromRoot.endsWith('/') ? fromRoot : `${fromRoot}/`
  if (abs === fromRoot) return toRoot
  if (abs.startsWith(prefix)) return join(toRoot, abs.slice(prefix.length))
  return abs
}

function renderExternal(units, pluginIds, outputFile, siblingCapability, bundled) {
  const fromDir = dirname(outputFile)
  const rewritten = units.map((unit) => ({
    ...unit,
    spec: posixSpec(fromDir, unit.commercial ? unit.file : resolve(siblingCapability, unit.spec)),
  }))
  /** @type {{ typeSpec: string, bundled?: unknown }} */
  const options = { typeSpec: posixSpec(fromDir, siblingCapability) }
  if (bundled !== undefined) options.bundled = bundled
  return renderHostBundle(rewritten, pluginIds ?? [], options)
}

/**
 * Every channel in an external root is its own host bundle; its id is the channel id.
 * A channel id that equals a shipping bundle id throws when the root was listed via
 * SEPZOK_PLUGIN_ROOTS. Sibling commercial channel catalogs (cn/intl) may appear when
 * SEPZOK_ASSEMBLY_ROOT is unset — assembly normally shadow-mounts them; without it they
 * are not external host bundles, so skip those shipping ids instead of failing open builds.
 * @param {{ openRoot?: string, assemblyRoot?: string | null, env?: Record<string, string | undefined> }} [input]
 * @returns {{ id: string, root: string, plugins: string[] }[]}
 */
export function externalHostBundles(input = {}) {
  const out = []
  for (const row of loadChannelsByRoot(input)) {
    if (row.role !== 'external') continue
    for (const channel of row.channels) {
      if (BUNDLE_IDS.includes(channel.id)) {
        if (row.via === 'env') {
          throw new Error(`external channel ${channel.id} uses a shipping host bundle id`)
        }
        continue
      }
      const plugins = [...new Set(channel.plugins || [])].sort((a, b) => a.localeCompare(b))
      out.push({ id: channel.id, root: row.root, plugins })
    }
  }
  return out
}

/** Logical names of one external bundle's four generated files, all under `<root>/generated/host-bundles/`. */
export function externalBundleFiles(bundleId, input = {}) {
  const bundle = externalHostBundles(input).find((row) => row.id === bundleId)
  if (!bundle) return null
  const dir = join(bundle.root, ASSEMBLY_BUNDLE_DIR)
  return {
    host: join(dir, `hostPlugins.bundle-${bundleId}.generated.ts`),
    registrars: join(dir, `registrars.bundle-${bundleId}.generated.ts`),
    capabilityRows: join(dir, `pluginCapabilityRows.bundle-${bundleId}.generated.ts`),
    routeRows: join(dir, `pluginRouteRows.bundle-${bundleId}.generated.ts`),
  }
}

/** Whether a host bundle id names an external channel rather than a shipping bundle. */
export function isExternalBundleId(bundleId, input = {}) {
  return Boolean(bundleId) && externalHostBundles(input).some((row) => row.id === bundleId)
}

function externalRootPaths(input) {
  return pluginRoots(input)
    .filter((row) => row.role === 'external')
    .map((row) => row.path)
}

/**
 * Host bundle files for every external channel. Sources are the plugins that channel
 * lists, found in any root. Imports are written relative to the external output directory.
 */
function externalBundleWrites(input, order, byId, index, siblingCapability, onlyChannelId = '') {
  const { openRoot, assemblyRoot } = input
  const roots = pluginRoots({ openRoot, assemblyRoot })
  const manifests = loadAllPlugins({ openRoot, assemblyRoot })
  const declarations = roots
    .flatMap((row) => registrarDeclarations(join(row.path, 'plugins')))
    .sort((a, b) => a.order - b.order || a.pluginId.localeCompare(b.pluginId) || a.fn.localeCompare(b.fn))
  /** @type {{ logical: null, path: string, source: string, external: true }[]} */
  const writes = []
  for (const bundle of externalHostBundles({ openRoot, assemblyRoot })) {
    if (onlyChannelId && bundle.id !== onlyChannelId) continue
    const pluginIds = new Set(bundle.plugins)
    const dir = join(bundle.root, ASSEMBLY_BUNDLE_DIR)
    const files = externalBundleFiles(bundle.id, { openRoot, assemblyRoot })
    /** @type {{ id: string, spec: string }[]} */
    const capEntries = []
    /** @type {{ id: string, spec: string }[]} */
    const routeEntries = []
    for (const id of bundle.plugins) {
      const manifest = manifests.get(id)
      if (!manifest) throw new Error(`${bundle.id} lists ${id}, which is in no plugin root`)
      const name = basename(manifest.dir)
      const cap = join(manifest.dir, 'web/capability-modules.ts')
      if (existsSync(cap)) capEntries.push({ id: name, spec: posixSpec(dir, cap) })
      const route = join(manifest.dir, 'web/routes.ts')
      if (existsSync(route)) routeEntries.push({ id: name, spec: posixSpec(dir, route) })
    }
    const selected = selectUnits(order, pluginIds, byId, index)
    if (selected.missing.length) {
      throw new Error(`${bundle.id} is missing host units ${selected.missing.join(', ')}`)
    }
    writes.push({
      logical: null,
      path: files.host,
      source: renderExternal(selected.units, pluginIds, files.host, siblingCapability),
      external: true,
    })
    writes.push({
      logical: null,
      path: files.registrars,
      source: renderRegistrars(
        declarations
          .filter((row) => pluginIds.has(row.pluginId))
          .map((row) => ({ module: posixSpec(dir, row.abs), fn: row.fn })),
      ),
      external: true,
    })
    writes.push({
      logical: null,
      path: files.capabilityRows,
      source: renderCapabilityRowEntries(capEntries),
      external: true,
    })
    writes.push({
      logical: null,
      path: files.routeRows,
      source: renderRouteRowEntries(routeEntries),
      external: true,
    })
  }
  return writes
}

/**
 * The open tree's order pins without commercial units. The order file is written
 * from these pins, so a commercial id can never enter the open tree through it.
 * @param {string[]} order
 * @param {Map<string, { commercial: boolean }>} byId
 */
function openOrderPins(order, byId) {
  return order.filter((id) => !byId.get(id)?.commercial)
}

function externalPlanInputs(openRoot, assemblyRoot) {
  const { byId } = unitsById(openRoot, assemblyRoot, externalRootPaths({ openRoot, assemblyRoot }))
  const order = openOrderPins(JSON.parse(readFileSync(join(openRoot, 'src/lib/capability/hostPlugins.order.json'), 'utf8')), byId)
  const index = hostUnitIndex({ openRoot, assemblyRoot })
  const siblingCapability = join(canonicalCheckout(openRoot, 'apps/ios-shell'), 'src/lib/capability')
  return { order, byId, index, siblingCapability }
}

/**
 * Host bundle files of external channels alone. A tree without the shipping catalog (the
 * public tree) has no open bundle plan, but its external channels still need their own files.
 */
export function externalBundleOnlyWrites(openRoot = root, assemblyRoot = resolveAssemblyRoot(), onlyChannelId = '') {
  const { order, byId, index, siblingCapability } = externalPlanInputs(openRoot, assemblyRoot)
  return externalBundleWrites({ openRoot, assemblyRoot }, order, byId, index, siblingCapability, onlyChannelId)
}

export function hostBundlePlan(openRoot = root, assemblyRoot = resolveAssemblyRoot(), profiles) {
  if (!profiles) throw new Error('host bundle plan needs profiles from the matrix sync')
  const { byId, assemblyPresent } = unitsById(openRoot, assemblyRoot, externalRootPaths({ openRoot, assemblyRoot }))
  const order = openOrderPins(JSON.parse(readFileSync(join(openRoot, 'src/lib/capability/hostPlugins.order.json'), 'utf8')), byId)
  // One disk scan per plan; every bundle and the dev index read this same index.
  const index = hostUnitIndex({ openRoot, assemblyRoot })
  const linkOpen = canonicalCheckout(openRoot, 'apps/ios-shell')
  const linkAssembly = assemblyRoot ? canonicalCheckout(assemblyRoot, 'apple/ROOT') : ''
  const siblingCapability = join(linkOpen, 'src/lib/capability')
  const externalUnits = (units) =>
    units.map((unit) =>
      unit.commercial ? { ...unit, file: rebaseToCheckout(unit.file, assemblyRoot, linkAssembly) } : unit,
    )
  const externalOutput = (output) =>
    linkAssembly ? join(linkAssembly, ASSEMBLY_BUNDLE_DIR, basename(output)) : output
  const capabilityPlugins = capabilityModulePlugins(openRoot)
  const routes = routePlugins(openRoot)
  const registrars = loadChannelRegistrars(openRoot)
  /** @type {Record<string, string>} */
  const sources = {
    [REGISTRAR_FILE]: renderRegistrars(registrars),
    [CAPABILITY_ROWS_FILE]: renderCapabilityRows(capabilityPlugins),
    [ROUTE_ROWS_FILE]: renderRouteRows(routes),
  }
  /** @type {{ logical: string | null, path: string, source: string, external: boolean }[]} */
  const writes = []
  const remember = (logical, path, source, external) => {
    if (logical) sources[logical] = source
    writes.push({ logical, path, source, external })
  }
  /** @type {Record<string, string[]>} */
  const bundlePlugins = {}
  for (const bundle of HOST_BUNDLES) {
    let pluginIds
    try {
      pluginIds = pluginIdsForBundle(bundle.id, profiles)
    } catch (err) {
      if (err instanceof Error && err.message.includes('matches no')) continue
      throw err
    }
    bundlePlugins[bundle.id] = [...pluginIds].sort((a, b) => a.localeCompare(b))
    const selected = selectUnits(order, pluginIds, byId, index)
    remember(
      bundle.registrars,
      join(openRoot, bundle.registrars),
      renderRegistrars(registrars.filter((row) => pluginIds.has(row.pluginId))),
      false,
    )
    remember(
      capabilityRowsBundle(bundle.id),
      join(openRoot, capabilityRowsBundle(bundle.id)),
      renderCapabilityRows(capabilityPlugins.filter((id) => pluginIds.has(id))),
      false,
    )
    remember(
      routeRowsBundle(bundle.id),
      join(openRoot, routeRowsBundle(bundle.id)),
      renderRouteRows(routes.filter((id) => pluginIds.has(id))),
      false,
    )
    if (selected.missing.length && !assemblyPresent) continue
    if (selected.missing.length) {
      throw new Error(`${bundle.id} is missing host units ${selected.missing.join(', ')}`)
    }
    const external = selected.units.some((unit) => unit.commercial)
    if (external) {
      const output = join(assemblyRoot, ASSEMBLY_BUNDLE_DIR, basename(bundle.file))
      remember(
        bundle.file,
        output,
        renderExternal(externalUnits(selected.units), pluginIds, externalOutput(output), siblingCapability),
        true,
      )
    } else {
      remember(bundle.file, join(openRoot, bundle.file), renderHostBundle(selected.units, pluginIds), false)
    }
  }
  for (const write of externalBundleWrites({ openRoot, assemblyRoot }, order, byId, index, siblingCapability)) {
    writes.push(write)
  }
  /**
   * The order file is generated: pinned entries (first) keep their curated
   * order, every other discovered unit appends deterministically by
   * (owner, unit). Generated output means plugin adds/removes never require
   * editing the pin by hand; drift fails plugin:check.
   * This file lives in the open tree, so it names open units only. Commercial
   * units (assembly or external roots) are not written here; their bundles
   * order them by owner after the open pins.
   */
  const openById = new Map([...byId].filter(([, unit]) => !unit.commercial))
  remember(
    HOST_ORDER_FILE,
    join(openRoot, HOST_ORDER_FILE),
    `${JSON.stringify(unitSequence(order, openById, index), null, 2)}\n`,
    false,
  )
  if (assemblyPresent) {
    remember(
      null,
      join(assemblyRoot, ASSEMBLY_BUNDLE_DIR, BUNDLE_PLUGINS_FILE),
      `${JSON.stringify(bundlePlugins, null, 2)}\n`,
      true,
    )
    // The dev index is committed in the assembly checkout, so it lists only open and assembly units.
    // External units are reachable through their channel's own bundle.
    const externalRoots = externalRootPaths({ openRoot, assemblyRoot }).map((path) => (path.endsWith('/') ? path : `${path}/`))
    const devById = new Map([...byId].filter(([, unit]) => !externalRoots.some((prefix) => unit.file.startsWith(prefix))))
    const selected = selectUnits(order, null, devById, index)
    if (selected.missing.length) {
      throw new Error(`dev host index is missing host units ${selected.missing.join(', ')}`)
    }
    const output = join(assemblyRoot, ASSEMBLY_BUNDLE_DIR, DEV_HOST_INDEX)
    remember(null, output, renderExternal(externalUnits(selected.units), null, externalOutput(output), siblingCapability, null), true)
  }
  for (const logical of [REGISTRAR_FILE, CAPABILITY_ROWS_FILE, ROUTE_ROWS_FILE]) {
    writes.push({ logical, path: join(openRoot, logical), source: sources[logical], external: false })
  }
  return { sources, writes }
}

export function hostBundleSources(openRoot = root, assemblyRoot = resolveAssemblyRoot(), profiles) {
  return hostBundlePlan(openRoot, assemblyRoot, profiles).sources
}

/**
 * Shipping bundle files by name. The assembly directory wins, then every external root's
 * generated directory, then this checkout. A missing file names the generator to run.
 */
export function resolveHostBundleFile(openRoot, logicalRel, assemblyRoot = resolveAssemblyRoot()) {
  const name = basename(logicalRel)
  const dirs = [
    ...(assemblyRoot ? [join(assemblyRoot, ASSEMBLY_BUNDLE_DIR)] : []),
    ...externalRootPaths(buildRootOptions(openRoot, assemblyRoot)).map((path) => join(path, ASSEMBLY_BUNDLE_DIR)),
  ]
  for (const dir of dirs) {
    const found = join(dir, name)
    if (existsSync(found)) return found
  }
  const local = join(openRoot, logicalRel)
  if (existsSync(local)) return local
  throw new Error(`missing host bundle ${logicalRel}; run node packages/plugin-tools/write-generated.mjs`)
}

/**
 * Plugin ids each host bundle carries, written beside the generated bundle indexes
 * so a build resolves per-bundle plugin files without reading the shipping matrix.
 */
export function bundlePluginIds(bundleId, assemblyRoot = resolveAssemblyRoot(), openRoot = root) {
  const external = externalHostBundles(buildRootOptions(openRoot, assemblyRoot)).find((row) => row.id === bundleId)
  if (external) return new Set(external.plugins)
  if (!assemblyRoot) return null
  const file = join(assemblyRoot, ASSEMBLY_BUNDLE_DIR, BUNDLE_PLUGINS_FILE)
  if (!existsSync(file)) throw new Error(`missing ${BUNDLE_PLUGINS_FILE}; run node packages/plugin-tools/write-generated.mjs`)
  const table = JSON.parse(readFileSync(file, 'utf8'))
  if (!table[bundleId]) throw new Error(`${BUNDLE_PLUGINS_FILE} has no bundle ${bundleId}`)
  return new Set(table[bundleId])
}

export function commercialDevIndexPath(openRoot, assemblyRoot = resolveAssemblyRoot()) {
  if (!assemblyRoot) return null
  const file = join(assemblyRoot, ASSEMBLY_BUNDLE_DIR, DEV_HOST_INDEX)
  return existsSync(file) ? file : null
}

/**
 * Plugin sources are written as if `plugins/` lived inside this checkout.
 * A symlink mount realpaths them into the plugin repo, so a relative import
 * that climbs to `src/` or `apps/` misses. Map such a file back onto the
 * checkout path. Files outside that mount stay unchanged.
 * @param {string} openRoot
 * @param {string} filePath
 */
export function hostFacingPluginFile(openRoot, filePath) {
  if (typeof filePath !== 'string' || !filePath) return filePath
  const bare = filePath.split('?')[0]
  let pluginsReal = ''
  try {
    pluginsReal = realpathSync(join(openRoot, 'plugins'))
  } catch {
    return filePath
  }
  let real = bare
  try {
    real = realpathSync(bare)
  } catch {
    return filePath
  }
  if (real !== pluginsReal && !real.startsWith(`${pluginsReal}${sep}`)) return filePath
  return `${join(openRoot, 'plugins')}${real.slice(pluginsReal.length)}`
}

/**
 * Rewrite a relative import that names another checkout's src or plugins
 * onto this checkout. Returns null when the specifier already names this
 * checkout, or when the tail is not a file here.
 * @param {string} openRoot
 * @param {string} source
 */
export function rewriteSiblingCheckoutImport(openRoot, source) {
  if (typeof source !== 'string' || !source) return null
  const match = source.replaceAll('\\', '/').match(/^((?:\.\.\/)+)([^/]+)\/((?:src|plugins)\/.*)$/)
  if (!match) return null
  const dirName = match[2]
  const tail = match[3]
  let base = openRoot
  try {
    base = realpathSync(openRoot)
  } catch {
    base = openRoot
  }
  if (basename(base) === dirName) return null
  const candidate = join(base, tail)
  if (!existsSync(candidate)) return null
  try {
    return realpathSync(candidate)
  } catch {
    return candidate
  }
}

function sameExternalBundle(recorded, source, openRoot) {
  if (recorded === source) return true
  const name = basename(canonicalCheckout(openRoot, 'apps/ios-shell'))
  const normalize = (text) => text.replace(/((?:\.\.\/)+)[^/\n]+(?=\/(?:src|plugins)\/)/g, `$1${name}`)
  return normalize(recorded) === normalize(source)
}

function writeDriftErrors(writes, openRoot) {
  /** @type {string[]} */
  const errors = []
  for (const write of writes) {
    let recorded = ''
    try {
      recorded = readFileSync(write.path, 'utf8')
    } catch {
      errors.push(`missing ${write.logical ?? basename(write.path)}; run node packages/plugin-tools/write-generated.mjs`)
      continue
    }
    const same = write.external
      ? sameExternalBundle(recorded, write.source, openRoot)
      : recorded === write.source
    if (!same) {
      errors.push(`${write.logical ?? basename(write.path)} drifted; run node packages/plugin-tools/write-generated.mjs`)
    }
    if (write.external && write.logical && existsSync(join(openRoot, write.logical))) {
      errors.push(`${write.logical} belongs in the assembly host bundle directory`)
    }
  }
  return errors
}

export function hostBundleErrors(openRoot = root, assemblyRoot = resolveAssemblyRoot(), profiles) {
  if (!profiles) return ['host bundle check needs profiles from the matrix sync']
  /** @type {string[]} */
  const errors = []
  let plan
  try {
    plan = hostBundlePlan(openRoot, assemblyRoot, profiles)
  } catch (err) {
    return [err instanceof Error ? err.message : String(err)]
  }
  errors.push(...writeDriftErrors(plan.writes, openRoot))
  const dir = join(openRoot, 'src/lib/capability')
  for (const name of readdirSync(dir)) {
    if (!name.startsWith('hostPlugins.bundle-') || !name.endsWith('.generated.ts')) continue
    const logical = `src/lib/capability/${name}`
    if (!Object.prototype.hasOwnProperty.call(plan.sources, logical)) {
      errors.push(`${logical} is not an open host bundle`)
    }
  }
  return errors
}

export function externalBundleOnlyErrors(openRoot = root, assemblyRoot = resolveAssemblyRoot()) {
  try {
    return writeDriftErrors(externalBundleOnlyWrites(openRoot, assemblyRoot), openRoot)
  } catch (err) {
    return [err instanceof Error ? err.message : String(err)]
  }
}

export function writeExternalBundleOnly(openRoot = root, assemblyRoot = resolveAssemblyRoot()) {
  const writes = externalBundleOnlyWrites(openRoot, assemblyRoot)
  for (const write of writes) {
    mkdirSync(dirname(write.path), { recursive: true })
    writeFileSync(write.path, write.source)
  }
  return writes.length
}

export function writeHostBundles(openRoot = root, assemblyRoot = resolveAssemblyRoot(), profiles) {
  const plan = hostBundlePlan(openRoot, assemblyRoot, profiles)
  for (const write of plan.writes) {
    mkdirSync(dirname(write.path), { recursive: true })
    writeFileSync(write.path, write.source)
    if (write.external && write.logical) {
      const stale = join(openRoot, write.logical)
      if (existsSync(stale)) unlinkSync(stale)
    }
  }
  return plan.writes.length
}
