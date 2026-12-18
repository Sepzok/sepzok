/**
 * Aggregate extension-point declarations into the kernel registry.
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { resolveAssemblyRoot } from './assembly-root.mjs'
import { pluginDirs } from './plugin-roots.mjs'

const here = dirname(fileURLToPath(import.meta.url))
export const OPEN_ROOT = join(here, '../..')
export const GENERATED_TS = 'src/lib/capability/centralRegistry.generated.ts'
export const GENERATED_SPACES = 'src/lib/capability/hostSpaces.generated.ts'
export const GENERATED_REGISTRARS = 'src/lib/capability/hostRegistrars.generated.ts'
export const GENERATED_JSON = 'docs/plugin-contract/central-registry.json'

const LIST_KEYS = [
  'gatewayBlockedSpaces',
  'lightAppConnections',
  'lightAppCapabilities',
]

const IDENT = /^[A-Za-z_][A-Za-z0-9_]*$/

function readJson(path) {
  return JSON.parse(readFileSync(path, 'utf8'))
}

function walk(dir, out, nameTest) {
  if (!existsSync(dir)) return
  for (const name of readdirSync(dir)) {
    if (name === 'node_modules' || name === 'dist') continue
    const path = join(dir, name)
    if (statSync(path).isDirectory()) walk(path, out, nameTest)
    else if (nameTest(name)) out.push(path)
  }
}

function takeList(row, key, label) {
  if (row[key] == null) return []
  if (!Array.isArray(row[key])) throw new Error(`${label} ${key} must be an array`)
  return row[key].map((item) => {
    if (typeof item !== 'string' || !item.trim()) {
      throw new Error(`${label} ${key} has a blank entry`)
    }
    return item
  })
}

function takeRuntimeFields(row, label, fromDir, openRoot) {
  if (row.runtimeFields == null) return []
  if (!Array.isArray(row.runtimeFields)) {
    throw new Error(`${label} runtimeFields must be an array`)
  }
  const srcRoot = resolve(openRoot, 'src')
  return row.runtimeFields.map((item) => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      throw new Error(`${label} runtime field must be an object`)
    }
    const name = item.name
    const exportName = item.export
    const modulePath = item.module
    if (typeof name !== 'string' || !IDENT.test(name)) {
      throw new Error(`${label} runtime field name is invalid`)
    }
    if (typeof exportName !== 'string' || !IDENT.test(exportName)) {
      throw new Error(`${label} runtime field ${name} export is invalid`)
    }
    if (typeof modulePath !== 'string' || !modulePath.startsWith('./')) {
      throw new Error(`${label} runtime field ${name} module must be a relative ./ path`)
    }
    const file = resolve(fromDir, modulePath)
    if (file !== srcRoot && !file.startsWith(`${srcRoot}${sep}`)) {
      throw new Error(`${label} runtime field ${name} module must live under src`)
    }
    if (!existsSync(file)) {
      throw new Error(`${label} runtime field ${name} module is missing`)
    }
    const text = readFileSync(file, 'utf8')
    if (!new RegExp(`export function ${exportName}\\b`).test(text)) {
      throw new Error(`${label} runtime field ${name} does not export ${exportName}`)
    }
    return {
      name,
      exportName,
      module: file,
      optional: item.optional === true,
    }
  })
}

function takeHostSpaces(row, label) {
  if (row.hostSpaces == null) return []
  if (!Array.isArray(row.hostSpaces)) {
    throw new Error(`${label} hostSpaces must be an array`)
  }
  return row.hostSpaces.map((item) => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      throw new Error(`${label} host space must be an object`)
    }
    if (typeof item.key !== 'string' || !IDENT.test(item.key)) {
      throw new Error(`${label} host space key is invalid`)
    }
    if (typeof item.id !== 'string' || !item.id.trim() || /[\s']/.test(item.id)) {
      throw new Error(`${label} host space ${item.key} id is invalid`)
    }
    return { key: item.key, id: item.id }
  })
}

function takeRegistrars(row, label, fromDir, openRoot) {
  if (row.registrars == null) return []
  if (!Array.isArray(row.registrars)) {
    throw new Error(`${label} registrars must be an array`)
  }
  const srcRoot = resolve(openRoot, 'src')
  return row.registrars.map((item) => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      throw new Error(`${label} registrar must be an object`)
    }
    const exportName = item.export
    const modulePath = item.module
    if (typeof exportName !== 'string' || !IDENT.test(exportName)) {
      throw new Error(`${label} registrar export is invalid`)
    }
    if (typeof modulePath !== 'string' || !modulePath.startsWith('./')) {
      throw new Error(`${label} registrar ${exportName} module must be a relative ./ path`)
    }
    if (!Number.isInteger(item.order) || item.order < 0) {
      throw new Error(`${label} registrar ${exportName} order is invalid`)
    }
    const file = resolve(fromDir, modulePath)
    if (file !== srcRoot && !file.startsWith(`${srcRoot}${sep}`)) {
      throw new Error(`${label} registrar ${exportName} module must live under src`)
    }
    if (!existsSync(file)) throw new Error(`${label} registrar ${exportName} module is missing`)
    const text = readFileSync(file, 'utf8')
    if (!new RegExp(`export function ${exportName}\\b`).test(text)) {
      throw new Error(`${label} registrar ${exportName} does not export ${exportName}`)
    }
    return { exportName, module: file, order: item.order }
  })
}

function takeHostPluginKinds(row, label) {
  if (row.hostPluginKinds == null) return []
  if (!Array.isArray(row.hostPluginKinds)) {
    throw new Error(`${label} hostPluginKinds must be an array`)
  }
  return row.hostPluginKinds.map((item) => {
    if (typeof item !== 'string' || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(item)) {
      throw new Error(`${label} host plugin kind is invalid`)
    }
    return item
  })
}

/**
 * @param {{ openRoot?: string, assemblyRoot?: string, pointDirs?: string[] }} [opts]
 */
export function collectCentralRegistry(opts = {}) {
  const openRoot = opts.openRoot ?? OPEN_ROOT
  const assemblyRoot = opts.assemblyRoot === undefined ? resolveAssemblyRoot() : opts.assemblyRoot
  /** @type {Record<string, Set<string>>} */
  const sets = {
    gatewayBlockedSpaces: new Set(),
    lightAppConnections: new Set(),
    lightAppCapabilities: new Set(),
  }
  /** @type {{ name: string, exportName: string, module: string, optional: boolean }[]} */
  const readers = []
  /** @type {Map<string, string>} */
  const spaces = new Map()
  /** @type {Set<string>} */
  const kinds = new Set()
  /** @type {{ exportName: string, module: string, order: number }[]} */
  const registrars = []
  /** @type {string[]} */
  const points = []
  const pointDirs = opts.pointDirs ?? [
    join(openRoot, 'src/lib'),
    ...pluginDirs({ openRoot, assemblyRoot: null }),
  ]
  for (const dir of pointDirs) walk(dir, points, (name) => name.endsWith('.point.json'))
  for (const path of points) {
    const row = readJson(path)
    if (!row || typeof row.id !== 'string' || !row.id.trim()) {
      throw new Error(`${path} extension point has no id`)
    }
    for (const key of LIST_KEYS) {
      for (const item of takeList(row, key, row.id)) sets[key].add(item)
    }
    readers.push(...takeRuntimeFields(row, row.id, dirname(path), openRoot))
    recordSpaces(spaces, takeHostSpaces(row, row.id))
    for (const kind of takeHostPluginKinds(row, row.id)) kinds.add(kind)
    registrars.push(...takeRegistrars(row, row.id, dirname(path), openRoot))
  }
  /** @type {string[]} */
  const manifests = []
  for (const dir of pluginDirs({ openRoot, assemblyRoot })) walk(dir, manifests, (name) => name === 'plugin.json')
  for (const path of manifests) {
    const plugin = readJson(path)
    if (!plugin.contributes) continue
    if (typeof plugin.contributes !== 'object' || Array.isArray(plugin.contributes)) {
      throw new Error(`${plugin.id || path} contributes must be an object`)
    }
    for (const key of LIST_KEYS) {
      for (const item of takeList(plugin.contributes, key, plugin.id || path)) {
        sets[key].add(item)
      }
    }
    readers.push(
      ...takeRuntimeFields(plugin.contributes, plugin.id || path, dirname(path), openRoot),
    )
    recordSpaces(spaces, takeHostSpaces(plugin.contributes, plugin.id || path))
    for (const kind of takeHostPluginKinds(plugin.contributes, plugin.id || path)) kinds.add(kind)
    registrars.push(...takeRegistrars(plugin.contributes, plugin.id || path, dirname(path), openRoot))
  }
  const seen = new Set()
  for (const reader of readers) {
    if (seen.has(reader.name)) {
      throw new Error(`runtime field ${reader.name} is declared more than once`)
    }
    seen.add(reader.name)
  }
  readers.sort((a, b) => a.name.localeCompare(b.name))
  const seenRegistrar = new Set()
  const seenOrder = new Set()
  for (const registrar of registrars) {
    const key = `${registrar.module}#${registrar.exportName}`
    if (seenRegistrar.has(key)) {
      throw new Error(`registrar ${registrar.exportName} is declared more than once`)
    }
    if (seenOrder.has(registrar.order)) {
      throw new Error(`registrar order ${registrar.order} is declared more than once`)
    }
    seenRegistrar.add(key)
    seenOrder.add(registrar.order)
  }
  registrars.sort((a, b) => a.order - b.order)
  const sort = (values) => [...values].sort((a, b) => a.localeCompare(b))
  return {
    gatewayBlockedSpaces: sort(sets.gatewayBlockedSpaces),
    lightAppConnections: sort(sets.lightAppConnections),
    lightAppCapabilities: sort(sets.lightAppCapabilities),
    runtimeFields: readers.map((reader) => reader.name),
    runtimeFieldReaders: readers,
    hostSpaces: Object.fromEntries([...spaces.entries()].sort((a, b) => a[0].localeCompare(b[0]))),
    hostPluginKinds: [...kinds].sort((a, b) => a.localeCompare(b)),
    registrars,
  }
}

function recordSpaces(spaces, declared) {
  for (const space of declared) {
    const previous = spaces.get(space.key)
    if (previous != null && previous !== space.id) {
      throw new Error(`host space ${space.key} is declared with two ids`)
    }
    spaces.set(space.key, space.id)
  }
}

function importSpec(openRoot, moduleFile) {
  const from = dirname(join(openRoot, GENERATED_TS))
  let rel = relative(from, moduleFile)
  if (!rel.startsWith('.')) rel = `./${rel}`
  return rel.split('\\').join('/')
}

export function renderCentralRegistryTs(registry, openRoot = OPEN_ROOT) {
  const line = (name, values) =>
    `export const ${name} = [\n${values.map((id) => `  '${id}',`).join('\n')}\n] as const\n`
  const readers = registry.runtimeFieldReaders || []
  const imports = readers
    .map(
      (reader, index) =>
        `import { ${reader.exportName} as readRuntimeField${index} } from '${importSpec(openRoot, reader.module)}'`,
    )
    .join('\n')
  const entries = readers
    .map((reader, index) => `  ${reader.name}: readRuntimeField${index},`)
    .join('\n')
  const props = readers
    .map(
      (reader) =>
        `  ${reader.name}${reader.optional ? '?' : ''}: ReturnType<(typeof RUNTIME_FIELDS)['${reader.name}']>`,
    )
    .join('\n')
  const runtime = `export const RUNTIME_FIELDS = {\n${entries}\n} as const\n\nexport type HostRuntimeInput = {\n${props}\n}\n`
  const kinds = registry.hostPluginKinds || []
  const kindBlock = `${line('HOST_PLUGIN_KINDS', kinds)}\nexport type HostPluginKind = (typeof HOST_PLUGIN_KINDS)[number]\n`
  const lists = `${line('GATEWAY_BLOCKED_PROVIDE_SPACES', registry.gatewayBlockedSpaces)}\n${line(
    'LIGHT_APP_CONNECTION_IDS',
    registry.lightAppConnections,
  )}\n${line('LIGHT_APP_CAPABILITY_NAMES', registry.lightAppCapabilities)}`
  return `/* AUTO-GENERATED by packages/plugin-tools/central-registry.mjs — do not edit. */\n\nexport { HOST_SPACES } from './hostSpaces.generated.ts'\n\n${
    imports ? `${imports}\n\n` : ''
  }${lists}\n${kindBlock}\n${runtime}`
}

export function renderHostSpacesTs(registry) {
  const spaceEntries = Object.entries(registry.hostSpaces || {})
  return `/* AUTO-GENERATED by packages/plugin-tools/central-registry.mjs — do not edit. */\n\nexport const HOST_SPACES = {\n${spaceEntries
    .map(([key, id]) => `  ${key}: '${id}',`)
    .join('\n')}\n} as const\n`
}

export function renderHostRegistrarsTs(registry, openRoot = OPEN_ROOT) {
  const registrars = registry.registrars || []
  const imports = registrars
    .map(
      (registrar, index) =>
        `import { ${registrar.exportName} as runRegistrar${index} } from '${importSpec(openRoot, registrar.module)}'`,
    )
    .join('\n')
  const entries = registrars.map((_, index) => `  runRegistrar${index},`).join('\n')
  return `/* AUTO-GENERATED by packages/plugin-tools/central-registry.mjs — do not edit. */\n\n${
    imports ? `${imports}\n\n` : ''
  }export const HOST_CONTRIBUTION_REGISTRARS = [\n${entries}\n] as const\n`
}

export function renderCentralRegistryJson(registry) {
  return `${JSON.stringify(
    {
      gatewayBlockedSpaces: registry.gatewayBlockedSpaces,
      lightAppConnections: registry.lightAppConnections,
      lightAppCapabilities: registry.lightAppCapabilities,
      runtimeFields: registry.runtimeFields,
      hostSpaces: registry.hostSpaces,
      hostPluginKinds: registry.hostPluginKinds,
      registrars: (registry.registrars || []).map((registrar) => registrar.exportName),
    },
    null,
    2,
  )}\n`
}

export function centralRegistryErrors(openRoot = OPEN_ROOT, assemblyRoot = undefined) {
  /** @type {string[]} */
  const errors = []
  let registry
  try {
    registry = collectCentralRegistry({
      openRoot,
      ...(assemblyRoot === undefined ? {} : { assemblyRoot }),
    })
  } catch (err) {
    return [err instanceof Error ? err.message : String(err)]
  }
  const tsPath = join(openRoot, GENERATED_TS)
  const spacesPath = join(openRoot, GENERATED_SPACES)
  const registrarsPath = join(openRoot, GENERATED_REGISTRARS)
  const jsonPath = join(openRoot, GENERATED_JSON)
  const ts = renderCentralRegistryTs(registry, openRoot)
  const spaces = renderHostSpacesTs(registry)
  const registrars = renderHostRegistrarsTs(registry, openRoot)
  const json = renderCentralRegistryJson(registry)
  let tsDisk = ''
  let spacesDisk = ''
  let registrarsDisk = ''
  let jsonDisk = ''
  try {
    tsDisk = readFileSync(tsPath, 'utf8')
  } catch {
    errors.push(`missing ${GENERATED_TS}`)
  }
  try {
    spacesDisk = readFileSync(spacesPath, 'utf8')
  } catch {
    errors.push(`missing ${GENERATED_SPACES}`)
  }
  try {
    registrarsDisk = readFileSync(registrarsPath, 'utf8')
  } catch {
    errors.push(`missing ${GENERATED_REGISTRARS}`)
  }
  try {
    jsonDisk = readFileSync(jsonPath, 'utf8')
  } catch {
    errors.push(`missing ${GENERATED_JSON}`)
  }
  if (tsDisk && tsDisk !== ts) {
    errors.push(`${GENERATED_TS} drifted from extension-point declarations`)
  }
  if (spacesDisk && spacesDisk !== spaces) {
    errors.push(`${GENERATED_SPACES} drifted from extension-point declarations`)
  }
  if (registrarsDisk && registrarsDisk !== registrars) {
    errors.push(`${GENERATED_REGISTRARS} drifted from extension-point declarations`)
  }
  if (jsonDisk && jsonDisk !== json) {
    errors.push(`${GENERATED_JSON} drifted from extension-point declarations`)
  }
  return errors
}

export function writeCentralRegistry(openRoot = OPEN_ROOT) {
  const registry = collectCentralRegistry({ openRoot })
  const tsPath = join(openRoot, GENERATED_TS)
  const spacesPath = join(openRoot, GENERATED_SPACES)
  const registrarsPath = join(openRoot, GENERATED_REGISTRARS)
  const jsonPath = join(openRoot, GENERATED_JSON)
  mkdirSync(dirname(tsPath), { recursive: true })
  mkdirSync(dirname(jsonPath), { recursive: true })
  writeFileSync(spacesPath, renderHostSpacesTs(registry))
  writeFileSync(registrarsPath, renderHostRegistrarsTs(registry, openRoot))
  writeFileSync(tsPath, renderCentralRegistryTs(registry, openRoot))
  writeFileSync(jsonPath, renderCentralRegistryJson(registry))
  return registry
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const registry = writeCentralRegistry()
  console.log(
    `central registry: ${registry.gatewayBlockedSpaces.length} blocked spaces, ${registry.lightAppConnections.length} connections, ${registry.lightAppCapabilities.length} capability names, ${registry.runtimeFields.length} runtime fields, ${Object.keys(registry.hostSpaces).length} host spaces, ${registry.hostPluginKinds.length} host plugin kinds, ${registry.registrars.length} registrars`,
  )
}
