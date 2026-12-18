/** Runtime-downloadable llama.cpp native engine (arm64). Twin: LlmEngineManifest.kt */
import { pocketHostedLlmPackUrl } from './hosted.ts'

export const LLM_ENGINE_PACK_ID = 'llm-engine-ondevice'
export const LLM_ENGINE_VERSION = 'b9222'
export const LLM_ENGINE_ARCHIVE = 'zaoget-llm-b9222-arm64.tar.bz2'

export const LLM_ENGINE_BYTES = 2_188_533
export const LLM_ENGINE_SHA256 =
  '774cfc01a041d05db7818232a28e39b6257539d5203bb6dde5d205abaf08c207'
export const LLM_ENGINE_MIN_AVAIL_MB = 40

export const LLM_ENGINE_URL = pocketHostedLlmPackUrl(
  LLM_ENGINE_PACK_ID,
  LLM_ENGINE_ARCHIVE,
)

export const LLM_ENGINE_SOURCE_URLS = {
  pocket: LLM_ENGINE_URL,
  original: '',
} as const

export type LlmEngineStatus = {
  linked: boolean
  installed: boolean
  version: string
  abi: string
  available: boolean
  bytes: number
}

export function formatLlmEngineMb(bytes = LLM_ENGINE_BYTES): number {
  return Math.max(1, Math.round(bytes / (1024 * 1024)))
}

export function isLlmEnginePackId(packId: string | undefined): boolean {
  return packId === LLM_ENGINE_PACK_ID
}
