import { onDeviceLocalToolsEnabled } from '../../../src/lib/distribution/mode.ts'
import { SPEECH_ENGINE_PACK_ID } from './ondevice/engine.ts'
import { SPEECH_PACK_ROWS } from './packs.generated.ts'
import { visibleGenerationPurpose, type HostContribution } from '../../../src/lib/capability/contributions.ts'
import { registerCapabilityModule } from '../../../src/lib/capability/modules/registry.ts'
import { onDeviceEnginesOn, playerBootOn } from '../../../src/lib/capability/query.ts'
import { SpeechEnginePanel } from './speechEnginePanel.tsx'
import { createSpeechModuleItemPanel } from '../../speech-capture/web/speechModuleItemPanel.tsx'
import { hostUnitBundled } from '../../../src/lib/capability/hostPluginBundle.ts'
import {
  canUseOnDeviceSpeechInfer,
  onDeviceRecognizeWav,
  onDeviceSpeak,
} from './ondevice/infer.ts'
import { prepareAsrAudio, withResolvedTtsSpeaker } from './speechInvokePrep.ts'
import { loadSpeechOnDevicePrefs } from './ondevice/prefs.ts'
import type {
  SpeechRecognizeInvokeArgs,
  SpeechSynthesisInvokeArgs,
  SpeechSynthesisResult,
} from '../../speech-capture/web/gatewaySpeechInvoke.ts'
import { sanitizeAsrTranscript } from '../../../src/lib/speech/asrTranscript.ts'
import {
  autoStartOnDeviceSpeechPack,
  noteSpeechPackUsed,
} from './ondevice/autostart.ts'
import {
  registerHostPlugin,
  type HostPluginDefinition,
} from '../../../src/lib/capability/context.ts'
import { HOST_PLUGINS, HOST_SPACES } from '../../../src/lib/capability/hostPlugins.ts'
import { catalogMetaForPluginId } from '../../../src/lib/capability/hostPluginMeta.ts'
import { HOST_SLOTS, registerSlotBackend, unregisterSlotBackend } from '../../../src/lib/capability/slots.ts'
import {
  ttsClipCacheAppIdFromArgs,
  withTtsClipCache,
} from '../../speech-synthesis/web/ttsClipCache.ts'

function speechMeta(id: string) {
  const found = HOST_PLUGINS.find((p) => p.id === id)
  if (!found) throw new Error(`missing HOST_PLUGINS entry: ${id}`)
  return found
}

function packInstalled(packId: string): boolean {
  return loadSpeechOnDevicePrefs().installedPackIds.includes(packId)
}

function emptyAsr(): { text: string; utterances: unknown[] } {
  return { text: '', utterances: [] }
}

async function invokeAsrBackend(
  packId: string,
  args: SpeechRecognizeInvokeArgs,
): Promise<{ text: string; utterances?: unknown[]; asrResourceId?: string }> {
  const gated = await prepareAsrAudio(args.audioBase64 || '', {
    skipPresence: args.skipPresence === true,
  })
  if (gated == null) return emptyAsr()
  await autoStartOnDeviceSpeechPack(packId, 'asr', HOST_SLOTS.speechAsr)
  noteSpeechPackUsed(packId)
  const data = await onDeviceRecognizeWav({
    audioBase64: gated,
    format: args.format,
    sampleRate: args.sampleRate,
  })
  return {
    text: sanitizeAsrTranscript(data.text),
    utterances: [],
    ...(data.deviceName ? { deviceName: data.deviceName } : {}),
  }
}

async function invokeTtsBackendUncached(
  packId: string,
  resolved: SpeechSynthesisInvokeArgs,
): Promise<SpeechSynthesisResult> {
  await autoStartOnDeviceSpeechPack(packId, 'tts', HOST_SLOTS.speechTts)
  noteSpeechPackUsed(packId)
  return onDeviceSpeak({
    text: resolved.text,
    speaker: resolved.speaker,
    emotion: resolved.emotion,
    speed: resolved.speed,
    play: resolved.play === true,
  })
}

async function invokeTtsBackend(
  packId: string,
  args: SpeechSynthesisInvokeArgs,
): Promise<SpeechSynthesisResult> {
  const resolved = withResolvedTtsSpeaker(packId, args)
  return withTtsClipCache({
    appId: ttsClipCacheAppIdFromArgs(args),
    backendId: packId,
    text: resolved.text,
    speaker: resolved.speaker,
    emotion: resolved.emotion,
    style: resolved.style,
    speed: resolved.speed,
    pin: args.pin === true,
    synthesize: () => invokeTtsBackendUncached(packId, resolved),
  })
}

function registerOnDeviceSpeechCapabilityModule(pack: (typeof SPEECH_PACK_ROWS)[number]): void {
  registerCapabilityModule({
    id: pack.id,
    slot: pack.kind,
    titleKey: `settings.speech.pack.${pack.id}.title`,
    install: 'pack',
    packId: pack.id,
    source: 'official',
    ...(pack.dependsOnSpeechEngine
      ? { dependsOnPackIds: [SPEECH_ENGINE_PACK_ID] }
      : {}),
    visible: () =>
      onDeviceEnginesOn() &&
      !playerBootOn() &&
      (pack.kind !== 'tts' || visibleGenerationPurpose('speech_synthesis')),
    settingsPanel: createSpeechModuleItemPanel(pack.id),
  })
}

function registerAsrBackend(
  id: string,
  packId: string,
  contributions?: HostContribution[],
): void {
  if (!hostUnitBundled(id)) return
  const meta = speechMeta(id)
  registerHostPlugin({
    ...meta,
    catalog: catalogMetaForPluginId(id),
    settingsVisible: true,
    contributions,
    slot: { id: HOST_SLOTS.speechAsr, policy: 'facade', role: 'backend' },
    inject: meta.requires.includes(HOST_SPACES.accountSession)
      ? { required: [HOST_SPACES.accountSession] }
      : undefined,
    ready: (input) =>
      canUseOnDeviceSpeechInfer() && input.installedSpeechPackIds.includes(id),
    apply: (ctx) => {
      ctx.provide(meta.space, { id })
      registerSlotBackend({
        pluginId: id,
        slotId: HOST_SLOTS.speechAsr,
        ready: () => canUseOnDeviceSpeechInfer() && packInstalled(id),
        invoke: async (_method, params) =>
          invokeAsrBackend(packId, params as SpeechRecognizeInvokeArgs),
      })
      ctx.effect(() => () => unregisterSlotBackend(id))
    },
  } as HostPluginDefinition)
}

function registerTtsBackend(
  id: string,
  packId: string,
  contributions?: HostContribution[],
): void {
  if (!hostUnitBundled(id)) return
  const meta = speechMeta(id)
  registerHostPlugin({
    ...meta,
    catalog: catalogMetaForPluginId(id),
    settingsVisible: true,
    contributions,
    slot: { id: HOST_SLOTS.speechTts, policy: 'facade', role: 'backend' },
    inject: meta.requires.includes(HOST_SPACES.accountSession)
      ? { required: [HOST_SPACES.accountSession] }
      : undefined,
    ready: (input) =>
      canUseOnDeviceSpeechInfer() && input.installedSpeechPackIds.includes(id),
    apply: (ctx) => {
      ctx.provide(meta.space, { id })
      registerSlotBackend({
        pluginId: id,
        slotId: HOST_SLOTS.speechTts,
        ready: () => canUseOnDeviceSpeechInfer() && packInstalled(id),
        invoke: async (_method, params) =>
          invokeTtsBackend(packId, params as SpeechSynthesisInvokeArgs),
      })
      ctx.effect(() => () => unregisterSlotBackend(id))
    },
  } as HostPluginDefinition)
}

export function registerSpeechOnDevicePlugins(): void {
  if (!onDeviceLocalToolsEnabled()) return
  const engineCarrierId = SPEECH_PACK_ROWS.find((row) => hostUnitBundled(row.id))?.id
  for (const pack of SPEECH_PACK_ROWS) {
    const contributions: HostContribution[] | undefined =
      pack.id === engineCarrierId
        ? [
            {
              point: 'ondevice.engine',
              id: SPEECH_ENGINE_PACK_ID,
              pluginId: pack.id,
              order: 10,
              onDeviceEngine: {
                packId: SPEECH_ENGINE_PACK_ID,
                modality: 'speech',
                titleKey: 'settings.speech.engine',
                installedKey: 'settings.speech.engineInstalled',
                removeConfirmKey: 'settings.speech.removeEngineConfirm',
                openPage: 'speech-engine',
                Panel: SpeechEnginePanel,
              },
            },
          ]
        : undefined
    if (!hostUnitBundled(pack.id)) continue
    registerOnDeviceSpeechCapabilityModule(pack)
    if (pack.kind === 'asr') registerAsrBackend(pack.id, pack.id, contributions)
    else registerTtsBackend(pack.id, pack.id, contributions)
  }
}