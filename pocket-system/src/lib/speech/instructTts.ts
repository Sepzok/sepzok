import { isEmotionRuntimePack } from './speechBridge.generated.ts'

/**
 * CosyVoice and everyday on-device TTS must not sit in memory together.
 * Returns the loaded pack to unload, or empty if nothing to do.
 */
export function ttsPackToReleaseOnSwitch(
  nextPluginId: string,
  loadedTtsPackId: string,
): string {
  if (!loadedTtsPackId || loadedTtsPackId === nextPluginId) return ''
  if (isEmotionRuntimePack(loadedTtsPackId)) return loadedTtsPackId
  if (isEmotionRuntimePack(nextPluginId)) return loadedTtsPackId
  return ''
}
