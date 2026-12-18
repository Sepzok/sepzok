import { ondeviceEngineByModality } from '../../capability/ondeviceEngines.generated.ts'
import {
  ONDEVICE_MODEL_IDS,
  ONDEVICE_MODEL_QWEN35_08B_ID,
  ONDEVICE_MODEL_QWEN35_2B_ID,
} from '../ondeviceModelIds.generated.ts'
import type { OnDeviceModelId } from '../ondeviceModelIds.generated.ts'

export * from '../ondeviceModelIds.generated.ts'

const llmEngine = ondeviceEngineByModality('llm')

export const ONDEVICE_PROVIDER_ID = 'ondevice_local'
export const ONDEVICE_PLUGIN_ID = llmEngine.slotBackendId
export const ONDEVICE_BACKEND_ID = llmEngine.backendId

/** @deprecated use ONDEVICE_MODEL_QWEN35_08B_ID */
export const ONDEVICE_MODEL_SMALL_ID = ONDEVICE_MODEL_QWEN35_08B_ID
/** @deprecated use ONDEVICE_MODEL_QWEN35_2B_ID */
export const ONDEVICE_MODEL_MEDIUM_ID = ONDEVICE_MODEL_QWEN35_2B_ID

export function isOnDeviceModelId(id: string): id is OnDeviceModelId {
  return (ONDEVICE_MODEL_IDS as readonly string[]).includes(id)
}
