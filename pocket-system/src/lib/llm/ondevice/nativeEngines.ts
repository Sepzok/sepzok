/**
 * Runtime-downloadable native LLM engine packs contributed by engine plugins.
 * Rows come from the generated plugin data; the kernel only knows the generic shape.
 * The built-in llama engine stays in `engine.ts`.
 */
import { LLM_ENGINE_PACK_ID } from './engine.ts'
import { pocketHostedLlmPackUrl } from './hosted.ts'
import {
  NATIVE_LLM_ENGINE_ROWS,
  type NativeLlmEngineDataRow,
} from './nativeEnginePacks.generated.ts'

export type NativeLlmEngineRow = NativeLlmEngineDataRow & {
  url: string
}

export const NATIVE_LLM_ENGINE_PACKS: readonly NativeLlmEngineRow[] = NATIVE_LLM_ENGINE_ROWS.map(
  (row) => ({
    ...row,
    url: pocketHostedLlmPackUrl(row.packId, row.archive),
  }),
)

export const NATIVE_LLM_ENGINE_PACK_IDS: readonly string[] = NATIVE_LLM_ENGINE_PACKS.map(
  (row) => row.packId,
)

export function nativeLlmEnginePack(packId: string | undefined): NativeLlmEngineRow | undefined {
  if (!packId) return undefined
  return NATIVE_LLM_ENGINE_PACKS.find((row) => row.packId === packId)
}

export function isNativeLlmEnginePackId(packId: string | undefined): boolean {
  return nativeLlmEnginePack(packId) !== undefined
}

/** The contributed engine that serves tool-only models, if an installed plugin declares one. */
export function toolLlmEnginePackId(): string | undefined {
  return NATIVE_LLM_ENGINE_PACKS.find((row) => row.modelRole === 'tool')?.packId
}

export function isOnDeviceLlmNativeEnginePackId(packId: string | undefined): boolean {
  return packId === LLM_ENGINE_PACK_ID || isNativeLlmEnginePackId(packId)
}
