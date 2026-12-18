/** Generated from on-device engine pack manifests — do not edit. */
import { SPEECH_ENGINE_PACK_ID, SPEECH_ENGINE_WASM_PACK_ID } from '../../speech/engineManifest.generated.ts'
import { LLM_ENGINE_PACK_ID } from '../../llm/ondevice/engine.ts'
import { IMAGE_ENGINE_PACK_ID } from '../../image/ondevice/engine.ts'
import { OCR_ENGINE_PACK_ID } from '../../ocr/ondevice/engine.ts'
import { EMOTION_ENGINE_PACK_ID } from '../../speech/speechBridge.generated.ts'
import { NATIVE_LLM_ENGINE_ROWS } from '../../llm/ondevice/nativeEnginePacks.generated.ts'

export const ENGINE_PACK_IDS = [
  SPEECH_ENGINE_PACK_ID,
  SPEECH_ENGINE_WASM_PACK_ID,
  LLM_ENGINE_PACK_ID,
  ...NATIVE_LLM_ENGINE_ROWS.map((row) => row.packId),
  EMOTION_ENGINE_PACK_ID,
  IMAGE_ENGINE_PACK_ID,
  OCR_ENGINE_PACK_ID,
] as const