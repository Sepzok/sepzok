import { isOnDeviceAsrPluginId } from './ondevice/ids.ts'

export const IME_TITLE_MAX = 16
export const IME_HOLD_MAX = 16
export const IME_HINT_MAX = 40

export type SpeechImeProfileInput = {
  title?: string
  holdLabel?: string
  readyHint?: string
  asrPackId?: string
  presenceLevel?: number
}

export type SpeechImeProfilePatch = {
  title?: string
  holdLabel?: string
  readyHint?: string
  asrPackId?: string
  presenceLevel?: number
}

function sanitizeLabel(raw: unknown, max: number): string {
  if (typeof raw !== 'string') return ''
  return raw.replace(/[\r\n\t]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max)
}

/** Clamp Studio IME fields. Cloud ASR ids become empty (on-device only). */
export function sanitizeSpeechImeProfile(
  input: SpeechImeProfileInput,
): SpeechImeProfilePatch {
  const out: SpeechImeProfilePatch = {}
  if ('title' in input) out.title = sanitizeLabel(input.title, IME_TITLE_MAX)
  if ('holdLabel' in input) {
    out.holdLabel = sanitizeLabel(input.holdLabel, IME_HOLD_MAX)
  }
  if ('readyHint' in input) {
    out.readyHint = sanitizeLabel(input.readyHint, IME_HINT_MAX)
  }
  if ('asrPackId' in input) {
    const id = typeof input.asrPackId === 'string' ? input.asrPackId.trim() : ''
    out.asrPackId = isOnDeviceAsrPluginId(id) ? id : ''
  }
  if (
    'presenceLevel' in input &&
    typeof input.presenceLevel === 'number' &&
    Number.isFinite(input.presenceLevel)
  ) {
    out.presenceLevel = Math.max(0, Math.min(100, Math.round(input.presenceLevel)))
  }
  return out
}
