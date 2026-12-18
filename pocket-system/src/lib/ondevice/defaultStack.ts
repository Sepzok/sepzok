import { type OnDeviceModelEntry } from '../llm/ondevice/catalog.ts'
import { LLM_ENGINE_BYTES } from '../llm/ondevice/engine.ts'
import { expandOnDeviceDownloadIds } from './packDownload.ts'
import { setupQueueJobForPackId } from './setupQueue.ts'
import { defaultModelIdForCapabilityTier } from '../llm/ondevice/tiers.ts'
import {
  primaryRecommendedModel,
  recommendOnDeviceModels,
  type OnDeviceDeviceFit,
} from '../llm/ondevice/recommend.ts'
import { activeSpeechEngineBytes } from '../speech/speechBridge.generated.ts'
import {
  firstSliceSpeechPackId,
  getSpeechPack,
  type SpeechPack,
} from '../speech/speechBridge.generated.ts'

/** First-run defaults: the one first-slice pack of each speech kind. */
export const DEFAULT_ONDEVICE_ASR_ID = firstSliceSpeechPackId('asr')
export const DEFAULT_ONDEVICE_TTS_ID = firstSliceSpeechPackId('tts')

export type DefaultOnDeviceStack = {
  slmId: string | null
  slm: OnDeviceModelEntry | null
  asrId: typeof DEFAULT_ONDEVICE_ASR_ID
  ttsId: typeof DEFAULT_ONDEVICE_TTS_ID
  asr: SpeechPack
  tts: SpeechPack
}

export type SetupJob =
  | { kind: 'speech'; id: string }
  | { kind: 'slm'; id: string }
  | { kind: 'engine'; id: string }

/**
 * Prefer the standard-tier model when the phone can hold it.
 * Otherwise use the RAM-fit primary.
 */
export function resolveDefaultSlm(
  fit: OnDeviceDeviceFit = {},
): OnDeviceModelEntry | undefined {
  const list = recommendOnDeviceModels(fit)
  const standardId = defaultModelIdForCapabilityTier('standard')
  return list.find((m) => m.id === standardId) || primaryRecommendedModel(fit)
}

export function resolveDefaultOnDeviceStack(
  fit: OnDeviceDeviceFit = {},
): DefaultOnDeviceStack | null {
  const asr = getSpeechPack(DEFAULT_ONDEVICE_ASR_ID)
  const tts = getSpeechPack(DEFAULT_ONDEVICE_TTS_ID)
  if (!asr || !tts) return null
  const slm = resolveDefaultSlm(fit) || null
  return {
    slmId: slm?.id ?? null,
    slm,
    asrId: DEFAULT_ONDEVICE_ASR_ID,
    ttsId: DEFAULT_ONDEVICE_TTS_ID,
    asr,
    tts,
  }
}

export function estimateDefaultStackBytes(
  stack: DefaultOnDeviceStack,
  installed: { speechEngine: boolean; llmEngine?: boolean },
): number {
  let bytes = stack.asr.bytes + stack.tts.bytes
  if (stack.slm) bytes += stack.slm.sizeBytes
  if (!installed.speechEngine) bytes += activeSpeechEngineBytes()
  if (stack.slm && !installed.llmEngine) bytes += LLM_ENGINE_BYTES
  return bytes
}

export function buildDefaultSetupJobs(input: {
  stack: DefaultOnDeviceStack
  installedSpeechIds: string[]
  installedSlmIds: string[]
  installedEngineIds?: string[]
}): SetupJob[] {
  const installedEngines = new Set(input.installedEngineIds || [])
  const candidates: SetupJob[] = [
    { kind: 'speech', id: input.stack.asrId },
    { kind: 'speech', id: input.stack.ttsId },
  ]
  if (input.stack.slmId) candidates.push({ kind: 'slm', id: input.stack.slmId })
  const jobs: SetupJob[] = []
  const seen = new Set<string>()
  for (const job of candidates) {
    for (const id of expandOnDeviceDownloadIds(job.id, (dep) =>
      installedEngines.has(dep),
    )) {
      if (seen.has(id)) continue
      if (id === job.id) {
        if (job.kind === 'speech' && input.installedSpeechIds.includes(id)) continue
        if (job.kind === 'slm' && input.installedSlmIds.includes(id)) continue
        jobs.push(job)
      } else {
        const dep = setupQueueJobForPackId(id)
        if (dep.kind === 'engine') jobs.push({ kind: 'engine', id: dep.id })
      }
      seen.add(id)
    }
  }
  return jobs
}
