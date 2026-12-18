export const GUEST_SPEECH_PACKS_BASE: string
export const GUEST_SPEECH_ENGINE: {
  packId: string
  file: string
  version: string
  bytes: number
  sha256: string
}
export const GUEST_SPEECH_GLUE: string[]
export const GUEST_SPEECH_ASR: {
  id: string
  file: string
  bytes: number
  sha256: string
}
export const GUEST_SPEECH_TTS: {
  id: string
  file: string
  bytes: number
  sha256: string
}
export function guestSpeechPacksOfficialAllowed(): boolean
export function guestSpeechPackUrl(packId: string, fileName: string): string
export function guestSpeechManifest(): {
  enabled: boolean
  packsBase: string
  engine: {
    packId: string
    file: string
    version: string
    bytes: number
    sha256: string
    url: string
  }
  glue: Array<{ file: string; url: string }>
  asr: { id: string; file: string; bytes: number; sha256: string; url: string }
  tts: { id: string; file: string; bytes: number; sha256: string; url: string }
}
