export type VoiceChatRoute = 'ondevice' | 'official' | 'none'

export function resolveVoiceChatRoute(input: {
  ondeviceReady: boolean
  officialReady: boolean
  pinLocal?: boolean
}): VoiceChatRoute {
  if (input.pinLocal) return input.ondeviceReady ? 'ondevice' : 'none'
  if (input.officialReady) return 'official'
  if (input.ondeviceReady) return 'ondevice'
  return 'none'
}