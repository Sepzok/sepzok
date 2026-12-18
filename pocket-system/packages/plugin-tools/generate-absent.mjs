/**
 * Absent envelopes live in each plugin's absent.json.
 * The kernel bridge registers them from the generated catalog and does not name plugin ids.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { resolveAssemblyRoot } from './assembly-root.mjs'

/** Open plugins only. Commercial ids are read from the assembly order file. */
export const ABSENT_PLUGIN_ORDER = [
  'alert-fullscreen',
  'composition-input',
  'step-counter',
  'pack-apk',
  'asset-library',
  'ondevice-engine-laya',
  'ondevice-engine-sherpa',
  'ondevice-engine-llamacpp',
  'ondevice-engine-sdcpp',
  'create-video',
  'ondevice-base',
  'ondevice-engine-ort',
  'host-permissions',
  'device-bridge',
  'motion-bridge',
  'speech-capture',
  'orientation-bridge',
  'capture-consent',
  'shell-version',
]

function commercialRoot(openRoot, assemblyRoot) {
  if (assemblyRoot !== undefined) return assemblyRoot
  return resolveAssemblyRoot(openRoot)
}

export function commercialAbsentOrder(openRoot, assemblyRoot) {
  const root = commercialRoot(openRoot, assemblyRoot)
  if (!root) throw new Error('commercial absent order is out of scope without an assembly root')
  const path = join(root, 'android/absent-order.json')
  if (!existsSync(path)) throw new Error(`missing ${path}`)
  const ids = JSON.parse(readFileSync(path, 'utf8'))
  if (!Array.isArray(ids) || ids.some((id) => typeof id !== 'string' || !id)) {
    throw new Error(`${path} must be a list of plugin ids`)
  }
  return ids
}

function absentFile(openRoot, id, assemblyRoot) {
  const openPath = join(openRoot, 'plugins', id, 'absent.json')
  if (existsSync(openPath)) return openPath
  const root = commercialRoot(openRoot, assemblyRoot)
  if (!root) throw new Error(`${id} is missing absent.json`)
  const assemblyPath = join(root, 'plugins', id, 'absent.json')
  if (existsSync(assemblyPath)) return assemblyPath
  throw new Error(`${id} is missing absent.json`)
}

const GENERATED =
  'apps/mobile-shell/android/plugin-api/src/main/kotlin/app/sepzok/plugin/AbsentCatalog.generated.kt'

function catalogFor(openRoot, ids, assemblyRoot) {
  const catalog = {}
  for (const id of ids) {
    catalog[id] = JSON.parse(readFileSync(absentFile(openRoot, id, assemblyRoot), 'utf8'))
  }
  return catalog
}

export function absentCatalog(openRoot) {
  return catalogFor(openRoot, ABSENT_PLUGIN_ORDER)
}

function renderCatalogObject(objectName, catalog, comment) {
  const json = JSON.stringify(catalog, null, 2)
  return `package app.sepzok.plugin

/** ${comment} */
object ${objectName} {
    const val JSON = """
${json}
"""
}
`
}

export function renderAbsentCatalog(openRoot) {
  return renderCatalogObject(
    'AbsentCatalog',
    absentCatalog(openRoot),
    'Generated from each plugin absent.json. Do not edit.',
  )
}

export function renderCommercialAbsent(openRoot, assemblyRoot) {
  const root = commercialRoot(openRoot, assemblyRoot)
  return renderCatalogObject(
    'CommercialAbsent',
    catalogFor(openRoot, commercialAbsentOrder(openRoot, root), root),
    'Generated from commercial plugin absent.json. Do not edit.',
  )
}

const COMMERCIAL_GENERATED = 'android/generated/kotlin/CommercialAbsent.kt'

export function absentCatalogErrors(openRoot, assemblyRoot) {
  const errors = []
  let rendered = ''
  try {
    rendered = renderAbsentCatalog(openRoot)
  } catch (err) {
    return [err instanceof Error ? err.message : String(err)]
  }
  const path = join(openRoot, GENERATED)
  const now = existsSync(path) ? readFileSync(path, 'utf8') : ''
  if (now !== rendered) errors.push(`${GENERATED} drifted from plugin absent.json files`)
  const commercial = commercialRoot(openRoot, assemblyRoot)
  if (commercial) {
    const commercialPath = join(commercial, COMMERCIAL_GENERATED)
    const commercialNow = existsSync(commercialPath) ? readFileSync(commercialPath, 'utf8') : ''
    const commercialNext = renderCommercialAbsent(openRoot, commercial)
    if (commercialNow !== commercialNext) {
      errors.push(`${COMMERCIAL_GENERATED} drifted from commercial plugin absent.json files`)
    }
  }
  const parent = readFileSync(
    join(openRoot, 'apps/mobile-shell/android/plugin-api/src/main/kotlin/app/sepzok/plugin/PluginRegistry.kt'),
    'utf8',
  ).match(/const val INSTALL_PARENT = "([^"]+)"/)?.[1]
  const asset = JSON.parse(readFileSync(join(openRoot, 'plugins/asset-library/absent.json'), 'utf8'))
  const removePath = asset.methods?.remove?.['@path']
  if (!parent || removePath !== parent) {
    errors.push('asset-library absent remove path must match AssetKitBridge.INSTALL_PARENT')
  }
  const bridge = readFileSync(
    join(openRoot, 'apps/mobile-shell/android/app/src/main/java/app/sepzok/runtime/bridge/PocketBridge.kt'),
    'utf8',
  )
  const ids = commercial
    ? [...ABSENT_PLUGIN_ORDER, ...commercialAbsentOrder(openRoot, commercial)]
    : ABSENT_PLUGIN_ORDER
  for (const id of ids) {
    if (bridge.includes(`"${id}"`)) errors.push(`PocketBridge.kt still names plugin ${id}`)
  }
  return errors
}

export function writeAbsentCatalogs(openRoot) {
  writeFileSync(join(openRoot, GENERATED), renderAbsentCatalog(openRoot))
  const commercial = resolveAssemblyRoot(openRoot)
  if (!commercial) {
    console.log('absent catalogs: no assembly root; commercial absent catalog is out of scope')
    return
  }
  const commercialPath = join(commercial, COMMERCIAL_GENERATED)
  mkdirSync(dirname(commercialPath), { recursive: true })
  writeFileSync(commercialPath, renderCommercialAbsent(openRoot, commercial))
  console.log('absent catalogs: wrote the commercial catalog in the assembly root')
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1] && process.argv.includes('--write')) {
  const openRoot = join(dirname(fileURLToPath(import.meta.url)), '../..')
  writeAbsentCatalogs(openRoot)
  console.log(`wrote ${GENERATED}`)
  console.log(`wrote ${COMMERCIAL_GENERATED}`)
}
