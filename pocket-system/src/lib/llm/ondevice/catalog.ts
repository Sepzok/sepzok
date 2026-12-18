import type { ModelCategoryId } from '../modelCategories.ts'
import type { OnDeviceModelFamilyId } from './families.ts'
import { type OnDeviceModelId } from './ids.ts'
import { dropBlockedOfficialUrls } from '../../cloud/officialNetwork.ts'
import {
  modelScopeResolveUrl,
  ONDEVICE_MODEL_HOST_BASE,
  pocketHostedOnDeviceModelUrl,
} from './hosted.ts'
import { isAllowedOnDeviceModelUrl } from './hosts.ts'
import {
  ONDEVICE_MODEL_ROWS,
  type OnDeviceContextStep,
  type OnDeviceModelRow,
} from './catalog.generated.ts'

export type OnDevicePackLayout = 'single' | 'files'

export type OnDevicePackFileRole = 'llm' | 'mmproj'

export type OnDevicePackFile = {
  path: string
  role: OnDevicePackFileRole
  sha256: string
  sizeBytes: number
}

export type OnDevicePromptFamily =
  | 'qwen35_chatml'
  | 'gemma3_turn'
  | 'action_tools'
  | 'minicpm5_chatml'

export type OnDevicePackSource = 'download' | 'bundled'

/** text = llama.cpp text path; vision = needs mmproj + mtmd (download may work before inference). */
export type OnDeviceInferenceKind = 'text' | 'vision'

/** Answer-capability tier for built-in SLMs (not raw parameter counts). */
export type OnDeviceCapabilityTier = 'fast' | 'standard' | 'high'

export type OnDeviceModelUrls = {
  pocket: string
  cnMirror: string
  overseas?: string
}

export type OnDeviceModelEntry = {
  id: OnDeviceModelId
  familyId: OnDeviceModelFamilyId
  titleKey: string
  summaryKey: string
  packLayout: OnDevicePackLayout
  /** Primary llm filename (single layout, or llm role in files layout). */
  fileName: string
  /** Multi-file VL packs: llm + mmproj. */
  files?: OnDevicePackFile[]
  modelScopeId: string
  /** Total bytes (all pack files). */
  sizeBytes: number
  /** Single-file sha256; for files layout use per-file sha256. */
  sha256: string
  minTotalRamMb: number
  license: string
  urls: OnDeviceModelUrls
  capabilities: ModelCategoryId[]
  inferenceKind: OnDeviceInferenceKind
  promptFamily: OnDevicePromptFamily
  /** Fast / Standard / High for chat SLMs. Tool-only packs omit this. */
  capabilityTier?: OnDeviceCapabilityTier
  packSource?: OnDevicePackSource
  /** Sepzok hosting only (no ModelScope). */
  skipCnMirror?: boolean
  kvPerTokenKb?: number
  context?: OnDeviceContextStep[]
}

function vlPack(opts: {
  id: OnDeviceModelId
  familyId: OnDeviceModelFamilyId
  titleKey: string
  summaryKey: string
  llmFile: string
  mmprojFile: string
  modelScopeId: string
  llmBytes: number
  llmSha256: string
  mmprojBytes: number
  mmprojSha256: string
  minTotalRamMb: number
  license: string
  promptFamily: OnDevicePromptFamily
  capabilityTier: OnDeviceCapabilityTier
  /** Skip CloudBase hosting; China download is ModelScope only. */
  skipPocketHost?: boolean
  /** Sepzok hosting only (no ModelScope). */
  skipCnMirror?: boolean
  /** Appear in Studio / text slot (programming LLM). */
  studioEligible?: boolean
}): OnDeviceModelEntry {
  const files: OnDevicePackFile[] = [
    {
      path: opts.llmFile,
      role: 'llm',
      sha256: opts.llmSha256,
      sizeBytes: opts.llmBytes,
    },
    {
      path: opts.mmprojFile,
      role: 'mmproj',
      sha256: opts.mmprojSha256,
      sizeBytes: opts.mmprojBytes,
    },
  ]
  return {
    id: opts.id,
    familyId: opts.familyId,
    titleKey: opts.titleKey,
    summaryKey: opts.summaryKey,
    packLayout: 'files',
    fileName: opts.llmFile,
    files,
    modelScopeId: opts.modelScopeId,
    sizeBytes: opts.llmBytes + opts.mmprojBytes,
    sha256: opts.llmSha256,
    minTotalRamMb: opts.minTotalRamMb,
    license: opts.license,
    capabilities: opts.studioEligible
      ? ['slm', 'llm', 'tool_use', 'visual_understanding']
      : ['slm', 'visual_understanding'],
    inferenceKind: 'vision',
    promptFamily: opts.promptFamily,
    capabilityTier: opts.capabilityTier,
    urls: {
      pocket: opts.skipPocketHost
        ? ''
        : pocketHostedOnDeviceModelUrl(opts.id, opts.llmFile),
      cnMirror: modelScopeResolveUrl(opts.modelScopeId, opts.llmFile),
    },
  }
}

function textPack(opts: {
  id: OnDeviceModelId
  familyId: OnDeviceModelFamilyId
  titleKey: string
  summaryKey: string
  llmFile: string
  modelScopeId: string
  llmBytes: number
  llmSha256: string
  minTotalRamMb: number
  license: string
  promptFamily: OnDevicePromptFamily
  capabilityTier: OnDeviceCapabilityTier
  skipPocketHost?: boolean
  studioEligible?: boolean
}): OnDeviceModelEntry {
  return {
    id: opts.id,
    familyId: opts.familyId,
    titleKey: opts.titleKey,
    summaryKey: opts.summaryKey,
    packLayout: 'single',
    fileName: opts.llmFile,
    modelScopeId: opts.modelScopeId,
    sizeBytes: opts.llmBytes,
    sha256: opts.llmSha256,
    minTotalRamMb: opts.minTotalRamMb,
    license: opts.license,
    capabilities: opts.studioEligible
      ? ['slm', 'llm', 'tool_use']
      : ['slm'],
    inferenceKind: 'text',
    promptFamily: opts.promptFamily,
    capabilityTier: opts.capabilityTier,
    urls: {
      pocket: opts.skipPocketHost
        ? ''
        : pocketHostedOnDeviceModelUrl(opts.id, opts.llmFile),
      cnMirror: modelScopeResolveUrl(opts.modelScopeId, opts.llmFile),
    },
  }
}

function toolPack(opts: {
  id: OnDeviceModelId
  familyId: OnDeviceModelFamilyId
  titleKey: string
  summaryKey: string
  llmFile: string
  llmBytes: number
  llmSha256: string
  minTotalRamMb: number
  license: string
  promptFamily: OnDevicePromptFamily
}): OnDeviceModelEntry {
  return {
    id: opts.id,
    familyId: opts.familyId,
    titleKey: opts.titleKey,
    summaryKey: opts.summaryKey,
    packLayout: 'single',
    fileName: opts.llmFile,
    modelScopeId: '',
    sizeBytes: opts.llmBytes,
    sha256: opts.llmSha256,
    minTotalRamMb: opts.minTotalRamMb,
    license: opts.license,
    capabilities: ['tool_use'],
    inferenceKind: 'text',
    promptFamily: opts.promptFamily,
    skipCnMirror: true,
    urls: {
      pocket: pocketHostedOnDeviceModelUrl(opts.id, opts.llmFile),
      cnMirror: '',
    },
  }
}

function llmFile(row: OnDeviceModelRow) {
  const file = row.files.find((item) => item.role === 'llm')
  if (!file) throw new Error(`ondevice model ${row.id} has no llm file`)
  return file
}

function entryFromRow(row: OnDeviceModelRow): OnDeviceModelEntry {
  const llm = llmFile(row)
  const gates = { kvPerTokenKb: row.kvPerTokenKb, context: row.context }
  if (row.kind === 'tool') {
    return {
      ...toolPack({
      id: row.id as OnDeviceModelId,
      familyId: row.familyId as OnDeviceModelFamilyId,
      titleKey: row.titleKey,
      summaryKey: row.summaryKey,
      llmFile: llm.path,
      llmBytes: llm.sizeBytes,
      llmSha256: llm.sha256,
      minTotalRamMb: row.minTotalRamMb,
      license: row.license,
      promptFamily: row.promptFamily as OnDevicePromptFamily,
    }),
      ...gates,
    }
  }
  if (row.kind === 'vision') {
    const mmproj = row.files.find((item) => item.role === 'mmproj')
    if (!mmproj) throw new Error(`ondevice model ${row.id} has no mmproj file`)
    return {
      ...vlPack({
      id: row.id as OnDeviceModelId,
      familyId: row.familyId as OnDeviceModelFamilyId,
      titleKey: row.titleKey,
      summaryKey: row.summaryKey,
      llmFile: llm.path,
      mmprojFile: mmproj.path,
      modelScopeId: row.modelScopeId,
      llmBytes: llm.sizeBytes,
      llmSha256: llm.sha256,
      mmprojBytes: mmproj.sizeBytes,
      mmprojSha256: mmproj.sha256,
      minTotalRamMb: row.minTotalRamMb,
      license: row.license,
      promptFamily: row.promptFamily as OnDevicePromptFamily,
      capabilityTier: row.capabilityTier as OnDeviceCapabilityTier,
      skipPocketHost: row.skipPocketHost,
      studioEligible: row.studioEligible,
    }),
      ...gates,
    }
  }
  return {
    ...textPack({
    id: row.id as OnDeviceModelId,
    familyId: row.familyId as OnDeviceModelFamilyId,
    titleKey: row.titleKey,
    summaryKey: row.summaryKey,
    llmFile: llm.path,
    modelScopeId: row.modelScopeId,
    llmBytes: llm.sizeBytes,
    llmSha256: llm.sha256,
    minTotalRamMb: row.minTotalRamMb,
    license: row.license,
    promptFamily: row.promptFamily as OnDevicePromptFamily,
    capabilityTier: row.capabilityTier as OnDeviceCapabilityTier,
    skipPocketHost: row.skipPocketHost,
    studioEligible: row.studioEligible,
  }),
    ...gates,
  }
}

/** Catalog rows come from the model family plugins. Android reads the same rows. */
export const ONDEVICE_MODELS: OnDeviceModelEntry[] = ONDEVICE_MODEL_ROWS.map(entryFromRow)

export function getOnDeviceModel(id: string): OnDeviceModelEntry | undefined {
  return ONDEVICE_MODELS.find((m) => m.id === id)
}

export function packFiles(entry: OnDeviceModelEntry): OnDevicePackFile[] {
  if (entry.packLayout === 'files' && entry.files?.length) {
    return entry.files
  }
  return [
    {
      path: entry.fileName,
      role: 'llm',
      sha256: entry.sha256,
      sizeBytes: entry.sizeBytes,
    },
  ]
}

export function llmFileName(entry: OnDeviceModelEntry): string {
  return (
    packFiles(entry).find((f) => f.role === 'llm')?.path || entry.fileName
  )
}

export function modelScopeUrlForPackFile(
  entry: OnDeviceModelEntry,
  file: OnDevicePackFile,
): string {
  return modelScopeResolveUrl(entry.modelScopeId, file.path)
}

export function pocketUrlForPackFile(
  entry: OnDeviceModelEntry,
  file: OnDevicePackFile,
): string {
  if (!entry.urls.pocket.trim()) return ''
  return pocketHostedOnDeviceModelUrl(entry.id, file.path)
}

export function downloadUrlsForOnDeviceModel(modelId: string): string[] {
  const entry = getOnDeviceModel(modelId)
  if (!entry) return []
  const llm = packFiles(entry).find((file) => file.role === 'llm')
  if (!llm) return []
  return downloadUrlsForPackFile(entry, llm)
}

export function downloadUrlsForPackFile(
  entry: OnDeviceModelEntry,
  file: OnDevicePackFile,
): string[] {
  if (isBundledOnDeviceModel(entry.id)) return []
  return dropBlockedOfficialUrls(
    [pocketUrlForPackFile(entry, file), modelScopeUrlForPackFile(entry, file)].filter(
      (u) => u.trim(),
    ),
  )
}

export function isBundledOnDeviceModel(modelId: string): boolean {
  return getOnDeviceModel(modelId)?.packSource === 'bundled'
}

/** Chat / SLM slot. Tool-only packs are excluded. */
export function isChatOnDeviceModel(modelId: string): boolean {
  const entry = getOnDeviceModel(modelId)
  return Boolean(entry?.capabilityTier && entry.capabilities.includes('slm'))
}

/** Catalog tool packs that must not occupy the chat / SLM slot. */
export function isToolOnlyOnDeviceModel(modelId: string): boolean {
  return Boolean(getOnDeviceModel(modelId) && !isChatOnDeviceModel(modelId))
}

export function isStudioOnDeviceModel(modelId: string): boolean {
  return Boolean(getOnDeviceModel(modelId)?.capabilities.includes('llm'))
}

/** @deprecated use downloadUrlsForPackFile */
export function onDeviceDownloadUrls(entry: OnDeviceModelEntry): string[] {
  return downloadUrlsForPackFile(entry, packFiles(entry)[0]!)
}

export function resolveOnDeviceModelSourceUrls(entry: OnDeviceModelEntry): {
  pocket: string
  original: string
} {
  const llm = packFiles(entry).find((f) => f.role === 'llm') || packFiles(entry)[0]!
  return {
    pocket: pocketUrlForPackFile(entry, llm),
    original: modelScopeUrlForPackFile(entry, llm),
  }
}

export function isCatalogEntryDownloadReady(entry: OnDeviceModelEntry): boolean {
  return !packFiles(entry).some((f) => /^0+$/.test(f.sha256))
}

export function modelsByFamily(
  models: OnDeviceModelEntry[] = ONDEVICE_MODELS,
): Map<OnDeviceModelFamilyId, OnDeviceModelEntry[]> {
  const map = new Map<OnDeviceModelFamilyId, OnDeviceModelEntry[]>()
  for (const m of models) {
    const list = map.get(m.familyId) || []
    list.push(m)
    map.set(m.familyId, list)
  }
  return map
}

export function isMinicpmOnDeviceModel(modelId: string): boolean {
  return ONDEVICE_MODEL_ROWS.some((row) => row.id === modelId && row.shortContext === true)
}

export function shortContextOnDeviceModelId(): string {
  const rows = ONDEVICE_MODEL_ROWS.filter((row) => row.shortContext === true)
  if (rows.length !== 1) return ''
  return rows[0]!.id
}

export function assertOnDeviceCatalogSafe(): void {
  for (const entry of ONDEVICE_MODELS) {
    const files = packFiles(entry)
    for (const file of files) {
      if (!file.sha256.trim() || file.sha256.length !== 64) {
        throw new Error(`ondevice catalog ${entry.id}: missing sha256 for ${file.path}`)
      }
    }
    if (entry.packSource === 'bundled') {
      if (entry.urls.pocket.trim() || entry.urls.cnMirror.trim() || entry.urls.overseas) {
        throw new Error(`ondevice catalog ${entry.id}: bundled pack must not list download URLs`)
      }
      continue
    }
    if (!entry.urls.pocket.trim() && !entry.urls.cnMirror.trim()) {
      if (!(entry.skipCnMirror && !ONDEVICE_MODEL_HOST_BASE.trim())) {
        throw new Error(`ondevice catalog ${entry.id}: missing China URLs`)
      }
    }
    if (!entry.skipCnMirror && !entry.urls.cnMirror.trim()) {
      throw new Error(`ondevice catalog ${entry.id}: missing China URL`)
    }
    if (entry.skipCnMirror && !entry.urls.pocket.trim() && ONDEVICE_MODEL_HOST_BASE.trim()) {
      throw new Error(`ondevice catalog ${entry.id}: pocket-only pack missing hosted URL`)
    }
    if (entry.skipCnMirror && entry.urls.cnMirror.trim()) {
      throw new Error(`ondevice catalog ${entry.id}: pocket-only pack must not list a mirror URL`)
    }
    for (const file of files) {
      for (const url of downloadUrlsForPackFile(entry, file)) {
        if (!isAllowedOnDeviceModelUrl(url)) {
          throw new Error(`ondevice catalog ${entry.id}: host not allowed for ${file.path}`)
        }
      }
    }
    if (entry.urls.overseas && !isAllowedOnDeviceModelUrl(entry.urls.overseas)) {
      throw new Error(`ondevice catalog ${entry.id}: overseas host not allowed`)
    }
  }
}

export function formatOnDeviceModelMb(bytes: number): number {
  return Math.max(1, Math.round(bytes / (1024 * 1024)))
}

/** Page-studio on-device gen cap. 16GB/4096 n_ctx can finish a write_file; 2048 cannot. */
export function onDevicePageOutputCap(nCtx: number): number {
  return nCtx >= 4096 ? 1536 : 768
}

/** MiniCPM standalone HTML write — longer than the Qwen page.data.json fill. */
export function onDeviceMinicpmOutputCap(nCtx: number): number {
  if (nCtx >= 4096) return 2048
  if (nCtx <= 0) return 256
  return Math.min(768, Math.max(128, Math.floor(nCtx / 2)))
}

function matchContext(totalRamMb: number, steps: OnDeviceContextStep[]): number {
  for (const step of steps) {
    const minOk = step.minTotalRamMb == null || totalRamMb >= step.minTotalRamMb
    const maxOk = step.maxTotalRamMb == null || totalRamMb <= step.maxTotalRamMb
    if (minOk && maxOk) return step.nCtx
  }
  return steps[steps.length - 1]!.nCtx
}

export function nCtxForDevice(totalRamMb: number, modelId: string): number {
  const steps = getOnDeviceModel(modelId)?.context
  if (steps && steps.length > 0) return matchContext(totalRamMb, steps)
  const slot = ONDEVICE_MODEL_ROWS.find((row) => row.userSlotContext === true)
  if (slot && slot.context.length > 0) return matchContext(totalRamMb, slot.context)
  throw new Error('还没有对话引擎')
}

/** Runtime leftover after mmap'd weights + KV. Download keeps a larger reserve. */
export const ONDEVICE_LOAD_RUNTIME_MB = 120
export const ONDEVICE_DOWNLOAD_RUNTIME_MB = 400
export const ONDEVICE_MAX_N_BATCH = 512

export function onDeviceNBatch(nCtx: number): number {
  return Math.min(Math.max(1, nCtx), ONDEVICE_MAX_N_BATCH)
}

export function onDeviceLoadNeedMb(
  nCtx: number,
  modelId: string,
  sizeBytes: number,
): number {
  return (
    Math.max(1, Math.floor(sizeBytes / (1024 * 1024))) +
    estimateKvCacheMb(nCtx, modelId) +
    ONDEVICE_LOAD_RUNTIME_MB
  )
}

export function onDeviceLoadGateReason(
  totalRamMb: number,
  availRamMb: number,
  modelId: string,
): 'low_ram' | 'low_avail' | 'unknown_model' | null {
  const entry = getOnDeviceModel(modelId)
  if (!entry) return 'unknown_model'
  if (totalRamMb > 0 && totalRamMb < entry.minTotalRamMb) return 'low_ram'
  const nCtx = nCtxForDevice(totalRamMb, modelId)
  const need = onDeviceLoadNeedMb(nCtx, modelId, entry.sizeBytes)
  if (availRamMb > 0 && availRamMb < need) return 'low_avail'
  return null
}

export function estimateKvCacheMb(nCtx: number, modelId: string): number {
  const listed = getOnDeviceModel(modelId)?.kvPerTokenKb
  const perTokenKb = listed ?? 3
  return Math.max(32, Math.ceil((nCtx * perTokenKb) / 1024))
}

export function modelHasVision(entry: OnDeviceModelEntry | undefined): boolean {
  return Boolean(entry?.capabilities.includes('visual_understanding'))
}
