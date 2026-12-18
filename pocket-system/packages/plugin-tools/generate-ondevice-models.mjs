/**
 * Build the SPA and Android on-device model catalogs from family plugin data.
 * The plugin JSON is the only handwritten list.
 */
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { ondeviceEngineDeclarationErrors, writeOnDeviceEngines } from './generate-ondevice-engines.mjs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { loadCommercialCatalog, resolveAssemblyRoot } from './assembly-root.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const openRoot = join(here, '../..')
export const ONDEVICE_CATALOG_TS = 'src/lib/llm/ondevice/catalog.generated.ts'
export const ONDEVICE_CATALOG_KT =
  'plugins/ondevice-engine-llamacpp/android/src/main/kotlin/app/sepzok/runtime/llm/LlmModelManifestGenerated.kt'
export const ONDEVICE_ID_TS = 'src/lib/llm/ondeviceModelIds.generated.ts'

export function defaultAssemblyRoot() {
  const root = resolveAssemblyRoot()
  if (!root) throw new Error('SEPZOK_ASSEMBLY_ROOT is required to read hosted model ids')
  return root
}

/** Model ids the official cloud plugin hosts. Model manifests do not carry this list. */
export function loadOfficialHostedModelIds(assemblyRoot = defaultAssemblyRoot()) {
  const commercial = loadCommercialCatalog(assemblyRoot)
  const rel = commercial?.hostedModels
  if (!rel) throw new Error('assembly catalog is missing hostedModels')
  const path = join(assemblyRoot, rel)
  if (!existsSync(path)) throw new Error(`missing official hosted model list ${path}`)
  const doc = JSON.parse(readFileSync(path, 'utf8'))
  if (!Array.isArray(doc.modelIds) || doc.modelIds.some((id) => typeof id !== 'string' || !id)) {
    throw new Error('official hosted model list needs modelIds')
  }
  return doc.modelIds
}

export function applyOfficialHost(rows, hostedIds) {
  const hosted = new Set(hostedIds)
  for (const id of hosted) {
    if (!rows.some((row) => row.id === id)) throw new Error(`official host lists unknown model ${id}`)
  }
  return rows.map((row) => ({ ...row, skipPocketHost: !hosted.has(row.id) }))
}

const KINDS = new Set(['vision', 'text', 'tool'])
const FAMILY_ID = /^[a-z][a-z0-9]*(-[a-z0-9]+)*$/
const MODEL_ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

export function modelIdConstName(id) {
  return `ONDEVICE_MODEL_${id.toUpperCase().replace(/-/g, '_')}_ID`
}

/**
 * An id that is one word plus trailing digits publishes a constant whose name
 * glues that word between underscores, so a word-boundary scan does not see it.
 * The id stays in ONDEVICE_MODEL_IDS and is not given its own constant.
 */
export function publishesModelIdConst(id) {
  return !/^[a-z]+\d+$/.test(id)
}

/** Family rows come only from plugin models.json. Duplicate or incomplete docs throw. */
export function familyRecordsFromDocs(docs) {
  const families = []
  const seen = new Set()
  for (const doc of docs) {
    const familyId = doc?.familyId
    if (!FAMILY_ID.test(familyId ?? '')) {
      throw new Error(`familyId ${familyId} is not a model family id`)
    }
    if (seen.has(familyId)) throw new Error(`duplicate model family ${familyId}`)
    seen.add(familyId)
    if (typeof doc.titleKey !== 'string' || doc.titleKey.length === 0) {
      throw new Error(`${familyId} needs titleKey`)
    }
    if (typeof doc.hintKey !== 'string' || doc.hintKey.length === 0) {
      throw new Error(`${familyId} needs hintKey`)
    }
    if (!Number.isInteger(doc.order)) throw new Error(`${familyId} order must be an integer`)
    families.push({
      id: familyId,
      titleKey: doc.titleKey,
      hintKey: doc.hintKey,
      order: doc.order,
    })
  }
  families.sort((a, b) => a.order - b.order || a.id.localeCompare(b.id))
  return families
}

/** Storage keys a family still migrates. The kernel reads the generated list. */
export function catalogMigrationKeysFromDocs(docs) {
  const keys = []
  const seen = new Set()
  for (const doc of docs) {
    if (doc?.catalogMigrationKey == null) continue
    const key = doc.catalogMigrationKey
    if (typeof key !== 'string' || key.length === 0) {
      throw new Error(`${doc.familyId} catalogMigrationKey must be a string`)
    }
    if (seen.has(key)) throw new Error(`duplicate catalog migration key ${key}`)
    seen.add(key)
    keys.push(key)
  }
  return keys
}

/** A model plugin whose required engine directory is missing fails the catalog check. */
export function missingEngineRequirements(plugins) {
  const ids = new Set(plugins.map((plugin) => plugin.id))
  /** @type {string[]} */
  const errors = []
  for (const plugin of plugins) {
    if (!plugin.id.startsWith('ondevice-model-')) continue
    const requires = Array.isArray(plugin.requires) ? plugin.requires : []
    for (const req of requires) {
      if (typeof req !== 'string' || !req.startsWith('ondevice-engine-')) continue
      if (!ids.has(req)) errors.push(`${plugin.id} requires missing engine ${req}`)
    }
  }
  return errors
}

function kotlinLong(value) {
  const digits = String(value)
  const parts = []
  for (let i = digits.length; i > 0; i -= 3) {
    parts.unshift(digits.slice(Math.max(0, i - 3), i))
  }
  return `${parts.join('_')}L`
}

function ktString(value) {
  return `"${String(value).replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`
}

export function loadOnDeviceModelCatalog(root = openRoot, assemblyRoot = defaultAssemblyRoot()) {
  const plugins = join(root, 'plugins')
  /** @type {any[]} */
  const rows = []
  /** @type {any[]} */
  const docs = []
  /** @type {string[]} */
  const reservedIds = []
  let names = []
  try {
    names = readdirSync(plugins)
  } catch {
    return { rows, families: [], reservedIds, catalogMigrationKeys: [] }
  }
  for (const name of names) {
    if (!name.startsWith('ondevice-model-')) continue
    const path = join(plugins, name, 'models.json')
    if (!existsSync(path)) continue
    const doc = JSON.parse(readFileSync(path, 'utf8'))
    docs.push(doc)
    const reserved = Array.isArray(doc.reserved) ? doc.reserved : []
    if (!Array.isArray(doc.variants)) {
      throw new Error(`${name} models.json needs variants`)
    }
    if (doc.variants.length === 0 && reserved.length === 0) {
      throw new Error(`${name} models.json needs at least one variant`)
    }
    for (const item of reserved) {
      if (!MODEL_ID.test(item?.id ?? '')) {
        throw new Error(`${name} reserved id ${item?.id} is invalid`)
      }
      reservedIds.push(item.id)
    }
    for (const variant of doc.variants) {
      if (Object.prototype.hasOwnProperty.call(variant, 'skipPocketHost')) {
        throw new Error(`${name} models.json lists an official host flag on ${variant.id}`)
      }
      rows.push({ pluginId: name, familyId: doc.familyId, ...variant })
    }
  }
  rows.sort((a, b) => a.catalogOrder - b.catalogOrder)
  const ids = new Set()
  const orders = new Set()
  for (const row of rows) {
    if (ids.has(row.id)) throw new Error(`duplicate on-device model ${row.id}`)
    ids.add(row.id)
    if (orders.has(row.catalogOrder)) {
      throw new Error(`duplicate catalogOrder ${row.catalogOrder}`)
    }
    orders.add(row.catalogOrder)
    if (!KINDS.has(row.kind)) throw new Error(`${row.id} kind ${row.kind} is invalid`)
    if (!Array.isArray(row.files) || row.files.length === 0) {
      throw new Error(`${row.id} needs files`)
    }
    const llm = row.files.filter((file) => file.role === 'llm')
    if (llm.length !== 1) throw new Error(`${row.id} needs one llm file`)
    if (row.kind === 'vision' && !row.files.some((file) => file.role === 'mmproj')) {
      throw new Error(`${row.id} vision pack needs mmproj`)
    }
    if (row.kind === 'vision' && row.skipCnMirror) {
      throw new Error(`${row.id} vision pack cannot skip the public mirror`)
    }
    for (const file of row.files) {
      if (!/^[0-9a-f]{64}$/.test(file.sha256)) {
        throw new Error(`${row.id} ${file.path} sha256 is not 64 hex chars`)
      }
      if (!Number.isInteger(file.sizeBytes) || file.sizeBytes <= 0) {
        throw new Error(`${row.id} ${file.path} sizeBytes must be a positive integer`)
      }
    }
    if (!Number.isInteger(row.kvPerTokenKb) || row.kvPerTokenKb <= 0) {
      throw new Error(`${row.id} kvPerTokenKb must be a positive integer`)
    }
    if (row.shortContext) {
      if (row.replyDefault != null || row.replyCap != null) {
        throw new Error(`${row.id} short context takes its reply length from the context window`)
      }
    } else if (
      !Number.isInteger(row.replyDefault) ||
      !Number.isInteger(row.replyCap) ||
      row.replyDefault < 8 ||
      row.replyCap < row.replyDefault
    ) {
      throw new Error(`${row.id} replyDefault and replyCap must be integers, with the cap at least the default`)
    }
    if (!Array.isArray(row.context) || row.context.length === 0) {
      throw new Error(`${row.id} needs context steps`)
    }
    const last = row.context[row.context.length - 1]
    if (last.minTotalRamMb != null || last.maxTotalRamMb != null) {
      throw new Error(`${row.id} context needs a final step with no memory bounds`)
    }
    for (const step of row.context) {
      if (!Number.isInteger(step.nCtx) || step.nCtx <= 0) {
        throw new Error(`${row.id} context nCtx must be a positive integer`)
      }
    }
  }
  const taken = new Set(rows.map((row) => row.id))
  for (const id of reservedIds) {
    if (taken.has(id)) throw new Error(`duplicate on-device model ${id}`)
    taken.add(id)
  }
  const hostedRows = applyOfficialHost(rows, loadOfficialHostedModelIds(assemblyRoot))
  return {
    rows: hostedRows,
    families: familyRecordsFromDocs(docs),
    reservedIds,
    catalogMigrationKeys: catalogMigrationKeysFromDocs(docs),
  }
}

export function loadOnDeviceModelRows(root = openRoot, assemblyRoot = defaultAssemblyRoot()) {
  return loadOnDeviceModelCatalog(root, assemblyRoot).rows
}

function tsRow(row) {
  const fileLines = row.files.map(
    (file) =>
      `      { path: ${JSON.stringify(file.path)}, role: ${JSON.stringify(file.role)}, sha256: ${JSON.stringify(file.sha256)}, sizeBytes: ${file.sizeBytes} },`,
  )
  const fields = [
    `    id: ${JSON.stringify(row.id)},`,
    `    familyId: ${JSON.stringify(row.familyId)},`,
    `    kind: ${JSON.stringify(row.kind)},`,
    `    titleKey: ${JSON.stringify(row.titleKey)},`,
    `    summaryKey: ${JSON.stringify(row.summaryKey)},`,
    `    promptFamily: ${JSON.stringify(row.promptFamily)},`,
  ]
  if (row.capabilityTier) fields.push(`    capabilityTier: ${JSON.stringify(row.capabilityTier)},`)
  const context = row.context
    .map((step) => {
      const bits = []
      if (step.minTotalRamMb != null) bits.push(`minTotalRamMb: ${step.minTotalRamMb}`)
      if (step.maxTotalRamMb != null) bits.push(`maxTotalRamMb: ${step.maxTotalRamMb}`)
      bits.push(`nCtx: ${step.nCtx}`)
      return `      { ${bits.join(', ')} },`
    })
    .join('\n')
  fields.push(
    `    license: ${JSON.stringify(row.license)},`,
    `    minTotalRamMb: ${row.minTotalRamMb},`,
    `    minAvailMb: ${row.minAvailMb},`,
    `    kvPerTokenKb: ${row.kvPerTokenKb},`,
    `    context: [`,
    context,
    `    ],`,
    `    modelScopeId: ${JSON.stringify(row.modelScopeId)},`,
  )
  if (row.skipPocketHost) fields.push('    skipPocketHost: true,')
  if (row.skipCnMirror) fields.push('    skipCnMirror: true,')
  if (row.studioEligible) fields.push('    studioEligible: true,')
  if (row.shortContext) fields.push('    shortContext: true,')
  if (!row.shortContext) {
    fields.push(`    replyDefault: ${row.replyDefault},`, `    replyCap: ${row.replyCap},`)
  }
  if (row.emptyThinkPrefill) fields.push('    emptyThinkPrefill: true,')
  if (row.userSlotContext) fields.push('    userSlotContext: true,')
  if (row.settings === false) fields.push('    settings: false,')
  fields.push('    files: [', ...fileLines, '    ],')
  return `  {\n${fields.join('\n')}\n  }`
}

function settingsRow(row) {
  return `  {
    id: ${JSON.stringify(row.id)},
    slot: 'llm',
    titleKey: ${JSON.stringify(row.titleKey)},
    install: 'pack',
    packId: ${JSON.stringify(row.id)},
    dependsOnPackIds: ['llm-engine-ondevice'],
    capability: 'ondevice.llm',
    whenOnDeviceSettings: true,
  }`
}

export function renderOnDeviceCatalogTs(rows) {
  const settings = rows.filter((row) => row.settings !== false)
  return `/** Generated from ondevice model family plugins. Do not edit. */
export type OnDeviceModelFileRow = {
  path: string
  role: 'llm' | 'mmproj'
  sha256: string
  sizeBytes: number
}

export type OnDeviceContextStep = {
  minTotalRamMb?: number
  maxTotalRamMb?: number
  nCtx: number
}

export type OnDeviceModelRow = {
  id: string
  familyId: string
  kind: 'vision' | 'text' | 'tool'
  titleKey: string
  summaryKey: string
  promptFamily: string
  capabilityTier?: string
  license: string
  minTotalRamMb: number
  minAvailMb: number
  kvPerTokenKb: number
  context: OnDeviceContextStep[]
  modelScopeId: string
  skipPocketHost?: boolean
  skipCnMirror?: boolean
  studioEligible?: boolean
  shortContext?: boolean
  replyDefault?: number
  replyCap?: number
  emptyThinkPrefill?: boolean
  userSlotContext?: boolean
  settings?: boolean
  files: OnDeviceModelFileRow[]
}

export const ONDEVICE_MODEL_ROWS: OnDeviceModelRow[] = [
${rows.map(tsRow).join(',\n')},
]

export const ONDEVICE_MODEL_SETTINGS: Array<{
  id: string
  slot: 'llm'
  titleKey: string
  install: 'pack'
  packId: string
  dependsOnPackIds: readonly string[]
  capability: string
  whenOnDeviceSettings: boolean
}> = [
${settings.map(settingsRow).join(',\n')},
]
`
}

export function renderOnDeviceIdModule(families, rows, reservedIds, catalogMigrationKeys = []) {
  const familyLines = families.map(
    (family) => `  {
    id: ${JSON.stringify(family.id)},
    titleKey: ${JSON.stringify(family.titleKey)},
    hintKey: ${JSON.stringify(family.hintKey)},
    order: ${family.order},
  }`,
  )
  const variantIds = rows.map((row) => row.id)
  const reserved = [...reservedIds].sort()
  const consts = [...variantIds, ...reserved]
    .filter(publishesModelIdConst)
    .map((id) => `export const ${modelIdConstName(id)} = ${JSON.stringify(id)}`)
    .join('\n')
  const idList = variantIds.map((id) => `  ${JSON.stringify(id)},`).join('\n')
  return `/** Generated from ondevice model family plugins. Do not edit. */
export const ONDEVICE_MODEL_FAMILIES = [
${familyLines.join(',\n')},
] as const

export type OnDeviceModelFamily = (typeof ONDEVICE_MODEL_FAMILIES)[number]
export type OnDeviceModelFamilyId = OnDeviceModelFamily['id']

${consts}

export const ONDEVICE_MODEL_IDS = [
${idList}
] as const

export type OnDeviceModelId = (typeof ONDEVICE_MODEL_IDS)[number]

export const ONDEVICE_CATALOG_MIGRATION_KEYS = ${JSON.stringify(catalogMigrationKeys)} as const
`
}

function kotlinContext(steps) {
  const items = steps.map((step) => {
    const min = step.minTotalRamMb == null ? 'null' : kotlinLong(step.minTotalRamMb)
    const max = step.maxTotalRamMb == null ? 'null' : kotlinLong(step.maxTotalRamMb)
    return `LlmModelManifest.ContextStep(minTotalRamMb = ${min}, maxTotalRamMb = ${max}, nCtx = ${step.nCtx})`
  })
  return `listOf(${items.join(', ')})`
}

function kotlinCall(row) {
  const llm = row.files.find((file) => file.role === 'llm')
  const context = kotlinContext(row.context)
  const kv = kotlinLong(row.kvPerTokenKb)
  if (row.kind === 'vision') {
    const mm = row.files.find((file) => file.role === 'mmproj')
    return `        LlmModelManifest.vl(
            id = ${ktString(row.id)},
            llmFile = ${ktString(llm.path)},
            llmSize = ${kotlinLong(llm.sizeBytes)},
            llmSha = ${ktString(llm.sha256)},
            mmprojFile = ${ktString(mm.path)},
            mmprojSize = ${kotlinLong(mm.sizeBytes)},
            mmprojSha = ${ktString(mm.sha256)},
            minRam = ${kotlinLong(row.minTotalRamMb)},
            minAvail = ${kotlinLong(row.minAvailMb)},
            ms = ${ktString(row.modelScopeId)},
            skipPocketHost = ${row.skipPocketHost ? 'true' : 'false'},
            kvPerTokenKb = ${kv},
            context = ${context},
            capabilityTier = ${ktString(row.capabilityTier || '')},
            catalogOrder = ${row.catalogOrder},
            shortContext = ${row.shortContext ? 'true' : 'false'},
            emptyThinkPrefill = ${row.emptyThinkPrefill ? 'true' : 'false'},
            userSlotContext = ${row.userSlotContext ? 'true' : 'false'},
            replyDefault = ${row.shortContext ? 0 : row.replyDefault},
            replyCap = ${row.shortContext ? 0 : row.replyCap},
        )`
  }
  return `        LlmModelManifest.text(
            id = ${ktString(row.id)},
            llmFile = ${ktString(llm.path)},
            llmSize = ${kotlinLong(llm.sizeBytes)},
            llmSha = ${ktString(llm.sha256)},
            minRam = ${kotlinLong(row.minTotalRamMb)},
            minAvail = ${kotlinLong(row.minAvailMb)},
            ms = ${ktString(row.modelScopeId)},
            skipCnMirror = ${row.skipCnMirror ? 'true' : 'false'},
            skipPocketHost = ${row.skipPocketHost ? 'true' : 'false'},
            kvPerTokenKb = ${kv},
            context = ${context},
            capabilityTier = ${ktString(row.capabilityTier || '')},
            catalogOrder = ${row.catalogOrder},
            shortContext = ${row.shortContext ? 'true' : 'false'},
            emptyThinkPrefill = ${row.emptyThinkPrefill ? 'true' : 'false'},
            userSlotContext = ${row.userSlotContext ? 'true' : 'false'},
            replyDefault = ${row.shortContext ? 0 : row.replyDefault},
            replyCap = ${row.shortContext ? 0 : row.replyCap},${
              row.kind === 'tool' ? '\n            inferenceKind = "tool",' : ''
            }
        )`
}

export function renderOnDeviceCatalogKt(rows) {
  return `package app.sepzok.runtime.llm

/** Generated from ondevice model family plugins. Do not edit. */
internal object LlmModelManifestGenerated {
    val ENTRIES: List<LlmModelManifest.Entry> = listOf(
${rows.map(kotlinCall).join(',\n')},
    )
}
`
}

function readSource(root, rel) {
  const path = join(root, rel)
  return existsSync(path) ? readFileSync(path, 'utf8') : ''
}

function pluginRequirementRecords(root) {
  const pluginsDir = join(root, 'plugins')
  let names = []
  try {
    names = readdirSync(pluginsDir)
  } catch {
    return []
  }
  const plugins = []
  for (const name of names) {
    const path = join(pluginsDir, name, 'plugin.json')
    if (!existsSync(path)) continue
    const doc = JSON.parse(readFileSync(path, 'utf8'))
    plugins.push({ id: typeof doc.id === 'string' ? doc.id : name, requires: doc.requires })
  }
  return plugins
}

export function ondeviceModelCatalogErrors(root = openRoot) {
  if (!resolveAssemblyRoot()) return []
  /** @type {string[]} */
  const errors = []
  let loaded
  try {
    loaded = loadOnDeviceModelCatalog(root)
  } catch (err) {
    return [err instanceof Error ? err.message : String(err)]
  }
  const rows = loaded.rows
  if (rows.length === 0) errors.push('ondevice model plugins have no models.json variants')
  const ts = renderOnDeviceCatalogTs(rows)
  const kt = renderOnDeviceCatalogKt(rows)
  const ids = renderOnDeviceIdModule(
    loaded.families,
    rows,
    loaded.reservedIds,
    loaded.catalogMigrationKeys,
  )
  const tsPath = join(root, ONDEVICE_CATALOG_TS)
  const ktPath = join(root, ONDEVICE_CATALOG_KT)
  const idPath = join(root, ONDEVICE_ID_TS)
  const tsNow = existsSync(tsPath) ? readFileSync(tsPath, 'utf8') : ''
  const ktNow = existsSync(ktPath) ? readFileSync(ktPath, 'utf8') : ''
  const idNow = existsSync(idPath) ? readFileSync(idPath, 'utf8') : ''
  if (tsNow !== ts) errors.push(`${ONDEVICE_CATALOG_TS} drifted from model family plugins`)
  if (ktNow !== kt) errors.push(`${ONDEVICE_CATALOG_KT} drifted from model family plugins`)
  if (idNow !== ids) errors.push(`${ONDEVICE_ID_TS} drifted from model family plugins`)
  errors.push(...missingEngineRequirements(pluginRequirementRecords(root)))
  errors.push(...ondeviceEngineDeclarationErrors(root))
  const catalog = existsSync(join(root, 'src/lib/llm/ondevice/catalog.ts'))
    ? readFileSync(join(root, 'src/lib/llm/ondevice/catalog.ts'), 'utf8')
    : ''
  const manifest = existsSync(
    join(
      root,
      'plugins/ondevice-engine-llamacpp/android/src/main/kotlin/app/sepzok/runtime/llm/LlmModelManifest.kt',
    ),
  )
    ? readFileSync(
        join(
          root,
          'plugins/ondevice-engine-llamacpp/android/src/main/kotlin/app/sepzok/runtime/llm/LlmModelManifest.kt',
        ),
        'utf8',
      )
    : ''
  if (catalog.includes("startsWith('minicpm")) {
    errors.push('catalog.ts still matches the short-context pack by name')
  }
  if (manifest.includes('startsWith("minicpm')) {
    errors.push('LlmModelManifest.kt still matches the short-context pack by name')
  }
  if (manifest.includes('startsWith("qwen35') || manifest.includes('contains("gemma3n')) {
    errors.push('LlmModelManifest.kt still guesses context from a model name')
  }
  if (catalog.includes('totalRamMb < 6000') || catalog.includes('return 384')) {
    errors.push('catalog.ts still uses a fixed context window')
  }
  if (manifest.includes('until 6000')) {
    errors.push('LlmModelManifest.kt still uses a fixed context window')
  }
  const chatPromptKt = join(
    root,
    'plugins/ondevice-engine-llamacpp/android/src/main/kotlin/app/sepzok/runtime/llm/LlmChatPrompt.kt',
  )
  const chatPromptTs = join(root, 'src/lib/llm/ondevice/chatPrompt.ts')
  const promptKt = existsSync(chatPromptKt) ? readFileSync(chatPromptKt, 'utf8') : ''
  const promptTs = existsSync(chatPromptTs) ? readFileSync(chatPromptTs, 'utf8') : ''
  if (promptKt.includes('startsWith("qwen35') || promptKt.includes('startsWith("minicpm')) {
    errors.push('LlmChatPrompt.kt still matches the empty-think prefill by name')
  }
  if (promptTs.includes("startsWith('qwen35") || promptTs.includes("startsWith('minicpm")) {
    errors.push('chatPrompt.ts still matches the empty-think prefill by name')
  }
  const chatTargetPath = join(
    root,
    'plugins/ondevice-engine-llamacpp/android/src/main/kotlin/app/sepzok/runtime/llm/LlmChatTarget.kt',
  )
  const chatTarget = existsSync(chatTargetPath) ? readFileSync(chatTargetPath, 'utf8') : ''
  const tiersPath = join(root, 'src/lib/llm/ondevice/tiers.ts')
  const tiers = existsSync(tiersPath) ? readFileSync(tiersPath, 'utf8') : ''
  const official = existsSync(join(root, 'src/lib/capability/modules/official.ts'))
    ? readFileSync(join(root, 'src/lib/capability/modules/official.ts'), 'utf8')
    : ''
  const loadCorePath = join(
    root,
    'plugins/ondevice-engine-llamacpp/android/src/main/kotlin/app/sepzok/runtime/llm/LlmOnDeviceCore.kt',
  )
  const loadCore = existsSync(loadCorePath) ? readFileSync(loadCorePath, 'utf8') : ''
  const desktopHostPath = join(root, 'src/lib/ondevice/desktopHost.ts')
  const desktopHost = existsSync(desktopHostPath) ? readFileSync(desktopHostPath, 'utf8') : ''
  const namedRoleFiles = [
    ['createOffline.ts', readSource(root, 'src/lib/studio/createOffline.ts')],
    ['minicpm.ts', readSource(root, 'src/lib/agent/runners/minicpm.ts')],
    ['defaultStack.ts', readSource(root, 'src/lib/ondevice/defaultStack.ts')],
    ['translate/offline.ts', readSource(root, 'src/lib/translate/offline.ts')],
    ['translate/route.ts', readSource(root, 'src/lib/translate/route.ts')],
    ['syncSlm.ts', readSource(root, 'src/lib/gateway/syncSlm.ts')],
  ]
  if (
    desktopHost.includes("startsWith('qwen") ||
    desktopHost.includes("startsWith('smollm") ||
    desktopHost.includes("startsWith('decision") ||
    desktopHost.includes("includes('decision")
  ) {
    errors.push('desktopHost.ts still routes on-device events by pack name')
  }
  for (const row of rows) {
    const llm = row.files.find((file) => file.role === 'llm')
    if (catalog.includes(llm.sha256)) {
      errors.push(`catalog.ts still hardcodes ${row.id}`)
    }
    if (manifest.includes(llm.sha256)) {
      errors.push(`LlmModelManifest.kt still hardcodes ${row.id}`)
    }
    if (official.includes(row.id)) errors.push(`official.ts still names ${row.id}`)
    if (catalog.includes(`ONDEVICE_MODEL_${row.id.toUpperCase().replace(/-/g, '_')}`)) {
      errors.push(`catalog.ts still branches on ${row.id}`)
    }
    if (manifest.includes(`"${row.id}"`)) {
      errors.push(`LlmModelManifest.kt still names ${row.id}`)
    }
    if (chatTarget.includes(`"${row.id}"`)) {
      errors.push(`LlmChatTarget.kt still names ${row.id}`)
    }
    if (tiers.includes(`'${row.id}'`) || tiers.includes(`"${row.id}"`)) {
      errors.push(`tiers.ts still names ${row.id}`)
    }
    if (loadCore.includes(`"${row.id}"`)) {
      errors.push(`LlmOnDeviceCore.kt still names ${row.id}`)
    }
    if (desktopHost.includes(`'${row.id}'`) || desktopHost.includes(`"${row.id}"`)) {
      errors.push(`desktopHost.ts still names ${row.id}`)
    }
    for (const [name, source] of namedRoleFiles) {
      if (source.includes(`'${row.id}'`) || source.includes(`"${row.id}"`)) {
        errors.push(`${name} still names ${row.id}`)
      }
    }
  }
  if (
    loadCore.includes('optInt("maxTokens", 256)') ||
    loadCore.includes('optInt("maxTokens", 64)') ||
    loadCore.includes('coerceIn(8, 512)') ||
    loadCore.includes('coerceIn(8, 256)')
  ) {
    errors.push('LlmOnDeviceCore.kt still hardcodes reply length')
  }
  const slotContext = rows.filter((row) => row.userSlotContext === true)
  if (slotContext.length !== 1) {
    errors.push('exactly one model variant must declare userSlotContext')
  }
  return errors
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]
if (isMain) {
  const assemblyFlag = process.argv.indexOf('--assembly')
  const assemblyRoot =
    assemblyFlag === -1 ? defaultAssemblyRoot() : process.argv[assemblyFlag + 1]
  const catalog = loadOnDeviceModelCatalog(openRoot, assemblyRoot)
  writeFileSync(join(openRoot, ONDEVICE_CATALOG_TS), renderOnDeviceCatalogTs(catalog.rows))
  writeFileSync(join(openRoot, ONDEVICE_CATALOG_KT), renderOnDeviceCatalogKt(catalog.rows))
  writeFileSync(
    join(openRoot, ONDEVICE_ID_TS),
    renderOnDeviceIdModule(
      catalog.families,
      catalog.rows,
      catalog.reservedIds,
      catalog.catalogMigrationKeys,
    ),
  )
  const engines = writeOnDeviceEngines(openRoot)
  console.log(
    `ondevice models: ${catalog.rows.length} variants, ${catalog.families.length} families, ${engines} engines`,
  )
}
