/** Runtime-downloadable speech native engine (arm64). Values: engineManifest.generated.ts. */
import { canUseBrowserSpeechInfer } from './browserCapable.ts'
import { pocketHostedSpeechPackUrl } from './hosted.ts'
import {
  SPEECH_ENGINE_ARCHIVE,
  SPEECH_ENGINE_BYTES,
  SPEECH_ENGINE_MIN_AVAIL_MB,
  SPEECH_ENGINE_PACK_ID,
  SPEECH_ENGINE_SHA256,
  SPEECH_ENGINE_VERSION,
  SPEECH_ENGINE_WASM_BYTES,
  SPEECH_ENGINE_WASM_FILE,
  SPEECH_ENGINE_WASM_PACK_ID,
  SPEECH_ENGINE_WASM_ROOT,
  SPEECH_ENGINE_WASM_SHA256,
  SPEECH_ENGINE_WASM_VERSION,
} from '../engineManifest.ts'

export {
  SPEECH_ENGINE_ARCHIVE,
  SPEECH_ENGINE_BYTES,
  SPEECH_ENGINE_MIN_AVAIL_MB,
  SPEECH_ENGINE_PACK_ID,
  SPEECH_ENGINE_SHA256,
  SPEECH_ENGINE_VERSION,
  SPEECH_ENGINE_WASM_BYTES,
  SPEECH_ENGINE_WASM_FILE,
  SPEECH_ENGINE_WASM_PACK_ID,
  SPEECH_ENGINE_WASM_SHA256,
  SPEECH_ENGINE_WASM_VERSION,
}

export const SPEECH_ENGINE_URL = pocketHostedSpeechPackUrl(
  SPEECH_ENGINE_PACK_ID,
  SPEECH_ENGINE_ARCHIVE,
)

export const SPEECH_ENGINE_WASM_URL = pocketHostedSpeechPackUrl(
  SPEECH_ENGINE_WASM_PACK_ID,
  SPEECH_ENGINE_WASM_FILE,
)
export const SPEECH_ENGINE_WASM_LOCAL_URL = `${SPEECH_ENGINE_WASM_ROOT}/${SPEECH_ENGINE_WASM_FILE}`

export function activeSpeechEngineBytes(): number {
  return canUseBrowserSpeechInfer() ? SPEECH_ENGINE_WASM_BYTES : SPEECH_ENGINE_BYTES
}

/** Built from the speech engine archive in-repo; no upstream tarball. */
export const SPEECH_ENGINE_SOURCE_URLS = {
  pocket: SPEECH_ENGINE_URL,
  original: '',
} as const

export type SpeechEngineStatus = {
  linked: boolean
  installed: boolean
  version: string
  abi: string
  available: boolean
  bytes: number
}

export function formatSpeechEngineMb(bytes = activeSpeechEngineBytes()): number {
  return Math.max(1, Math.round(bytes / (1024 * 1024)))
}
