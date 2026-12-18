/** Shipping builds that omit the on-device speech engine resolve here. */
export type SpeechPackRow = {
  id: string
  kind: 'asr' | 'tts'
  fileName: string
  sha256: string
  sizeBytes: number
  license: string
  url: string
  upstreamModelScopeId: string
  inferReady: boolean
  firstSlice: boolean
  dependsOnSpeechEngine: boolean
  nativeLayout: string
  nativeDirs: string[]
  nativeModel: string
  defaultSpeaker: string
  emotions: boolean
  speakers: Array<{ id: string; group?: string; sid?: number; labelKey?: string; file?: string }>
  nativeFiles: Array<{
    role: string
    names: string[]
    required: boolean
    pick: 'first' | 'all' | 'present'
    kind: 'file' | 'dir'
    marker: boolean
    under: string
  }>
  minAvailMb: number
}

export const SPEECH_PACK_ROWS: SpeechPackRow[] = []
