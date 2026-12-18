import type { HostPluginCatalogMeta } from '../../../src/lib/capability/hostPluginMeta.ts'

export function ondeviceSpeechPackCatalogMeta(
  kind: 'asr' | 'tts',
  order: number,
): HostPluginCatalogMeta {
  const parentId = kind === 'asr' ? 'speech-asr-facade' : 'speech-tts-facade'
  const dependsOn = kind === 'asr' ? [parentId, 'speech-mic'] : [parentId]
  return {
    groupId: 'speech',
    groupOrder: 40,
    order,
    parentId,
    dependsOn,
    manageMode: 'conditional',
    settingsPage: 'speech',
    tier: 'variant',
  }
}