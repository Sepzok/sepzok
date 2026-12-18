import { SPEECH_ENGINE_NATIVE_ERROR_MARK } from './engineManifest.generated.ts'

/** Escaped native-library mark from the speech engine declaration. */
export function speechEngineNativeErrorMark(): string {
  return SPEECH_ENGINE_NATIVE_ERROR_MARK.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

/** Native speech engine missing or not loaded. The library name comes from engine.json. */
export function isSpeechEngineNotReadyText(raw: string): boolean {
  return new RegExp(
    `${speechEngineNativeErrorMark()}|尚未链接|engine_missing|engine_not_installed|语音引擎尚未|还没有语音引擎|本机语音引擎尚未就绪`,
    'i',
  ).test(raw)
}
