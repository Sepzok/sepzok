/** Host-defined model slot types. Users add instances, not new types. */

export const MODEL_SLOT_TYPES = [
  'text-to-text',
  'image-text-to-text',
  'text-to-image',
  'audio-to-text',
  'text-to-audio',
] as const

export type ModelSlotType = (typeof MODEL_SLOT_TYPES)[number]

export type ModelSlotEngine = 'llm' | 'image' | 'asr' | 'tts'

export type ModelSlotRecord = {
  id: string
  name: string
  type: ModelSlotType
  /** Fixed instruction. Data, not code. Empty when unset. */
  prompt: string
  /** GGUF general.architecture, or '' for non-text weights. */
  arch: string
  bytes: number
  fileName: string
  /** image-text-to-text only: a vision projection file is attached. */
  mmproj: boolean
  createdAt: string
}

export type ModelSlotPublic = {
  id: string
  name: string
  type: ModelSlotType
  current: boolean
}

const ENGINE: Record<ModelSlotType, ModelSlotEngine> = {
  'text-to-text': 'llm',
  'image-text-to-text': 'llm',
  'text-to-image': 'image',
  'audio-to-text': 'asr',
  'text-to-audio': 'tts',
}

export function isModelSlotType(value: string): value is ModelSlotType {
  return (MODEL_SLOT_TYPES as readonly string[]).includes(value)
}

export function engineForSlotType(type: ModelSlotType): ModelSlotEngine {
  return ENGINE[type]
}

export function slotTypeLabelKey(type: ModelSlotType): string {
  return `settings.modelSlots.type.${type}`
}
