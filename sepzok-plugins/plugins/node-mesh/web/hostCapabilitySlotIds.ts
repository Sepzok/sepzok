/**
 * Mine mesh product slots — task-form ids.
 * Emit only current names; one-way rewrite leftover gens on read.
 */

export type HostCapabilitySlot =
  | 'chat.reply'
  | 'vision.ocr'
  | 'image.generate'
  | 'speech.asr'
  | 'speech.tts'
  | 'speech.mic'
  | 'device.camera'
  | 'session.data'

/** Wire leftover → current (emit never uses leftover). */
const SLOT_RENAME: Record<string, HostCapabilitySlot | string> = {
  'slm.chat': 'chat.reply',
  'chat.reply': 'chat.reply',
}

/** On-device backend space (not a mesh product advert). */
export type HostOnDeviceSpace = 'chat.ondevice'

const ONDEVICE_RENAME: Record<string, HostOnDeviceSpace> = {
  'slm.ondevice': 'chat.ondevice',
  'chat.ondevice': 'chat.ondevice',
}

export function rewriteHostCapabilitySlot(slot: string | undefined): string {
  if (!slot) return slot || ''
  return SLOT_RENAME[slot] || slot
}

export function rewriteHostOnDeviceSpace(space: string | undefined): string {
  if (!space) return space || ''
  return ONDEVICE_RENAME[space] || space
}

export function isChatReplySlot(slot: string | undefined): boolean {
  return rewriteHostCapabilitySlot(slot) === 'chat.reply'
}
