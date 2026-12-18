import { ONDEVICE_MODEL_ROWS } from '../llm/ondevice/catalog.generated.ts'
import { LLM_ENGINE_PACK_ID } from '../llm/ondevice/engine.ts'
import { contributedEventName } from './contributedPacks.ts'

const SPEECH_EVENT = 'sepzok-speech-ondevice-native'
const LLM_EVENT = 'sepzok-llm-ondevice-native'

const LLM_PACK_IDS = new Set<string>([
  LLM_ENGINE_PACK_ID,
  ...ONDEVICE_MODEL_ROWS.map((row) => row.id),
])

/** Which page listener should receive one desktop host event. */
export function desktopNativeEventName(ev: Record<string, unknown>): string {
  const packId = typeof ev.packId === 'string' ? ev.packId : ''
  const modelId = typeof ev.modelId === 'string' ? ev.modelId : ''
  const contributed = contributedEventName(packId) || contributedEventName(modelId)
  if (contributed) return contributed
  const kind = typeof ev.event === 'string' ? ev.event : ''
  const llm =
    kind === 'token' ||
    kind === 'chat' ||
    LLM_PACK_IDS.has(packId) ||
    LLM_PACK_IDS.has(modelId) ||
    Boolean(modelId)
  return llm ? LLM_EVENT : SPEECH_EVENT
}
