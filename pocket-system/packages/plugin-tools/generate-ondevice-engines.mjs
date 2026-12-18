/**
 * Build the on-device engine table from plugins/ondevice-engine-* /plugin.json.
 * The plugin JSON is the only handwritten engine id list.
 */
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const openRoot = join(here, '../..')
export const ONDEVICE_ENGINES_TS = 'src/lib/capability/ondeviceEngines.generated.ts'
export const SPEECH_ENGINE_MANIFEST_TS =
  'plugins/ondevice-engine-sherpa/web/engineManifest.generated.ts'
export const SPEECH_KERNEL_ENGINE_MANIFEST_TS = 'src/lib/speech/engineManifest.generated.ts'
export const SPEECH_KERNEL_ENGINE_MANIFEST_ABSENT_TS =
  'src/lib/speech/engineManifest.generated.absent.ts'
const SPEECH_ENGINE_MANIFEST_ABSENT_TS =
  'plugins/ondevice-engine-sherpa/web/engineManifest.generated.absent.ts'
export const SPEECH_ENGINE_MANIFEST_KT =
  'plugins/ondevice-engine-sherpa/android/src/main/kotlin/app/sepzok/runtime/speech/SpeechEngineManifestGenerated.kt'
const SPEECH_ENGINE_PLUGIN = 'ondevice-engine-sherpa'
const SHA256_HEX = /^[0-9a-f]{64}$/

const REQUIRED = ['slotBackendId', 'backendId', 'modality', 'format']

function asString(value) {
  return typeof value === 'string' ? value : ''
}

function asStringList(value) {
  if (!Array.isArray(value)) return []
  return value.filter((item) => typeof item === 'string')
}

const CATALOG_MODES = new Set(['core', 'conditional', 'toggle', 'selection'])

/** Catalog placement lives on the engine row. The kernel does not special-case a modality. */
export function readEngineCatalog(raw, pluginId) {
  if (raw == null) return null
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error(`${pluginId} catalog must be an object`)
  }
  const groupId = asString(raw.groupId)
  const settingsPage = asString(raw.settingsPage)
  const manageMode = asString(raw.manageMode)
  const parentId = asString(raw.parentId)
  if (!groupId || !settingsPage || !manageMode) {
    throw new Error(`${pluginId} catalog needs groupId, settingsPage, manageMode`)
  }
  if (!CATALOG_MODES.has(manageMode)) {
    throw new Error(`${pluginId} catalog manageMode is invalid`)
  }
  if (!Number.isInteger(raw.groupOrder) || !Number.isInteger(raw.order)) {
    throw new Error(`${pluginId} catalog order must be an integer`)
  }
  const facadeOrder = raw.facadeOrder == null ? 0 : raw.facadeOrder
  if (!Number.isInteger(facadeOrder)) {
    throw new Error(`${pluginId} catalog facadeOrder must be an integer`)
  }
  return {
    groupId,
    groupOrder: raw.groupOrder,
    order: raw.order,
    facadeOrder,
    settingsPage,
    manageMode,
    parentId,
  }
}

/** Normalize plugin documents into engine rows. Duplicate modality or channel throws. */
export function engineRecordsFromPlugins(plugins) {
  /** @type {any[]} */
  const rows = []
  for (const plugin of plugins) {
    if (!plugin?.id?.startsWith('ondevice-engine-')) continue
    if (!Array.isArray(plugin.ondeviceEngines) || plugin.ondeviceEngines.length === 0) {
      throw new Error(`${plugin.id} does not declare an on-device engine`)
    }
    for (const raw of plugin.ondeviceEngines) {
      for (const key of REQUIRED) {
        if (typeof raw?.[key] !== 'string' || raw[key].length === 0) {
          throw new Error(`${plugin.id} engine needs ${key}`)
        }
      }
      if (raw.requiresKernelFacade != null && raw.requiresKernelFacade !== true) {
        throw new Error(`${plugin.id} requiresKernelFacade must be true when set`)
      }
      const requiresKernelFacade = raw.requiresKernelFacade === true
      if (requiresKernelFacade && asString(raw.kernelFacadeId).length === 0) {
        throw new Error(`${plugin.id} needs kernelFacadeId`)
      }
      const catalog = readEngineCatalog(raw.catalog, plugin.id)
      if (requiresKernelFacade && (catalog == null || raw.catalog?.facadeOrder == null)) {
        throw new Error(`${plugin.id} needs facadeOrder`)
      }
      const slotId = asString(raw.slotId)
      const manifest = plugin.speechManifest
      if (raw.modality === 'speech' && !manifest) {
        throw new Error(`${plugin.id} speech engine needs engine.json`)
      }
      if (manifest) {
        for (const key of ['archive', 'wasmFile', 'wasmRoot', 'wasmGlue']) {
          const value = raw[key]
          const present = Array.isArray(value) ? value.length > 0 : typeof value === 'string' && value.length > 0
          if (present) {
            throw new Error(`${plugin.id} lists ${key} in plugin.json; engine.json is the source`)
          }
        }
      }
      const wasmGlue = manifest ? manifest.wasm.glue : asStringList(raw.wasmGlue)
      const wasmRoot = manifest ? manifest.wasm.root : asString(raw.wasmRoot)
      if (wasmGlue.length > 0 && wasmRoot.length === 0) {
        throw new Error(`${plugin.id} wasm glue needs wasmRoot`)
      }
      rows.push({
        pluginId: plugin.id,
        slotBackendId: raw.slotBackendId,
        backendId: raw.backendId,
        modality: raw.modality,
        format: raw.format,
        nativeChannel: asString(raw.nativeChannel),
        nativeMethodPrefix: asString(raw.nativeMethodPrefix),
        kernelFacadeId: asString(raw.kernelFacadeId),
        slotId,
        catalog,
        archive: manifest ? manifest.archive : asString(raw.archive),
        wasmFile: manifest ? manifest.wasm.file : asString(raw.wasmFile),
        wasmRoot,
        wasmGlue,
      })
    }
  }
  const modalities = new Set()
  const channels = new Set()
  const slots = new Set()
  const slotIds = new Set()
  for (const row of rows) {
    if (modalities.has(row.modality)) throw new Error(`duplicate on-device modality ${row.modality}`)
    modalities.add(row.modality)
    if (slots.has(row.slotBackendId)) throw new Error(`duplicate on-device slot ${row.slotBackendId}`)
    slots.add(row.slotBackendId)
    if (row.slotId) {
      if (slotIds.has(row.slotId)) throw new Error(`duplicate on-device slot id ${row.slotId}`)
      slotIds.add(row.slotId)
    }
    if (row.nativeChannel) {
      if (channels.has(row.nativeChannel)) {
        throw new Error(`duplicate on-device channel ${row.nativeChannel}`)
      }
      channels.add(row.nativeChannel)
    }
  }
  rows.sort((a, b) => a.modality.localeCompare(b.modality) || a.slotBackendId.localeCompare(b.slotBackendId))
  return rows
}

export function loadOnDeviceEnginePlugins(root = openRoot) {
  const pluginsDir = join(root, 'plugins')
  let names = []
  try {
    names = readdirSync(pluginsDir)
  } catch {
    return []
  }
  const plugins = []
  for (const name of names) {
    if (!name.startsWith('ondevice-engine-')) continue
    const path = join(pluginsDir, name, 'plugin.json')
    if (!existsSync(path)) continue
    const doc = JSON.parse(readFileSync(path, 'utf8'))
    const id = typeof doc.id === 'string' ? doc.id : name
    const plugin = { id, ondeviceEngines: doc.ondeviceEngines }
    if (id === SPEECH_ENGINE_PLUGIN) {
      plugin.speechManifest = loadSpeechEngineManifest(root, id)
    }
    plugins.push(plugin)
  }
  return plugins
}

function needString(doc, key, pluginId) {
  const value = doc?.[key]
  if (typeof value !== 'string' || value.length === 0) {
    throw new Error(`${pluginId} engine.json needs ${key}`)
  }
  return value
}

function needSha(doc, key, pluginId) {
  const value = needString(doc, key, pluginId)
  if (!SHA256_HEX.test(value)) {
    throw new Error(`${pluginId} engine.json ${key} is not 64 hex chars`)
  }
  return value
}

function needBytes(doc, key, pluginId) {
  const value = doc?.[key]
  if (!Number.isInteger(value) || value <= 0) {
    throw new Error(`${pluginId} engine.json ${key} must be a positive integer`)
  }
  return value
}

/** Speech engine file identity. engine.json is the only handwritten copy. */
export function parseSpeechEngineManifest(doc, pluginId = SPEECH_ENGINE_PLUGIN) {
  if (!doc || typeof doc !== 'object') throw new Error(`${pluginId} engine.json is missing`)
  const packId = needString(doc, 'packId', pluginId)
  const version = needString(doc, 'version', pluginId)
  const archive = needString(doc, 'archive', pluginId)
  const bytes = needBytes(doc, 'bytes', pluginId)
  const sha256 = needSha(doc, 'sha256', pluginId)
  const minAvailMb = needBytes(doc, 'minAvailMb', pluginId)
  const nativeErrorMark = needString(doc, 'nativeErrorMark', pluginId)
  const libs = asStringList(doc.libs)
  if (libs.length === 0) throw new Error(`${pluginId} engine.json needs libs`)
  const wasm = doc.wasm
  if (!wasm || typeof wasm !== 'object') throw new Error(`${pluginId} engine.json needs wasm`)
  const glue = asStringList(wasm.glue)
  const root = needString(wasm, 'root', pluginId)
  if (glue.length > 0 && root.length === 0) {
    throw new Error(`${pluginId} wasm glue needs wasmRoot`)
  }
  const credit = doc.credit
  if (!credit || typeof credit !== 'object') throw new Error(`${pluginId} engine.json needs credit`)
  for (const key of ['id', 'name', 'license', 'licenseUrl', 'homepage', 'group']) {
    if (typeof credit[key] !== 'string' || credit[key].length === 0) {
      throw new Error(`${pluginId} engine.json credit needs ${key}`)
    }
  }
  const usedIn = credit.usedIn
  if (typeof usedIn?.zh !== 'string' || typeof usedIn?.en !== 'string' || !usedIn.zh || !usedIn.en) {
    throw new Error(`${pluginId} engine.json credit needs usedIn`)
  }
  return {
    packId,
    version,
    archive,
    bytes,
    sha256,
    minAvailMb,
    libs,
    nativeErrorMark,
    wasm: {
      packId: needString(wasm, 'packId', pluginId),
      version: needString(wasm, 'version', pluginId),
      file: needString(wasm, 'file', pluginId),
      root,
      bytes: needBytes(wasm, 'bytes', pluginId),
      sha256: needSha(wasm, 'sha256', pluginId),
      glue,
    },
    credit: {
      id: credit.id,
      name: credit.name,
      license: credit.license,
      licenseUrl: credit.licenseUrl,
      homepage: credit.homepage,
      group: credit.group,
      usedIn: { zh: usedIn.zh, en: usedIn.en },
    },
  }
}

export function loadSpeechEngineManifest(root = openRoot, pluginId = SPEECH_ENGINE_PLUGIN) {
  const path = join(root, 'plugins', pluginId, 'engine.json')
  if (!existsSync(path)) throw new Error(`${pluginId} engine.json is missing`)
  return parseSpeechEngineManifest(JSON.parse(readFileSync(path, 'utf8')), pluginId)
}

function tsString(value) {
  return JSON.stringify(value)
}

function renderCatalog(catalog) {
  if (!catalog) return 'null'
  return `{
      groupId: ${tsString(catalog.groupId)},
      groupOrder: ${catalog.groupOrder},
      order: ${catalog.order},
      facadeOrder: ${catalog.facadeOrder},
      settingsPage: ${tsString(catalog.settingsPage)},
      manageMode: ${tsString(catalog.manageMode)},
      parentId: ${tsString(catalog.parentId)},
    }`
}

export function renderOnDeviceEngines(rows) {
  const body = rows
    .map(
      (row) => `  {
    pluginId: ${tsString(row.pluginId)},
    slotBackendId: ${tsString(row.slotBackendId)},
    backendId: ${tsString(row.backendId)},
    modality: ${tsString(row.modality)},
    format: ${tsString(row.format)},
    nativeChannel: ${tsString(row.nativeChannel)},
    nativeMethodPrefix: ${tsString(row.nativeMethodPrefix)},
    kernelFacadeId: ${tsString(row.kernelFacadeId)},
    slotId: ${tsString(row.slotId)},
    catalog: ${renderCatalog(row.catalog)},
    archive: ${tsString(row.archive)},
    wasmFile: ${tsString(row.wasmFile)},
    wasmRoot: ${tsString(row.wasmRoot)},
    wasmGlue: ${JSON.stringify(row.wasmGlue)},
  }`,
    )
    .join(',\n')
  return `/** Generated from on-device engine plugins. Do not edit. */
export type OnDeviceEngineCatalog = {
  groupId: string
  groupOrder: number
  order: number
  facadeOrder: number
  settingsPage: string
  manageMode: string
  parentId: string
}

export type OnDeviceEngineDecl = {
  pluginId: string
  slotBackendId: string
  backendId: string
  modality: string
  format: string
  nativeChannel: string
  nativeMethodPrefix: string
  kernelFacadeId: string
  slotId: string
  catalog: OnDeviceEngineCatalog | null
  archive: string
  wasmFile: string
  wasmRoot: string
  wasmGlue: readonly string[]
}

export const ONDEVICE_ENGINES: readonly OnDeviceEngineDecl[] = [
${body},
]

export function ondeviceEngineByModality(modality: string): OnDeviceEngineDecl {
  const matches = ONDEVICE_ENGINES.filter((row) => row.modality === modality)
  const match = matches[0]
  if (matches.length !== 1 || !match) {
    throw new Error(\`on-device engine modality \${modality} is not declared once\`)
  }
  return match
}

export function ondeviceEngineByChannel(channel: string): OnDeviceEngineDecl | undefined {
  if (!channel) return undefined
  return ONDEVICE_ENGINES.find((row) => row.nativeChannel === channel)
}

export function ondeviceEngineBySlot(slotId: string): OnDeviceEngineDecl | undefined {
  if (!slotId) return undefined
  return ONDEVICE_ENGINES.find((row) => row.slotId === slotId)
}

export function ondeviceSlotBackendId(modality: string): string {
  return ondeviceEngineByModality(modality).slotBackendId
}

export function ondeviceSlotBackendIdForSlot(slotId: string): string {
  const match = ondeviceEngineBySlot(slotId)
  if (!match) throw new Error(\`on-device engine slot \${slotId} is not declared\`)
  return match.slotBackendId
}

export function ondeviceKernelFacadeId(slotId: string): string {
  const id = ondeviceEngineBySlot(slotId)?.kernelFacadeId
  if (!id) throw new Error(\`on-device engine slot \${slotId} has no facade\`)
  return id
}
`
}

function kotlinLong(value) {
  const digits = String(value)
  const parts = []
  for (let i = digits.length; i > 0; i -= 3) parts.unshift(digits.slice(Math.max(0, i - 3), i))
  return `${parts.join('_')}L`
}

export function renderSpeechEngineManifestTs(manifest) {
  const credit = {
    id: manifest.credit.id,
    name: manifest.credit.name,
    license: manifest.credit.license,
    licenseUrl: manifest.credit.licenseUrl,
    homepage: manifest.credit.homepage,
    group: manifest.credit.group,
    usedIn: manifest.credit.usedIn,
  }
  return `/** Generated from plugins/ondevice-engine-sherpa/engine.json. Do not edit. */
export const SPEECH_ENGINE_PACK_ID = ${tsString(manifest.packId)}
export const SPEECH_ENGINE_VERSION = ${tsString(manifest.version)}
export const SPEECH_ENGINE_ARCHIVE = ${tsString(manifest.archive)}
export const SPEECH_ENGINE_BYTES = ${manifest.bytes}
export const SPEECH_ENGINE_SHA256 = ${tsString(manifest.sha256)}
export const SPEECH_ENGINE_MIN_AVAIL_MB = ${manifest.minAvailMb}
export const SPEECH_ENGINE_LIBS = ${JSON.stringify(manifest.libs)} as const
export const SPEECH_ENGINE_NATIVE_ERROR_MARK = ${tsString(manifest.nativeErrorMark)}

export const SPEECH_ENGINE_WASM_PACK_ID = ${tsString(manifest.wasm.packId)}
export const SPEECH_ENGINE_WASM_VERSION = ${tsString(manifest.wasm.version)}
export const SPEECH_ENGINE_WASM_FILE = ${tsString(manifest.wasm.file)}
export const SPEECH_ENGINE_WASM_ROOT = ${tsString(manifest.wasm.root)}
export const SPEECH_ENGINE_WASM_BYTES = ${manifest.wasm.bytes}
export const SPEECH_ENGINE_WASM_SHA256 = ${tsString(manifest.wasm.sha256)}

export const SPEECH_ENGINE_LICENSE = ${JSON.stringify(credit, null, 2)} as const
`
}

export function renderSpeechEngineManifestKt(manifest) {
  const libs = manifest.libs.map((name) => `            ${JSON.stringify(name)}`).join(',\n')
  return `package app.sepzok.runtime.speech

/** Generated from plugins/ondevice-engine-sherpa/engine.json. Do not edit. */
internal object SpeechEngineManifestGenerated {
    const val VERSION = ${JSON.stringify(manifest.version)}
    const val ARCHIVE_NAME = ${JSON.stringify(manifest.archive)}
    const val PACK_ID = ${JSON.stringify(manifest.packId)}
    const val BYTES = ${kotlinLong(manifest.bytes)}
    const val SHA256 = ${JSON.stringify(manifest.sha256)}
    const val MIN_AVAIL_MB = ${kotlinLong(manifest.minAvailMb)}
    val LIB_NAMES: List<String> =
        listOf(
${libs},
        )
    const val WASM_PACK_ID = ${JSON.stringify(manifest.wasm.packId)}
    const val WASM_VERSION = ${JSON.stringify(manifest.wasm.version)}
    const val WASM_FILE = ${JSON.stringify(manifest.wasm.file)}
    const val WASM_BYTES = ${kotlinLong(manifest.wasm.bytes)}
    const val WASM_SHA256 = ${JSON.stringify(manifest.wasm.sha256)}
}
`
}

function speechManifestOutputs(root) {
  const manifest = loadSpeechEngineManifest(root)
  return {
    ts: renderSpeechEngineManifestTs(manifest),
    kt: renderSpeechEngineManifestKt(manifest),
  }
}

export function ondeviceEngineDeclarationErrors(root = openRoot) {
  /** @type {string[]} */
  const errors = []
  let rows
  try {
    rows = engineRecordsFromPlugins(loadOnDeviceEnginePlugins(root))
  } catch (err) {
    return [err instanceof Error ? err.message : String(err)]
  }
  if (rows.length === 0) errors.push('on-device engine plugins declare no engines')
  const next = renderOnDeviceEngines(rows)
  const path = join(root, ONDEVICE_ENGINES_TS)
  const now = existsSync(path) ? readFileSync(path, 'utf8') : ''
  if (now !== next) errors.push(`${ONDEVICE_ENGINES_TS} drifted from engine plugins`)
  let speech
  try {
    speech = speechManifestOutputs(root)
  } catch (err) {
    errors.push(err instanceof Error ? err.message : String(err))
    return errors
  }
  const tsPath = join(root, SPEECH_ENGINE_MANIFEST_TS)
  const kernelTsPath = join(root, SPEECH_KERNEL_ENGINE_MANIFEST_TS)
  const kernelAbsentPath = join(root, SPEECH_KERNEL_ENGINE_MANIFEST_ABSENT_TS)
  const pluginAbsentPath = join(root, SPEECH_ENGINE_MANIFEST_ABSENT_TS)
  const ktPath = join(root, SPEECH_ENGINE_MANIFEST_KT)
  const tsNow = existsSync(tsPath) ? readFileSync(tsPath, 'utf8') : ''
  const kernelTsNow = existsSync(kernelTsPath) ? readFileSync(kernelTsPath, 'utf8') : ''
  const ktNow = existsSync(ktPath) ? readFileSync(ktPath, 'utf8') : ''
  if (tsNow !== speech.ts) errors.push(`${SPEECH_ENGINE_MANIFEST_TS} drifted from engine.json`)
  if (kernelTsNow !== speech.ts) errors.push(`${SPEECH_KERNEL_ENGINE_MANIFEST_TS} drifted from engine.json`)
  if (ktNow !== speech.kt) errors.push(`${SPEECH_ENGINE_MANIFEST_KT} drifted from engine.json`)
  if (existsSync(pluginAbsentPath) && existsSync(kernelAbsentPath)) {
    const pluginAbsent = readFileSync(pluginAbsentPath, 'utf8')
    const kernelAbsent = readFileSync(kernelAbsentPath, 'utf8')
    if (kernelAbsent !== pluginAbsent) {
      errors.push(`${SPEECH_KERNEL_ENGINE_MANIFEST_ABSENT_TS} drifted from ${SPEECH_ENGINE_MANIFEST_ABSENT_TS}`)
    }
  }
  return errors
}

export function mirrorSpeechEngineManifestAbsent(root = openRoot) {
  writeFileSync(
    join(root, SPEECH_KERNEL_ENGINE_MANIFEST_ABSENT_TS),
    readFileSync(join(root, SPEECH_ENGINE_MANIFEST_ABSENT_TS), 'utf8'),
  )
}

export function writeOnDeviceEngines(root = openRoot) {
  const plugins = loadOnDeviceEnginePlugins(root)
  const rows = engineRecordsFromPlugins(plugins)
  writeFileSync(join(root, ONDEVICE_ENGINES_TS), renderOnDeviceEngines(rows))
  const speech = speechManifestOutputs(root)
  writeFileSync(join(root, SPEECH_ENGINE_MANIFEST_TS), speech.ts)
  writeFileSync(join(root, SPEECH_KERNEL_ENGINE_MANIFEST_TS), speech.ts)
  writeFileSync(join(root, SPEECH_ENGINE_MANIFEST_KT), speech.kt)
  mirrorSpeechEngineManifestAbsent(root)
  return rows.length
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]
if (isMain) {
  const count = writeOnDeviceEngines(openRoot)
  console.log(`ondevice engines: ${count}`)
}
