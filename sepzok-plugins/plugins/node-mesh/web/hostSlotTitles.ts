/**
 * Picker titles and capture purposes. Not part of the capability row.
 * Every device-slot id in the registry must have an entry (tested).
 */
export type HostSlotTitle = {
  titleKey: string
  /** Shown on the capture page. Empty when the slot is not a capture. */
  purpose: string
}

export const HOST_SLOT_TITLES: Record<string, HostSlotTitle> = {
  'chat.reply': { titleKey: 'settings.mineDevices.pickTitle.chatReply', purpose: '' },
  'vision.ocr': { titleKey: 'settings.mineDevices.pickTitle.ocr', purpose: '' },
  'image.generate': { titleKey: 'settings.mineDevices.pickTitle.image', purpose: '' },
  'speech.asr': { titleKey: 'settings.mineDevices.pickTitle.asr', purpose: '' },
  'speech.tts': { titleKey: 'settings.mineDevices.pickTitle.tts', purpose: '' },
  'speech.mic': { titleKey: 'settings.mineDevices.pickTitle.mic', purpose: '录音' },
  'device.camera': { titleKey: 'settings.mineDevices.pickTitle.camera', purpose: '拍照' },
  'session.data': { titleKey: 'settings.mineDevices.pickTitle.session', purpose: '' },
}

export function hostSlotTitle(id: string): HostSlotTitle {
  const row = HOST_SLOT_TITLES[id]
  if (!row) throw new Error(`能力席位缺少界面文案：${id}`)
  return row
}
