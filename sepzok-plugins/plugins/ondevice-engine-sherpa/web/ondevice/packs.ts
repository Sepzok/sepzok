import { type OnDeviceSpeechPluginId } from '../../../../src/lib/speech/ondevice/ids.ts'
import { SPEECH_PACK_ROWS } from '../packs.generated.ts'
import { soleRowWhenCatalogPresent } from '../../../../src/lib/ondevice/catalogPresence.ts'
import { allowOfficialHostUrl } from '../../../../src/lib/cloud/officialNetwork.ts'
import {
  MODELSCOPE_API_BASE,
  MODELSCOPE_RESOLVE_BASE,
  pocketHostedSpeechPackUrl,
  SPEECH_PACK_HOST_BASE,
} from './hosted.ts'

export { MODELSCOPE_API_BASE, MODELSCOPE_RESOLVE_BASE }

export type SpeechPackKind = 'asr' | 'tts'

export type SpeechPackLayout = 'archive' | 'files'

/** 魔搭多文件包内单个文件（无整包 tar 时使用）。 */
export type SpeechPackFile = {
  path: string
  sha256: string
  bytes: number
}

export type SpeechPack = {
  id: OnDeviceSpeechPluginId
  kind: SpeechPackKind
  packLayout: SpeechPackLayout
  /** 魔搭 model 路径 owner/name */
  modelScopeId: string
  /** archive：仓库内打包文件名 */
  modelScopeFile?: string
  /** files：须逐文件 resolve/master 下载 */
  modelScopeFiles?: SpeechPackFile[]
  /** archive 整包 SHA-256；files 模式可为空（逐文件校验） */
  sha256: string
  bytes: number
  license: string
  /** 清单声明的唯一下载地址。空字符串表示没有来源。 */
  sourceUrl: string
  inferReady: boolean
  minAvailMb: number
  /** False for the one runtime that does not load the shared speech engine. */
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
  /** 溯源（如 SenseVoice 上游）；实际包可能为 Paraformer 等本机语音格式 */
  upstreamModelScopeId?: string
}

export type SpeechPackSourceUrls = {
  pocket: string
  original: string
}

/** 魔搭 resolve/master 直链。 */
export function modelScopeResolveUrl(modelScopeId: string, fileName: string): string {
  const id = modelScopeId.trim()
  const file = fileName.trim()
  return `${MODELSCOPE_RESOLVE_BASE}/${id}/resolve/master/${encodeURIComponent(file)}`
}

export function modelScopeCatalogUrl(modelScopeId: string): string {
  const id = modelScopeId.trim()
  return id ? `${MODELSCOPE_RESOLVE_BASE}/${id}` : ''
}

/** @deprecated use modelScopeResolveUrl */
export function modelScopePackUrl(modelScopeId: string, fileName: string): string {
  return modelScopeResolveUrl(modelScopeId, fileName)
}

function declaredSpeechPackUrl(id: string, fileName: string, declared: string): string {
  if (declared === 'hosted') return pocketHostedSpeechPackUrl(id, fileName)
  return declared.trim()
}

/** UI：托管地址或上游地址，只填清单声明的那一个。 */
export function resolveSpeechPackSourceUrls(pack: SpeechPack): SpeechPackSourceUrls {
  const url = allowOfficialHostUrl(pack.sourceUrl.trim())
  if (!url) return { pocket: '', original: '' }
  if (pack.packLayout === 'files') {
    const repo = pack.modelScopeId.trim()
    const first = pack.modelScopeFiles?.[0]?.path.trim()
    const original = repo
      ? first
        ? modelScopeResolveUrl(repo, first)
        : modelScopeCatalogUrl(repo)
      : ''
    return { pocket: '', original: original || url }
  }
  const file = pack.modelScopeFile?.trim() || ''
  const hosted = file ? pocketHostedSpeechPackUrl(pack.id, file) : ''
  if (hosted && url === hosted) return { pocket: url, original: '' }
  return { pocket: '', original: url }
}

export const SPEECH_PACKS: SpeechPack[] = SPEECH_PACK_ROWS.map((row) => {
  const id = row.id as OnDeviceSpeechPluginId
  return {
    id,
    kind: row.kind,
    packLayout: 'archive',
    modelScopeId: '',
    modelScopeFile: row.fileName,
    sha256: row.sha256,
    bytes: row.sizeBytes,
    license: row.license,
    sourceUrl: declaredSpeechPackUrl(id, row.fileName, row.url),
    inferReady: row.inferReady,
    minAvailMb: row.minAvailMb,
    dependsOnSpeechEngine: row.dependsOnSpeechEngine,
    nativeLayout: row.nativeLayout,
    nativeDirs: row.nativeDirs,
    nativeModel: row.nativeModel,
    defaultSpeaker: row.defaultSpeaker,
    emotions: row.emotions,
    speakers: row.speakers,
    nativeFiles: row.nativeFiles,
    ...(row.upstreamModelScopeId
      ? { upstreamModelScopeId: row.upstreamModelScopeId }
      : {}),
  }
})

export function getSpeechPack(id: string): SpeechPack | undefined {
  return SPEECH_PACKS.find((p) => p.id === id)
}

/** The speech pack that is its own runtime, not a shared-engine voice.
 * An empty catalog has none. A catalog with rows has exactly one. */
export function emotionRuntimeFromPacks(
  packs: readonly SpeechPack[],
): SpeechPack | undefined {
  const rows = packs.filter((pack) => pack.dependsOnSpeechEngine === false)
  return soleRowWhenCatalogPresent(packs, rows, 'speech emotion runtime is not unique')
}

export function emotionRuntimePack(): SpeechPack | undefined {
  return emotionRuntimeFromPacks(SPEECH_PACKS)
}

export function isEmotionRuntimePack(id: string | undefined): boolean {
  if (!id) return false
  const pack = getSpeechPack(id)
  return pack?.dependsOnSpeechEngine === false
}

function speechFilesVerified(pack: SpeechPack): boolean {
  const files = pack.modelScopeFiles
  if (!files?.length || !pack.modelScopeId.trim()) return false
  return files.every((f) => f.path.trim() && f.sha256.trim() && f.bytes > 0)
}

function usableSpeechPackUrl(pack: SpeechPack): string {
  const raw = pack.sourceUrl.trim()
  if (!raw || !pack.sha256.trim()) return ''
  return allowOfficialHostUrl(raw)
}

export function isSpeechPackPublished(pack: SpeechPack): boolean {
  if (pack.packLayout === 'files') return speechFilesVerified(pack)
  return Boolean(usableSpeechPackUrl(pack))
}

export function resolveSpeechPackDownloadUrl(
  pack: SpeechPack,
): { url: string } | { unavailable: 'missing_source' } {
  if (pack.packLayout === 'files') {
    if (!speechFilesVerified(pack)) return { unavailable: 'missing_source' }
    const first = pack.modelScopeFiles![0]!
    return { url: modelScopeResolveUrl(pack.modelScopeId, first.path) }
  }
  const url = usableSpeechPackUrl(pack)
  if (!url) return { unavailable: 'missing_source' }
  return { url }
}

export function firstSliceIdFromRows(
  rows: readonly { id: string; kind: string; firstSlice?: boolean }[],
  kind: SpeechPackKind,
): string {
  const matches = rows.filter((row) => row.kind === kind && row.firstSlice)
  return soleRowWhenCatalogPresent(rows, matches, `speech ${kind} first slice is not unique`)?.id ?? ''
}

export function firstSliceSpeechPackId(kind: SpeechPackKind): string {
  return firstSliceIdFromRows(SPEECH_PACK_ROWS, kind)
}

export function isFirstSliceInferPack(id: string): boolean {
  return SPEECH_PACK_ROWS.some((row) => row.id === id && row.firstSlice)
}

export function formatSpeechPackMb(bytes: number): number {
  return Math.max(1, Math.round(bytes / (1024 * 1024)))
}

export { SPEECH_PACK_HOST_BASE }
