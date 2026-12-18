import { engineForSlotType, type ModelSlotRecord, type ModelSlotType } from './types.ts'

export class ModelSlotInvokeError extends Error {
  readonly code: string

  constructor(message: string, code: string) {
    super(message)
    this.name = 'ModelSlotInvokeError'
    this.code = code
  }
}

export type SlotInput = Record<string, unknown>

const ALLOWED: Record<ModelSlotType, readonly string[]> = {
  'text-to-text': ['text'],
  'image-text-to-text': ['text', 'imageBase64'],
  'text-to-image': ['text'],
  'audio-to-text': ['audioBase64'],
  'text-to-audio': ['text'],
}

export function assertSlotInput(type: ModelSlotType, input: SlotInput): void {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw new ModelSlotInvokeError('输入不对', 'bad_input')
  }
  const allowed = new Set(ALLOWED[type])
  for (const key of Object.keys(input)) {
    if (!allowed.has(key)) {
      throw new ModelSlotInvokeError('输入里有槽位不接受的字段', 'bad_input')
    }
  }
  if (allowed.has('text')) {
    const text = input.text
    if (typeof text !== 'string' || !text.trim()) {
      throw new ModelSlotInvokeError('请写入文字', 'bad_input')
    }
  }
  if (allowed.has('imageBase64')) {
    const image = input.imageBase64
    if (typeof image !== 'string' || !image.trim()) {
      throw new ModelSlotInvokeError('请放入图片', 'bad_input')
    }
  }
  if (allowed.has('audioBase64')) {
    const audio = input.audioBase64
    if (typeof audio !== 'string' || !audio.trim()) {
      throw new ModelSlotInvokeError('请放入音频', 'bad_input')
    }
  }
}

export function textMessagesForSlot(
  slot: ModelSlotRecord,
  text: string,
): Array<{ role: string; content: string }> {
  const messages: Array<{ role: string; content: string }> = []
  if (slot.prompt.trim()) {
    messages.push({ role: 'system', content: slot.prompt.trim() })
  }
  messages.push({ role: 'user', content: text.trim() })
  return messages
}

export function assertSlotReady(slot: ModelSlotRecord, input: SlotInput): void {
  assertSlotInput(slot.type, input)
  if (slot.type === 'image-text-to-text' && !slot.mmproj) {
    throw new ModelSlotInvokeError('这个槽位还没有视觉投影', 'need_mmproj')
  }
}

export function engineKeyForSlot(slot: ModelSlotRecord): string {
  return engineForSlotType(slot.type)
}
