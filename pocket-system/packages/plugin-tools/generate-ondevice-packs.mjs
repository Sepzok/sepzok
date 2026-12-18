/**
 * Build image, OCR, and detect pack catalogs from engine plugin data.
 * The plugin JSON is the only handwritten list.
 */
import { existsSync, lstatSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { loadSpeechEngineManifest } from './generate-ondevice-engines.mjs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { loadCommercialCatalog } from './assembly-root.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const openRoot = join(here, '../..')

const IMAGE_JSON = 'plugins/ondevice-engine-sdcpp/image-packs.json'
const OCR_JSON = 'plugins/ondevice-engine-ort/ocr-packs.json'
const DETECT_JSON = 'plugins/ondevice-engine-ort/detect-packs.json'
const IMAGE_TS = 'src/lib/image/ondevice/catalog.generated.ts'
const OCR_TS = 'src/lib/ocr/ondevice/packs.generated.ts'
const DETECT_TS = 'src/lib/detect/ondevice/packs.generated.ts'
const SETTINGS_TS = 'src/lib/capability/modules/ondevicePackSettings.generated.ts'
const IMAGE_KT =
  'plugins/ondevice-engine-sdcpp/android/src/main/kotlin/app/sepzok/runtime/image/ImageModelManifestGenerated.kt'
const OCR_KT =
  'plugins/ondevice-engine-ort/android/src/main/kotlin/app/sepzok/runtime/ocr/OcrPackManifestGenerated.kt'
const DETECT_KT =
  'plugins/ondevice-engine-ort/android/src/main/kotlin/app/sepzok/runtime/detect/DetectPackManifestGenerated.kt'
const SPEECH_JSON = 'plugins/ondevice-engine-sherpa/speech-packs.json'
const LAYA_JSON = 'plugins/ondevice-engine-laya/laya-packs.json'
const SPEECH_TS = 'plugins/ondevice-engine-sherpa/web/packs.generated.ts'
const SPEECH_KERNEL_TS = 'src/lib/speech/ondevice/packs.generated.ts'
const SPEECH_KERNEL_ABSENT_TS = 'src/lib/speech/ondevice/packs.generated.absent.ts'
const SPEECH_PLUGIN_ABSENT_TS = 'plugins/ondevice-engine-sherpa/web/packs.generated.absent.ts'
const LAYA_TS = 'plugins/ondevice-engine-laya/web/packs.generated.ts'
const SPEECH_KT =
  'plugins/ondevice-engine-sherpa/android/src/main/kotlin/app/sepzok/runtime/speech/SpeechPackManifestGenerated.kt'
const IME_SPEECH_KT =
  'plugins/composition-input/android/src/main/kotlin/app/sepzok/plugin/compositioninput/SpeechImePackList.generated.kt'
const GUEST_SPEECH_MJS = 'plugins/cast-display/web/displayCast/guestSpeechPacks.generated.mjs'
const LAYA_KT =
  'plugins/ondevice-engine-laya/android/src/main/kotlin/app/sepzok/runtime/laya/LayaPackManifestGenerated.kt'
const LAYA_FILE_ROLES = ['model', 'agent', 'tokenizer', 'tokenizerConfig']
const LAYA_ROLE_SOURCES = [
  'plugins/ondevice-engine-laya/android/src/main/kotlin/app/sepzok/runtime/laya/LayaPackManifest.kt',
  'scripts/lib/desktop-laya-core.mjs',
]
const LAYA_SUFFIX_MARKERS = [
  'endsWith(".onnx")',
  "endsWith('.onnx')",
  'endsWith("tokenizer.json")',
  "endsWith('tokenizer.json')",
  'endsWith("tokenizer_config.json")',
  "endsWith('tokenizer_config.json')",
  'endsWith(".json")',
  "endsWith('.json')",
  'contains("tokenizer")',
  "contains('tokenizer')",
  'includes("tokenizer")',
  "includes('tokenizer')",
]
const OCR_FILE_ROLES = ['det', 'rec', 'cls', 'keys']
const OCR_ROLE_SOURCES = [
  'plugins/ondevice-engine-ort/android/src/main/kotlin/app/sepzok/runtime/ocr/OcrPackManifest.kt',
  'plugins/ondevice-engine-ort/android/src/main/kotlin/app/sepzok/runtime/ocr/OcrOnDeviceCore.kt',
]
const OCR_NAME_MARKERS = ['_det_', '_rec_', '_cls_', 'ppocr_keys']

function rejectedOfficialHost(value) {
  const pattern = loadCommercialCatalog()?.officialHostPattern
  if (!pattern) return false
  return new RegExp(pattern, 'i').test(value)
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

function readJson(root, rel) {
  return JSON.parse(readFileSync(join(root, rel), 'utf8'))
}

function assertSha(id, file, sha) {
  if (!/^[0-9a-f]{64}$/.test(sha)) throw new Error(`${id} ${file} sha256 is not 64 hex chars`)
}

export function loadOnDevicePackDocs(root = openRoot) {
  const image = readJson(root, IMAGE_JSON)
  const ocr = readJson(root, OCR_JSON)
  const detect = readJson(root, DETECT_JSON)
  if (!Array.isArray(image.packs) || image.packs.length === 0) {
    throw new Error('image engine needs at least one pack')
  }
  if (ocr.pinnedRevision !== 'v3.4.0' || ocr.repo !== 'RapidAI/RapidOCR') {
    throw new Error('OCR packs must stay pinned to RapidAI/RapidOCR v3.4.0')
  }
  if (detect.zooTag !== '4.10.0') throw new Error('detect packs must stay on opencv_zoo 4.10.0')
  for (const pack of image.packs) {
    assertSha(pack.id, pack.fileName, pack.sha256)
    if (!Number.isInteger(pack.sizeBytes) || pack.sizeBytes <= 0) {
      throw new Error(`${pack.id} sizeBytes must be a positive integer`)
    }
  }
  for (const pack of [...ocr.packs, ...detect.packs]) {
    if (!Array.isArray(pack.files) || pack.files.length === 0) {
      throw new Error(`${pack.id} needs files`)
    }
    for (const file of pack.files) {
      assertSha(pack.id, file.path, file.sha256)
      if (!Number.isInteger(file.sizeBytes) || file.sizeBytes <= 0) {
        throw new Error(`${pack.id} ${file.path} sizeBytes must be a positive integer`)
      }
    }
  }
  for (const pack of ocr.packs) assertOcrPackFiles(pack)
  assertOcrPackSourcesUseRoles(root)
  const absentOcr = readFileSync(join(root, 'src/lib/ocr/ondevice/packs.generated.absent.ts'), 'utf8')
  if (!absentOcr.includes(ocrPackTypes())) {
    throw new Error('ocr absent catalog type drifted')
  }
  return { image, ocr, detect }
}

function settingsRow(pack) {
  return `  {
    id: ${JSON.stringify(pack.id)},
    slot: ${JSON.stringify(pack.slot)},
    titleKey: ${JSON.stringify(pack.titleKey)},
    install: 'pack',
    packId: ${JSON.stringify(pack.id)},
    dependsOnPackIds: ${JSON.stringify(pack.dependsOnPackIds)},
    capability: ${JSON.stringify(pack.capability)},
    whenOnDeviceSettings: true,
  }`
}

export function renderOnDevicePackFiles(docs) {
  const imageRows = docs.image.packs
    .map(
      (pack) => `  {
    id: ${JSON.stringify(pack.id)},
    fileName: ${JSON.stringify(pack.fileName)},
    sha256: ${JSON.stringify(pack.sha256)},
    sizeBytes: ${pack.sizeBytes},
    license: ${JSON.stringify(pack.license)},
    modelScopeId: ${JSON.stringify(pack.modelScopeId)},
    minTotalRamMb: ${pack.minTotalRamMb},
    minAvailMb: ${pack.minAvailMb},
    originalUrl: ${JSON.stringify(pack.originalUrl)},
  }`,
    )
    .join(',\n')
  const ocrRows = docs.ocr.packs
    .map((pack) => {
      const files = pack.files
        .map(
          (file) => `      {
        path: ${JSON.stringify(file.path)},
        role: ${JSON.stringify(file.role)},
        sha256: ${JSON.stringify(file.sha256)},
        sizeBytes: ${file.sizeBytes},
        sourcePath: ${JSON.stringify(file.sourcePath)},
      }`,
        )
        .join(',\n')
      return `  {
    id: ${JSON.stringify(pack.id)},
    license: ${JSON.stringify(pack.license)},
    minAvailMb: ${pack.minAvailMb},
    files: [
${files},
    ],
  }`
    })
    .join(',\n')
  const detectRows = docs.detect.packs
    .map((pack) => {
      const files = pack.files
        .map(
          (file) => `      {
        path: ${JSON.stringify(file.path)},
        sha256: ${JSON.stringify(file.sha256)},
        sizeBytes: ${file.sizeBytes},
        modelDir: ${JSON.stringify(file.modelDir)},
      }`,
        )
        .join(',\n')
      return `  {
    id: ${JSON.stringify(pack.id)},
    kind: ${JSON.stringify(pack.kind)},
    license: ${JSON.stringify(pack.license)},
    minAvailMb: ${pack.minAvailMb},
    files: [
${files},
    ],
  }`
    })
    .join(',\n')
  const settings = [...docs.ocr.packs, ...docs.detect.packs].filter((pack) => pack.titleKey)
  const imageTs = `/** Generated from the image engine plugin. Do not edit. */
export type OnDeviceImagePackRow = {
  id: string
  fileName: string
  sha256: string
  sizeBytes: number
  license: string
  modelScopeId: string
  minTotalRamMb: number
  minAvailMb: number
  originalUrl: string
}

export const ONDEVICE_IMAGE_PACK_ROWS: OnDeviceImagePackRow[] = [
${imageRows},
]
`
  const ocrTs = `/** Generated from the OCR engine plugin. Do not edit. */
export const OCR_PINNED_REVISION = ${JSON.stringify(docs.ocr.pinnedRevision)}

${ocrPackTypes()}

export const OCR_PACK_ROWS: OcrPackRow[] = [
${ocrRows},
]
`
  const detectTs = `/** Generated from the detect engine plugin. Do not edit. */
export const DETECT_ZOO_TAG = ${JSON.stringify(docs.detect.zooTag)}

export type DetectPackFileRow = {
  path: string
  sha256: string
  sizeBytes: number
  modelDir: string
}

export type DetectPackRow = {
  id: string
  kind: string
  license: string
  minAvailMb: number
  files: DetectPackFileRow[]
}

export const DETECT_PACK_ROWS: DetectPackRow[] = [
${detectRows},
]
`
  const settingsTs = `/** Generated from OCR and detect engine plugins. Do not edit. */
export const ONDEVICE_PACK_SETTINGS: Array<{
  id: string
  slot: 'ocr' | 'detect'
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
  const imageKt = `package app.sepzok.runtime.image

/** Generated from the image engine plugin. Do not edit. */
internal object ImageModelManifestGenerated {
    val ENTRIES: List<ImageModelManifest.Entry> = listOf(
${docs.image.packs
  .map(
    (pack) => `        ImageModelManifest.Entry(
            id = ${ktString(pack.id)},
            fileName = ${ktString(pack.fileName)},
            sizeBytes = ${kotlinLong(pack.sizeBytes)},
            sha256 = ${ktString(pack.sha256)},
            minTotalRamMb = ${kotlinLong(pack.minTotalRamMb)},
            minAvailMb = ${kotlinLong(pack.minAvailMb)},
            modelScopeId = ${ktString(pack.modelScopeId)},
        )`,
  )
  .join(',\n')},
    )
}
`
  const ocrKt = `package app.sepzok.runtime.ocr

/** Generated from the OCR engine plugin. Do not edit. */
internal object OcrPackManifestGenerated {
    const val PINNED = ${ktString(docs.ocr.pinnedRevision)}

    val ENTRIES: List<OcrPackManifest.Entry> = listOf(
${docs.ocr.packs
  .map((pack) => {
    const files = pack.files
      .map(
        (file) => `                OcrPackManifest.FileEntry(
                    path = ${ktString(file.path)},
                    role = ${ktString(file.role)},
                    sha256 = ${ktString(file.sha256)},
                    sizeBytes = ${kotlinLong(file.sizeBytes)},
                    sourcePath = ${ktString(file.sourcePath)},
                )`,
      )
      .join(',\n')
    return `        OcrPackManifest.Entry(
            id = ${ktString(pack.id)},
            minAvailMb = ${kotlinLong(pack.minAvailMb)},
            files = listOf(
${files},
            ),
        )`
  })
  .join(',\n')},
    )
}
`
  const detectKt = `package app.sepzok.runtime.detect

/** Generated from the detect engine plugin. Do not edit. */
internal object DetectPackManifestGenerated {
    const val ZOO_TAG = ${ktString(docs.detect.zooTag)}

    val ENTRIES: List<DetectPackManifest.Entry> = listOf(
${docs.detect.packs
  .map((pack) => {
    const files = pack.files
      .map(
        (file) => `                DetectPackManifest.FileEntry(
                    path = ${ktString(file.path)},
                    sha256 = ${ktString(file.sha256)},
                    sizeBytes = ${kotlinLong(file.sizeBytes)},
                    modelDir = ${ktString(file.modelDir)},
                )`,
      )
      .join(',\n')
    return `        DetectPackManifest.Entry(
            id = ${ktString(pack.id)},
            kind = ${ktString(pack.kind)},
            minAvailMb = ${kotlinLong(pack.minAvailMb)},
            files = listOf(
${files},
            ),
        )`
  })
  .join(',\n')},
    )
}
`
  return {
    [IMAGE_TS]: imageTs,
    [OCR_TS]: ocrTs,
    [DETECT_TS]: detectTs,
    [SETTINGS_TS]: settingsTs,
    [IMAGE_KT]: imageKt,
    [OCR_KT]: ocrKt,
    [DETECT_KT]: detectKt,
  }
}

function assertFirstSlice(root, speech) {
  const ids = readFileSync(join(root, 'src/lib/speech/ondevice/ids.ts'), 'utf8')
  if (ids.includes('FIRST_SLICE_INFER_IDS') || ids.includes('BROWSER_SPEECH_INFER_IDS')) {
    throw new Error('speech first slice must come from the pack catalog')
  }
  for (const kind of ['asr', 'tts']) {
    const marked = speech.packs.filter((pack) => pack.kind === kind && pack.firstSlice)
    if (marked.length !== 1) {
      throw new Error(`speech ${kind} firstSlice must be exactly one`)
    }
  }
}

const NATIVE_LAYOUTS = {
  paraformer: 'asr',
  whisper: 'asr',
  'sense-voice': 'asr',
  piper: 'tts',
  kokoro: 'tts',
  zipvoice: 'tts',
  cosyvoice: 'tts',
}

function assertNativeLayout(pack) {
  const kind = NATIVE_LAYOUTS[pack.nativeLayout]
  if (!kind) throw new Error(`${pack.id} nativeLayout is not supported`)
  if (kind !== pack.kind) throw new Error(`${pack.id} nativeLayout does not match kind`)
  if (!Array.isArray(pack.nativeDirs) || pack.nativeDirs.some((dir) => typeof dir !== 'string' || !dir)) {
    throw new Error(`${pack.id} nativeDirs must be a list of directory names`)
  }
  if (typeof pack.nativeModel !== 'string') throw new Error(`${pack.id} nativeModel must be a string`)
  if (pack.nativeLayout === 'piper') {
    if (!pack.nativeModel || pack.nativeDirs.length === 0) {
      throw new Error(`${pack.id} piper layout needs a model file and a directory`)
    }
  } else if (pack.nativeModel) {
    throw new Error(`${pack.id} nativeModel is only for piper`)
  }
  if (pack.nativeLayout !== 'cosyvoice' && pack.nativeDirs.length === 0) {
    throw new Error(`${pack.id} nativeDirs must name the archive directory`)
  }
  assertSpeechVoices(pack)
}

function assertSpeechVoices(pack) {
  if (!Array.isArray(pack.speakers)) throw new Error(`${pack.id} speakers must be a list`)
  if (typeof pack.emotions !== 'boolean') throw new Error(`${pack.id} emotions must be boolean`)
  if (pack.kind === 'asr' && (pack.speakers.length || pack.emotions)) {
    throw new Error(`${pack.id} asr pack cannot declare speakers or emotions`)
  }
  const ids = new Set()
  for (const speaker of pack.speakers) {
    if (typeof speaker.id !== 'string' || !speaker.id || ids.has(speaker.id)) {
      throw new Error(`${pack.id} speaker ids must be unique`)
    }
    ids.add(speaker.id)
    if (speaker.sid != null && !Number.isInteger(speaker.sid)) {
      throw new Error(`${pack.id} speaker sid must be an integer`)
    }
    if (pack.nativeLayout === 'zipvoice') {
      if (typeof speaker.file !== 'string' || !speaker.file) {
        throw new Error(`${pack.id} zipvoice speaker needs a reference file`)
      }
    } else if (speaker.file) {
      throw new Error(`${pack.id} reference files are only for zipvoice`)
    }
  }
  if (pack.speakers.length) {
    if (!ids.has(pack.defaultSpeaker)) throw new Error(`${pack.id} defaultSpeaker is not a speaker`)
  } else if (pack.defaultSpeaker) {
    throw new Error(`${pack.id} defaultSpeaker requires speakers`)
  }
  pack.nativeFiles = assertLayoutFiles(pack)
}

const LAYOUT_ROLES = {
  paraformer: [
    { role: 'model', marker: true },
    { role: 'tokens' },
    { role: 'am', required: false },
  ],
  whisper: [
    { role: 'encoder', marker: true },
    { role: 'decoder' },
    { role: 'tokens' },
  ],
  'sense-voice': [
    { role: 'model', marker: true },
    { role: 'tokens' },
  ],
  piper: [
    { role: 'model', marker: true },
    { role: 'tokens' },
    { role: 'lexicon' },
    { role: 'rules', pick: 'all' },
  ],
  kokoro: [
    { role: 'model', marker: true },
    { role: 'voices', marker: true },
    { role: 'tokens' },
    { role: 'espeak', kind: 'dir' },
    { role: 'lexicon', pick: 'present', required: false },
  ],
  zipvoice: [
    { role: 'encoder', marker: true },
    { role: 'decoder', marker: true },
    { role: 'vocoder', marker: true },
    { role: 'tokens' },
    { role: 'lexicon' },
    { role: 'espeak', kind: 'dir' },
    { role: 'refs', kind: 'dir' },
    { role: 'prompt', under: 'refs' },
  ],
  cosyvoice: [
    { role: 'model', marker: true, pick: 'all' },
    { role: 'libs', pick: 'all' },
    { role: 'libDirs', kind: 'dir', pick: 'all', required: false },
    { role: 'load', pick: 'all' },
    { role: 'loadOptional', pick: 'present', required: false },
    { role: 'llmWeight' },
    { role: 'llmConfig' },
    { role: 'promptTokens' },
    { role: 'flow' },
    { role: 'conditioner' },
    { role: 'conditionerLib' },
    { role: 'sourceWeight' },
    { role: 'sourceBias' },
    { role: 'hiftF0' },
    { role: 'hiftCore' },
  ],
}

const LAYOUT_FILENAMES = [
  'model.int8.onnx',
  'model.onnx',
  'voices.bin',
  'encoder.int8.onnx',
  'decoder.int8.onnx',
  'vocos_24khz.onnx',
  'lexicon.txt',
  'lexicon-us-en.txt',
  'lexicon-zh.txt',
  'lexicon-gb-en.txt',
  'tokens.txt',
  'phone.fst',
  'date.fst',
  'number.fst',
  'espeak-ng-data',
  'test_wavs',
  'prompt.txt',
  'am.mvn',
  'tiny-encoder.int8.onnx',
  'tiny-encoder.onnx',
  'tiny-decoder.int8.onnx',
  'tiny-decoder.onnx',
  'tiny-tokens.txt',
  'zh_CN-xiao_ya-medium.onnx',
]

const COSYVOICE_FILENAMES = [
  'config-cpu-cosyvoice-ras.json',
  'config-cpu-cosyvoice-ras-runtime.json',
  'llm_config.json',
  'llm.mnn',
  'embeddings_bf16.bin',
  'tokenizer.mtok',
  'flow.cfg-student-2step.batch1.fp16.mnn',
  'flow-conditioner.fp32.mnn',
  'prompt-speech-tokens.csv',
  'prompt-cond.bin',
  'spks.bin',
  'rand-noise.bin',
  'hift-f0.fp32.mnn',
  'hift-core.fp32.mnn',
  'source-linear-weight.bin',
  'source-linear-bias.bin',
  'libc++_shared.so',
  'libMNN.so',
  'libMNN_Express.so',
  'libMNN_CL.so',
  'libmnncore.so',
  'libllm.so',
  'libcosy_llm_jni.so',
  'libcosy_flow_jni.so',
  'libcosy_hift_jni.so',
  'libcosy_conditioner_exec.so',
  'arm64-v8a',
]

function assertLayoutFiles(pack) {
  if (pack.nativeModelFiles) throw new Error(`${pack.id} nativeModelFiles moved into nativeFiles`)
  const expected = LAYOUT_ROLES[pack.nativeLayout]
  if (!expected) throw new Error(`${pack.id} nativeLayout is not supported`)
  if (expected.length === 0) {
    if (pack.nativeFiles) throw new Error(`${pack.id} keeps its files in the engine layout`)
    return []
  }
  if (!Array.isArray(pack.nativeFiles)) throw new Error(`${pack.id} nativeFiles must list layout files`)
  const normalized = pack.nativeFiles.map((file) => normalizeNativeFile(pack, file))
  if (normalized.length !== expected.length) {
    throw new Error(`${pack.id} nativeFiles do not match the layout`)
  }
  expected.forEach((role, index) => {
    const file = normalized[index]
    const same =
      file.role === role.role &&
      file.marker === (role.marker === true) &&
      file.required === (role.required !== false) &&
      file.pick === (role.pick || 'first') &&
      file.kind === (role.kind || 'file') &&
      file.under === (role.under || '')
    if (!same) throw new Error(`${pack.id} ${role.role} does not match the layout`)
  })
  if (pack.nativeLayout === 'piper') {
    const model = normalized.find((file) => file.role === 'model')
    const rules = normalized.find((file) => file.role === 'rules')
    if (model.names.length !== 1 || model.names[0] !== pack.nativeModel) {
      throw new Error(`${pack.id} piper model file must match nativeModel`)
    }
    if (rules.names.length !== 3) throw new Error(`${pack.id} piper rules must name three files`)
  }
  if (pack.nativeLayout === 'cosyvoice') assertCosyVoiceFiles(pack.id, normalized)
  return normalized
}

function assertCosyVoiceFiles(id, files) {
  const names = (role) => files.find((file) => file.role === role).names
  const one = (role, pool) => {
    const found = names(role)
    if (found.length !== 1 || !pool.includes(found[0])) {
      throw new Error(`${id} ${role} must name one file from the pack`)
    }
  }
  const model = names('model')
  const libs = names('libs')
  const optional = names('loadOptional')
  if (model.length < 2 || libs.length < 2 || names('load').length < 2 || names('libDirs').length < 1) {
    throw new Error(`${id} cosyvoice file lists are incomplete`)
  }
  for (const name of names('libDirs')) {
    if (name.startsWith('/') || name.includes('\\') || name === '.' || name === '..') {
      throw new Error(`${id} library directory ${name} must be a relative search path`)
    }
  }
  for (const role of ['llmWeight', 'llmConfig', 'promptTokens', 'flow', 'conditioner', 'sourceWeight', 'sourceBias', 'hiftF0', 'hiftCore']) {
    one(role, model)
  }
  one('conditionerLib', libs)
  for (const name of names('load')) {
    if (!libs.includes(name) && !optional.includes(name)) {
      throw new Error(`${id} load file ${name} is not a library`)
    }
  }
  for (const name of optional) {
    if (libs.includes(name)) throw new Error(`${id} optional library ${name} is also required`)
  }
}

function normalizeNativeFile(pack, file) {
  if (!file || typeof file.role !== 'string' || !file.role) {
    throw new Error(`${pack.id} native file needs a role`)
  }
  if (!Array.isArray(file.names) || file.names.some((name) => typeof name !== 'string' || !name)) {
    throw new Error(`${pack.id} ${file.role} files must be named`)
  }
  const pick = file.pick || 'first'
  const kind = file.kind || 'file'
  if (!['first', 'all', 'present'].includes(pick)) throw new Error(`${pack.id} ${file.role} pick is unknown`)
  if (!['file', 'dir'].includes(kind)) throw new Error(`${pack.id} ${file.role} kind is unknown`)
  if (kind === 'dir' && pick !== 'first' && pick !== 'all') {
    throw new Error(`${pack.id} ${file.role} directory uses the first name or the full list`)
  }
  return {
    role: file.role,
    names: file.names,
    required: file.required !== false,
    pick,
    kind,
    marker: file.marker === true,
    under: file.under || '',
  }
}

function ktStringList(values) {
  if (!values.length) return 'emptyList()'
  return `listOf(${values.map((value) => ktString(value)).join(', ')})`
}

function speechRowType() {
  return `export type SpeechPackRow = {
  id: string
  kind: 'asr' | 'tts'
  fileName: string
  sha256: string
  sizeBytes: number
  license: string
  url: string
  upstreamModelScopeId: string
  inferReady: boolean
  firstSlice: boolean
  dependsOnSpeechEngine: boolean
  nativeLayout: string
  nativeDirs: string[]
  nativeModel: string
  defaultSpeaker: string
  emotions: boolean
  speakers: Array<{ id: string; group?: string; sid?: number; labelKey?: string; file?: string }>
  nativeFiles: Array<{
    role: string
    names: string[]
    required: boolean
    pick: 'first' | 'all' | 'present'
    kind: 'file' | 'dir'
    marker: boolean
    under: string
  }>
  minAvailMb: number
}`
}

function ktNativeFiles(files) {
  if (!files.length) return 'emptyList()'
  return `listOf(
${files
  .map(
    (file) => `                SpeechPackManifest.NativeFile(
                    role = ${ktString(file.role)},
                    names = ${ktStringList(file.names)},
                    required = ${file.required ? 'true' : 'false'},
                    pick = ${ktString(file.pick)},
                    kind = ${ktString(file.kind)},
                    marker = ${file.marker ? 'true' : 'false'},
                    under = ${ktString(file.under)},
                )`,
  )
  .join(',\n')},
            )`
}

function ktVoiceRefs(speakers) {
  if (!speakers.length) return 'emptyList()'
  return `listOf(
${speakers
  .map(
    (speaker) =>
      `                SpeechPackManifest.VoiceRef(id = ${ktString(speaker.id)}, file = ${ktString(speaker.file)})`,
  )
  .join(',\n')},
            )`
}

function ocrPackTypes() {
  const role = OCR_FILE_ROLES.map((name) => `'${name}'`).join(' | ')
  return `export type OcrPackFileRow = {
  path: string
  role: ${role}
  sha256: string
  sizeBytes: number
  sourcePath: string
}

export type OcrPackRow = {
  id: string
  license: string
  minAvailMb: number
  files: OcrPackFileRow[]
}`
}

export function assertOcrPackFiles(pack) {
  const id = pack && typeof pack.id === 'string' && pack.id ? pack.id : 'ocr'
  if (!pack || !Array.isArray(pack.files)) {
    throw new Error(`${id} needs exactly one det, rec, cls, and keys`)
  }
  for (const file of pack.files) {
    const path = file && typeof file.path === 'string' && file.path ? file.path : 'file'
    if (!file || typeof file.role !== 'string' || !file.role) {
      throw new Error(`${id} ${path} needs a role`)
    }
    if (!OCR_FILE_ROLES.includes(file.role)) {
      throw new Error(`${id} ${path} role is unknown`)
    }
  }
  for (const role of OCR_FILE_ROLES) {
    if (pack.files.filter((file) => file.role === role).length !== 1) {
      throw new Error(`${id} needs exactly one ${role}`)
    }
  }
}

export function assertOcrPackSourcesUseRoles(root = openRoot) {
  for (const rel of OCR_ROLE_SOURCES) {
    const text = readFileSync(join(root, rel), 'utf8')
    for (const marker of OCR_NAME_MARKERS) {
      if (text.includes(marker)) {
        throw new Error(`${rel} still matches OCR pack files by name fragment`)
      }
    }
  }
}

function layaPackType() {
  const role = LAYA_FILE_ROLES.map((name) => `'${name}'`).join(' | ')
  return `export type LayaPackFileRow = {
  path: string
  role: ${role}
  sha256: string
  sizeBytes: number
}

export type LayaPackRow = {
  id: string
  license: string
  minAvailMb: number
  minTotalRamMb: number
  maxLen: number
  headMaxLen: number
  originalUrl: string
  files: LayaPackFileRow[]
}`
}

export function assertLayaPackFiles(pack) {
  const id = pack && typeof pack.id === 'string' && pack.id ? pack.id : 'laya'
  if (!pack || !Array.isArray(pack.files)) {
    throw new Error(`${id} needs exactly one model, agent, tokenizer, and tokenizerConfig`)
  }
  for (const file of pack.files) {
    const path = file && typeof file.path === 'string' && file.path ? file.path : 'file'
    if (!file || typeof file.role !== 'string' || !file.role) {
      throw new Error(`${id} ${path} needs a role`)
    }
    if (!LAYA_FILE_ROLES.includes(file.role)) {
      throw new Error(`${id} ${path} role is unknown`)
    }
    assertSha(id, file.path, file.sha256)
  }
  for (const role of LAYA_FILE_ROLES) {
    if (pack.files.filter((file) => file.role === role).length !== 1) {
      throw new Error(`${id} needs exactly one ${role}`)
    }
  }
}

export function assertLayaPackSourcesUseRoles(root = openRoot) {
  for (const rel of LAYA_ROLE_SOURCES) {
    const text = readFileSync(join(root, rel), 'utf8')
    for (const marker of LAYA_SUFFIX_MARKERS) {
      if (text.includes(marker)) {
        throw new Error(`${rel} still matches decision pack files by suffix`)
      }
    }
  }
}

function assertEmotionRuntime(root, speech) {
  const rows = speech.packs.filter((pack) => pack.dependsOnSpeechEngine === false)
  if (rows.length !== 1 || rows[0].kind !== 'tts') {
    throw new Error('speech emotion runtime is not unique')
  }
  const id = rows[0].id
  const offenders = []
  const skip = (rel) =>
    rel.endsWith('.test.ts') ||
    rel.includes('.generated.') ||
    rel.endsWith('/speech/ondevice/ids.ts') ||
    rel.includes('/i18n/') ||
    rel.endsWith('/hostPlugins.assembled.ts') ||
    rel.endsWith('/hostPluginBundleIds.assembled.ts') ||
    rel.includes('/hostPluginBundleIds.bundle-') ||
    rel === 'plugins/ondevice-engine-sherpa/web/engineManifest.ts' ||
    rel === 'plugins/ondevice-engine-sherpa/web/engineManifest.absent.ts' ||
    rel === 'plugins/ondevice-engine-sherpa/web/ondevice/packRows.ts' ||
    rel === 'plugins/ondevice-engine-sherpa/web/ondevice/packRows.absent.ts' ||
    rel === 'src/lib/speech/ondevice/ids.assembled.ts' ||
    rel.includes('/hostPlugins.bundle-') ||
    rel.endsWith('Generated.kt') ||
    rel.includes('/web/host-units/')
  const walk = (dir) => {
    for (const name of readdirSync(dir)) {
      if (name === 'node_modules' || name === 'build' || name === '.build' || name === '.git') continue
      const path = join(dir, name)
      const info = lstatSync(path)
      if (info.isSymbolicLink()) continue
      if (info.isDirectory()) {
        walk(path)
        continue
      }
      if (!name.endsWith('.ts') && !name.endsWith('.mjs') && !name.endsWith('.kt')) continue
      const rel = path.slice(root.length + 1)
      if (skip(rel)) continue
      if (readFileSync(path, 'utf8').includes(id)) offenders.push(rel)
    }
  }
  walk(join(root, 'src/lib'))
  walk(join(root, 'src/components'))
  walk(join(root, 'src/views'))
  walk(join(root, 'plugins'))
  walk(join(root, 'apps'))
  if (offenders.length) {
    throw new Error(`emotion runtime pack id is still named in ${offenders.join(', ')}`)
  }
}

function assertSpeechPackUrl(pack) {
  if (pack.url === 'hosted') return
  if (!/^https:\/\//.test(pack.url) || rejectedOfficialHost(pack.url)) {
    throw new Error(`${pack.id} url must be a public https URL or hosted`)
  }
}

export function loadSpeechAndLaya(root = openRoot) {
  const speech = readJson(root, SPEECH_JSON)
  const laya = readJson(root, LAYA_JSON)
  if (rejectedOfficialHost(JSON.stringify(speech)) || rejectedOfficialHost(JSON.stringify(laya))) {
    throw new Error('speech and laya pack plugins must not name an official host')
  }
  assertFirstSlice(root, speech)
  for (const pack of speech.packs) {
    assertSha(pack.id, pack.fileName, pack.sha256)
    if (!Number.isInteger(pack.sizeBytes) || pack.sizeBytes <= 0) {
      throw new Error(`${pack.id} sizeBytes must be a positive integer`)
    }
    if (pack.kind !== 'asr' && pack.kind !== 'tts') throw new Error(`${pack.id} kind is not asr or tts`)
    if (typeof pack.dependsOnSpeechEngine !== 'boolean') {
      throw new Error(`${pack.id} dependsOnSpeechEngine must be boolean`)
    }
    assertNativeLayout(pack)
    assertSpeechPackUrl(pack)
  }
  assertEmotionRuntime(root, speech)
  const roleFiles = [
    ['src/lib/capability/modules/official.ts', readFileSync(join(root, 'src/lib/capability/modules/official.ts'), 'utf8')],
    [
      'plugins/ondevice-engine-sherpa/web/registerSpeechOnDevice.ts',
      readFileSync(join(root, 'plugins/ondevice-engine-sherpa/web/registerSpeechOnDevice.ts'), 'utf8'),
    ],
    [
      'plugins/speech-capture/web/registerSpeechAsrFacade.ts',
      readFileSync(join(root, 'plugins/speech-capture/web/registerSpeechAsrFacade.ts'), 'utf8'),
    ],
    [
      'plugins/speech-synthesis/web/registerSpeechTtsFacade.ts',
      readFileSync(join(root, 'plugins/speech-synthesis/web/registerSpeechTtsFacade.ts'), 'utf8'),
    ],
    ['src/views/OnDeviceSetup.tsx', readFileSync(join(root, 'src/views/OnDeviceSetup.tsx'), 'utf8')],
    ['src/lib/speech/ttsSpeakers.ts', readFileSync(join(root, 'src/lib/speech/ttsSpeakers.ts'), 'utf8')],
    ['src/lib/speech/ttsEmotions.ts', readFileSync(join(root, 'src/lib/speech/ttsEmotions.ts'), 'utf8')],
    ['src/lib/capability/hostPluginMeta.ts', readFileSync(join(root, 'src/lib/capability/hostPluginMeta.ts'), 'utf8')],
    ['plugins/ondevice-engine-sherpa/android/src/main/kotlin/app/sepzok/runtime/speech/SherpaPackPaths.kt', readFileSync(join(root, 'plugins/ondevice-engine-sherpa/android/src/main/kotlin/app/sepzok/runtime/speech/SherpaPackPaths.kt'), 'utf8')],
    ['plugins/ondevice-engine-sherpa/android/src/main/kotlin/app/sepzok/plugin/sherpa/SherpaEnginePlugin.kt', readFileSync(join(root, 'plugins/ondevice-engine-sherpa/android/src/main/kotlin/app/sepzok/plugin/sherpa/SherpaEnginePlugin.kt'), 'utf8')],
    ['plugins/ondevice-engine-sherpa/android/src/main/kotlin/app/sepzok/runtime/speech/CosyVoiceMnnBackend.kt', readFileSync(join(root, 'plugins/ondevice-engine-sherpa/android/src/main/kotlin/app/sepzok/runtime/speech/CosyVoiceMnnBackend.kt'), 'utf8')],
    ['plugins/ondevice-engine-sherpa/android/src/main/kotlin/app/sepzok/runtime/speech/SpeechOnDeviceCore.kt', readFileSync(join(root, 'plugins/ondevice-engine-sherpa/android/src/main/kotlin/app/sepzok/runtime/speech/SpeechOnDeviceCore.kt'), 'utf8')],
    ['plugins/ondevice-engine-sherpa/android/src/main/kotlin/app/sepzok/runtime/speech/SpeechPackIntegrity.kt', readFileSync(join(root, 'plugins/ondevice-engine-sherpa/android/src/main/kotlin/app/sepzok/runtime/speech/SpeechPackIntegrity.kt'), 'utf8')],
    ['plugins/composition-input/android/src/main/kotlin/app/sepzok/plugin/compositioninput/SpeechImePacks.kt', readFileSync(join(root, 'plugins/composition-input/android/src/main/kotlin/app/sepzok/plugin/compositioninput/SpeechImePacks.kt'), 'utf8')],
    ['plugins/cast-display/web/displayCast/guestSpeechPacks.mjs', readFileSync(join(root, 'plugins/cast-display/web/displayCast/guestSpeechPacks.mjs'), 'utf8')],
  ]
  for (const pack of speech.packs) {
    for (const [name, text] of roleFiles) {
      if (text.includes(`'${pack.id}'`) || text.includes(`"${pack.id}"`)) {
        throw new Error(`${name} still names ${pack.id}`)
      }
    }
  }
  const layoutSources = [
    'plugins/ondevice-engine-sherpa/android/src/main/kotlin/app/sepzok/runtime/speech/SherpaPackPaths.kt',
    'plugins/ondevice-engine-sherpa/android/src/main/kotlin/app/sepzok/runtime/speech/SpeechOnDeviceCore.kt',
    'plugins/ondevice-engine-sherpa/web/ondevice/packLayout.ts',
    'plugins/cast-display/web/displayCast/guestSpeechHost.mjs',
    'src/lib/modelSlots/inspect.ts',
    'apps/mobile-shell/android/plugin-api/src/main/kotlin/app/sepzok/runtime/ondevice/UserModelSlots.kt',
  ]
  for (const rel of layoutSources) {
    const text = readFileSync(join(root, rel), 'utf8')
    for (const name of LAYOUT_FILENAMES) {
      if (text.includes(name)) throw new Error(`${rel} still names ${name}`)
    }
  }
  const cosyvoiceSource = 'plugins/ondevice-engine-sherpa/android/src/main/kotlin/app/sepzok/runtime/speech/CosyVoiceMnnBackend.kt'
  const cosyvoiceText = readFileSync(join(root, cosyvoiceSource), 'utf8')
  for (const name of COSYVOICE_FILENAMES) {
    if (cosyvoiceText.includes(name)) throw new Error(`${cosyvoiceSource} still names ${name}`)
  }
  const absentSpeech = readFileSync(
    join(root, 'plugins/ondevice-engine-sherpa/web/packs.generated.absent.ts'),
    'utf8',
  )
  if (!absentSpeech.includes(speechRowType()) || absentSpeech.includes('nativeModelFiles')) {
    throw new Error('speech absent catalog type drifted')
  }
  assertLayaPackSourcesUseRoles(root)
  for (const pack of laya.packs) {
    assertLayaPackFiles(pack)
    if (!/^https:\/\//.test(pack.originalUrl) || rejectedOfficialHost(pack.originalUrl)) {
      throw new Error(`${pack.id} originalUrl must stay a public upstream link`)
    }
  }
  return { speech, laya }
}

export function renderSpeechAndLaya(docs, root = openRoot) {
  const speechRows = docs.speech.packs
    .map(
      (pack) => `  {
    id: ${JSON.stringify(pack.id)},
    kind: ${JSON.stringify(pack.kind)},
    fileName: ${JSON.stringify(pack.fileName)},
    sha256: ${JSON.stringify(pack.sha256)},
    sizeBytes: ${pack.sizeBytes},
    license: ${JSON.stringify(pack.license)},
    url: ${JSON.stringify(pack.url)},
    upstreamModelScopeId: ${JSON.stringify(pack.upstreamModelScopeId ?? '')},
    inferReady: ${pack.inferReady ? 'true' : 'false'},
    firstSlice: ${pack.firstSlice ? 'true' : 'false'},
    dependsOnSpeechEngine: ${pack.dependsOnSpeechEngine ? 'true' : 'false'},
    nativeLayout: ${JSON.stringify(pack.nativeLayout)},
    nativeDirs: ${JSON.stringify(pack.nativeDirs)},
    nativeModel: ${JSON.stringify(pack.nativeModel)},
    defaultSpeaker: ${JSON.stringify(pack.defaultSpeaker || '')},
    emotions: ${pack.emotions ? 'true' : 'false'},
    speakers: ${JSON.stringify(pack.speakers)},
    nativeFiles: ${JSON.stringify(pack.nativeFiles)},
    minAvailMb: ${pack.minAvailMb},
  }`,
    )
    .join(',\n')
  const speechTs = `/** Generated from the speech engine plugin. Do not edit. */
${speechRowType()}

export const SPEECH_PACK_ROWS: SpeechPackRow[] = [
${speechRows},
]
`
  const speechKt = `package app.sepzok.runtime.speech

/** Generated from the speech engine plugin. Do not edit. */
internal object SpeechPackManifestGenerated {
    data class Row(
        val id: String,
        val fileName: String,
        val sha256: String,
        val bytes: Long,
        val inferReady: Boolean,
        val firstSlice: Boolean,
        val minAvailMb: Long,
        val kind: String,
        val nativeLayout: String,
        val nativeDirs: List<String>,
        val nativeModel: String,
        val nativeFiles: List<SpeechPackManifest.NativeFile>,
        val voiceRefs: List<SpeechPackManifest.VoiceRef>,
        val url: String,
    )

    val ROWS: List<Row> = listOf(
${docs.speech.packs
  .map(
    (pack) => `        Row(
            id = ${ktString(pack.id)},
            fileName = ${ktString(pack.fileName)},
            sha256 = ${ktString(pack.sha256)},
            bytes = ${kotlinLong(pack.sizeBytes)},
            inferReady = ${pack.inferReady ? 'true' : 'false'},
            firstSlice = ${pack.firstSlice ? 'true' : 'false'},
            minAvailMb = ${kotlinLong(pack.minAvailMb)},
            kind = ${ktString(pack.kind)},
            nativeLayout = ${ktString(pack.nativeLayout)},
            nativeDirs = ${ktStringList(pack.nativeDirs)},
            nativeModel = ${ktString(pack.nativeModel)},
            nativeFiles = ${ktNativeFiles(pack.nativeFiles)},
            voiceRefs = ${ktVoiceRefs(pack.speakers.filter((speaker) => speaker.file))},
            url = ${ktString(pack.url)},
        )`,
  )
  .join(',\n')},
    )
}
`
  const layaPack = docs.laya.packs[0]
  const layaFiles = layaPack.files
    .map(
      (file) => `      {
        path: ${JSON.stringify(file.path)},
        role: ${JSON.stringify(file.role)},
        sha256: ${JSON.stringify(file.sha256)},
        sizeBytes: ${file.sizeBytes},
      }`,
    )
    .join(',\n')
  const layaTs = `/** Generated from the laya engine plugin. Do not edit. */
${layaPackType()}

export const LAYA_PACK_ROWS: LayaPackRow[] = [
  {
    id: ${JSON.stringify(layaPack.id)},
    license: ${JSON.stringify(layaPack.license)},
    minAvailMb: ${layaPack.minAvailMb},
    minTotalRamMb: ${layaPack.minTotalRamMb},
    maxLen: ${layaPack.maxLen},
    headMaxLen: ${layaPack.headMaxLen},
    originalUrl: ${JSON.stringify(layaPack.originalUrl)},
    files: [
${layaFiles},
    ],
  },
]
`
  const layaKtFiles = layaPack.files
    .map(
      (file) => `                LayaPackManifest.FileEntry(
                    path = ${ktString(file.path)},
                    role = ${ktString(file.role)},
                    sha256 = ${ktString(file.sha256)},
                    sizeBytes = ${kotlinLong(file.sizeBytes)},
                )`,
    )
    .join(',\n')
  const layaKt = `package app.sepzok.runtime.laya

/** Generated from the laya engine plugin. Do not edit. */
internal object LayaPackManifestGenerated {
    const val MIN_TOTAL_RAM_MB = ${kotlinLong(layaPack.minTotalRamMb)}
    const val MIN_AVAIL_MB = ${kotlinLong(layaPack.minAvailMb)}

    val ENTRIES: List<LayaPackManifest.Entry> = listOf(
        LayaPackManifest.Entry(
            id = ${ktString(layaPack.id)},
            minAvailMb = MIN_AVAIL_MB,
            minTotalRamMb = MIN_TOTAL_RAM_MB,
            maxLen = ${layaPack.maxLen},
            headMaxLen = ${layaPack.headMaxLen},
            files = listOf(
${layaKtFiles},
            ),
        ),
    )
}
`
  const asrPacks = orderedSpeechPacks(docs.speech.packs, 'asr')
  const imeKt = `package app.sepzok.plugin.compositioninput

/** Generated from the speech pack catalog. Do not edit. */
internal object SpeechImePackList {
    val IDS: List<String> = listOf(
${asrPacks.map((pack) => `        ${ktString(pack.id)},`).join('\n')}
    )
}
`
  const guestAsr = asrPacks[0]
  const guestTts = orderedSpeechPacks(docs.speech.packs, 'tts')[0]
  const speechEngine = loadSpeechEngineManifest(root)
  const guestMjs = `/** Generated from the speech pack catalog and engine.json. Do not edit. */
export const GUEST_SPEECH_ENGINE = {
  packId: ${JSON.stringify(speechEngine.wasm.packId)},
  file: ${JSON.stringify(speechEngine.wasm.file)},
  version: ${JSON.stringify(speechEngine.wasm.version)},
  bytes: ${speechEngine.wasm.bytes},
  sha256: ${JSON.stringify(speechEngine.wasm.sha256)},
}

export const GUEST_SPEECH_GLUE = ${JSON.stringify(speechEngine.wasm.glue, null, 2)}

export const GUEST_SPEECH_ASR = {
  id: ${JSON.stringify(guestAsr.id)},
  file: ${JSON.stringify(guestAsr.fileName)},
  bytes: ${guestAsr.sizeBytes},
  sha256: ${JSON.stringify(guestAsr.sha256)},
  files: ${JSON.stringify(guestNativeFiles(guestAsr))},
}

export const GUEST_SPEECH_TTS = {
  id: ${JSON.stringify(guestTts.id)},
  file: ${JSON.stringify(guestTts.fileName)},
  bytes: ${guestTts.sizeBytes},
  sha256: ${JSON.stringify(guestTts.sha256)},
  files: ${JSON.stringify(guestNativeFiles(guestTts))},
}
`
  return {
    [SPEECH_TS]: speechTs,
    [SPEECH_KERNEL_TS]: speechTs,
    [LAYA_TS]: layaTs,
    [SPEECH_KT]: speechKt,
    [LAYA_KT]: layaKt,
    [IME_SPEECH_KT]: imeKt,
    [GUEST_SPEECH_MJS]: guestMjs,
  }
}

export function mirrorSpeechPackCatalogAbsent(root = openRoot) {
  writeFileSync(
    join(root, SPEECH_KERNEL_ABSENT_TS),
    readFileSync(join(root, SPEECH_PLUGIN_ABSENT_TS), 'utf8'),
  )
}

function guestNativeFiles(pack) {
  return (pack.nativeFiles || []).map((file) => ({ role: file.role, names: file.names }))
}

function orderedSpeechPacks(packs, kind) {
  const rows = packs.filter((pack) => pack.kind === kind)
  const ordered = [...rows.filter((pack) => pack.firstSlice), ...rows.filter((pack) => !pack.firstSlice)]
  if (!ordered[0]?.firstSlice) throw new Error(`speech ${kind} first slice is missing`)
  return ordered
}

const NATIVE_LLM_ENGINE_JSON = 'plugins/ondevice-engine-needle/needle-packs.json'
const NATIVE_LLM_ENGINE_TS = 'src/lib/llm/ondevice/nativeEnginePacks.generated.ts'
const NATIVE_LLM_MODEL_ROLES = ['tool']

/**
 * Native LLM engine packs contributed by engine plugins (beyond the built-in llama engine).
 * The kernel reads only the generated rows; it never names a plugin's engine.
 */
export function loadNativeLlmEngines(root = openRoot) {
  const doc = readJson(root, NATIVE_LLM_ENGINE_JSON)
  if (!Array.isArray(doc.nativeLlmEngines)) throw new Error('nativeLlmEngines must be an array')
  const seen = new Set()
  for (const row of doc.nativeLlmEngines) {
    if (typeof row.packId !== 'string' || !row.packId) throw new Error('native llm engine needs packId')
    if (seen.has(row.packId)) throw new Error(`${row.packId} listed twice`)
    seen.add(row.packId)
    if (typeof row.titleKey !== 'string' || !row.titleKey) throw new Error(`${row.packId} needs titleKey`)
    if (row.modelRole != null && !NATIVE_LLM_MODEL_ROLES.includes(row.modelRole)) {
      throw new Error(`${row.packId} modelRole must be one of ${NATIVE_LLM_MODEL_ROLES.join(', ')}`)
    }
    if (typeof row.version !== 'string' || !row.version) throw new Error(`${row.packId} needs version`)
    if (typeof row.archive !== 'string' || !row.archive) throw new Error(`${row.packId} needs archive`)
    if (!Number.isInteger(row.bytes) || row.bytes <= 0) throw new Error(`${row.packId} bytes must be a positive integer`)
    assertSha(row.packId, row.archive, row.sha256)
    if (!Number.isInteger(row.minAvailMb) || row.minAvailMb <= 0) {
      throw new Error(`${row.packId} minAvailMb must be a positive integer`)
    }
  }
  if (rejectedOfficialHost(JSON.stringify(doc))) {
    throw new Error('native llm engine plugin must not name an official host')
  }
  return doc
}

export function renderNativeLlmEngines(doc) {
  const rows = doc.nativeLlmEngines
    .map(
      (row) => `  {
    packId: ${JSON.stringify(row.packId)},
    titleKey: ${JSON.stringify(row.titleKey)},
    modelRole: ${row.modelRole == null ? 'null' : JSON.stringify(row.modelRole)},
    version: ${JSON.stringify(row.version)},
    archive: ${JSON.stringify(row.archive)},
    bytes: ${row.bytes},
    sha256: ${JSON.stringify(row.sha256)},
    minAvailMb: ${row.minAvailMb},
  }`,
    )
    .join(',\n')
  return `/** Generated from the on-device engine plugins (${NATIVE_LLM_ENGINE_JSON}). Do not edit. */
export type NativeLlmEngineDataRow = {
  packId: string
  titleKey: string
  modelRole: ${NATIVE_LLM_MODEL_ROLES.map((r) => `'${r}'`).join(' | ')} | null
  version: string
  archive: string
  bytes: number
  sha256: string
  minAvailMb: number
}

export const NATIVE_LLM_ENGINE_ROWS: readonly NativeLlmEngineDataRow[] = [
${rows},
]
`
}

export function ondevicePackCatalogErrors(root = openRoot) {
  /** @type {string[]} */
  const errors = []
  let docs
  try {
    docs = loadOnDevicePackDocs(root)
  } catch (err) {
    return [err instanceof Error ? err.message : String(err)]
  }
  const rendered = renderOnDevicePackFiles(docs)
  for (const [rel, text] of Object.entries(rendered)) {
    const path = join(root, rel)
    const now = existsSync(path) ? readFileSync(path, 'utf8') : ''
    if (now !== text) errors.push(`${rel} drifted from engine pack plugins`)
  }
  const shas = [
    ...docs.image.packs.map((pack) => pack.sha256),
    ...docs.ocr.packs.flatMap((pack) => pack.files.map((file) => file.sha256)),
    ...docs.detect.packs.flatMap((pack) => pack.files.map((file) => file.sha256)),
  ]
  const handwritten = [
    'src/lib/image/ondevice/catalog.ts',
    'src/lib/ocr/ondevice/packs.ts',
    'src/lib/detect/ondevice/packs.ts',
    'plugins/ondevice-engine-sdcpp/android/src/main/kotlin/app/sepzok/runtime/image/ImageModelManifest.kt',
    'plugins/ondevice-engine-ort/android/src/main/kotlin/app/sepzok/runtime/ocr/OcrPackManifest.kt',
    'plugins/ondevice-engine-ort/android/src/main/kotlin/app/sepzok/runtime/detect/DetectPackManifest.kt',
    'src/lib/capability/modules/official.ts',
  ]
  for (const rel of handwritten) {
    const text = existsSync(join(root, rel)) ? readFileSync(join(root, rel), 'utf8') : ''
    for (const sha of shas) {
      if (text.includes(sha)) errors.push(`${rel} still hardcodes a pack sha`)
    }
  }
  const official = existsSync(join(root, 'src/lib/capability/modules/official.ts'))
    ? readFileSync(join(root, 'src/lib/capability/modules/official.ts'), 'utf8')
    : ''
  for (const id of ['ocr-ondevice-zh', 'detect-ondevice-face', 'detect-ondevice-object']) {
    if (official.includes(id)) errors.push(`official.ts still names ${id}`)
  }
  let extra
  try {
    extra = loadSpeechAndLaya(root)
  } catch (err) {
    errors.push(err instanceof Error ? err.message : String(err))
    return errors
  }
  const extraRendered = renderSpeechAndLaya(extra, root)
  for (const [rel, text] of Object.entries(extraRendered)) {
    const path = join(root, rel)
    const now = existsSync(path) ? readFileSync(path, 'utf8') : ''
    if (now !== text) errors.push(`${rel} drifted from engine pack plugins`)
  }
  const kernelAbsentPath = join(root, SPEECH_KERNEL_ABSENT_TS)
  const pluginAbsentPath = join(root, SPEECH_PLUGIN_ABSENT_TS)
  if (existsSync(kernelAbsentPath) && existsSync(pluginAbsentPath)) {
    const kernelAbsent = readFileSync(kernelAbsentPath, 'utf8')
    const pluginAbsent = readFileSync(pluginAbsentPath, 'utf8')
    if (kernelAbsent !== pluginAbsent) {
      errors.push(`${SPEECH_KERNEL_ABSENT_TS} drifted from ${SPEECH_PLUGIN_ABSENT_TS}`)
    }
  }
  try {
    const nativeText = renderNativeLlmEngines(loadNativeLlmEngines(root))
    const nativePath = join(root, NATIVE_LLM_ENGINE_TS)
    const nativeNow = existsSync(nativePath) ? readFileSync(nativePath, 'utf8') : ''
    if (nativeNow !== nativeText) errors.push(`${NATIVE_LLM_ENGINE_TS} drifted from engine pack plugins`)
  } catch (err) {
    errors.push(err instanceof Error ? err.message : String(err))
  }
  const extraShas = [
    ...extra.speech.packs.map((pack) => pack.sha256),
    ...extra.laya.packs.flatMap((pack) => pack.files.map((file) => file.sha256)),
  ]
  const extraHandwritten = [
    'plugins/ondevice-engine-sherpa/web/ondevice/packs.ts',
    'plugins/ondevice-engine-laya/web/engine.ts',
    'plugins/ondevice-engine-sherpa/android/src/main/kotlin/app/sepzok/runtime/speech/SpeechPackManifest.kt',
    'plugins/ondevice-engine-laya/android/src/main/kotlin/app/sepzok/runtime/laya/LayaPackManifest.kt',
  ]
  for (const rel of extraHandwritten) {
    const text = existsSync(join(root, rel)) ? readFileSync(join(root, rel), 'utf8') : ''
    for (const sha of extraShas) {
      if (text.includes(sha)) errors.push(`${rel} still hardcodes a pack sha`)
    }
  }
  return errors
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]
if (isMain) {
  const rendered = {
    ...renderOnDevicePackFiles(loadOnDevicePackDocs(openRoot)),
    ...renderSpeechAndLaya(loadSpeechAndLaya(openRoot)),
    [NATIVE_LLM_ENGINE_TS]: renderNativeLlmEngines(loadNativeLlmEngines(openRoot)),
  }
  for (const [rel, text] of Object.entries(rendered)) {
    writeFileSync(join(openRoot, rel), text)
  }
  mirrorSpeechPackCatalogAbsent(openRoot)
  console.log(`ondevice packs: ${Object.keys(rendered).length} generated files`)
}
