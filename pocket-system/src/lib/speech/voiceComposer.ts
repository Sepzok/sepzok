export type VoiceComposerMode = 'voice' | 'text'

export type VoicePendingAfterStart = 'none' | 'stop' | 'cancel'

export type SpeechCatalogSpeaker = {
  id: string
  label: string
}

export type SpeechCatalogView = {
  configured: boolean
  tts: boolean
  asr: boolean
  defaultSpeaker?: string
  speakers?: SpeechCatalogSpeaker[]
  asrResourceId?: string
  ttsResourceId?: string
}

function parseCatalogSpeakers(raw: unknown): SpeechCatalogSpeaker[] {
  if (!Array.isArray(raw)) return []
  const out: SpeechCatalogSpeaker[] = []
  for (const row of raw) {
    if (!row || typeof row !== 'object') continue
    const id = String((row as { id?: unknown }).id || '').trim()
    if (!id) continue
    const label = String((row as { label?: unknown }).label || '').trim() || id
    out.push({ id, label })
  }
  return out
}

export function parseSpeechCatalog(raw: unknown): SpeechCatalogView | null {
  if (!raw || typeof raw !== 'object') return null
  const o = raw as Record<string, unknown>
  const configured = o.configured === true
  const defaultSpeaker =
    typeof o.defaultSpeaker === 'string' ? o.defaultSpeaker.trim() : ''
  const speakers = parseCatalogSpeakers(o.speakers)
  const asrResourceId =
    typeof o.asrResourceId === 'string' ? o.asrResourceId.trim() : ''
  const ttsResourceId =
    typeof o.ttsResourceId === 'string' ? o.ttsResourceId.trim() : ''
  return {
    configured,
    tts: o.tts === true || (configured && !('tts' in o)),
    asr: o.asr === true || (configured && !('asr' in o)),
    defaultSpeaker,
    speakers,
    asrResourceId,
    ttsResourceId,
  }
}

export function isSpeechAsrReady(catalog: SpeechCatalogView | null): boolean {
  return Boolean(catalog?.configured && catalog.asr)
}

/** /v1/me 未登录或语音未配 → 关语音，不要抛给作曲栏。 */
export function catalogAfterSpeechMeFailure(status?: number): SpeechCatalogView | null {
  if (status === 401 || status === 503) {
    return {
      configured: false,
      tts: false,
      asr: false,
      defaultSpeaker: '',
      speakers: [],
      asrResourceId: '',
      ttsResourceId: '',
    }
  }
  return null
}

export function resolveVoiceAvailable(opts: {
  catalog: SpeechCatalogView | null
  ondeviceAsrReady?: boolean
  recognizeReady?: boolean
  /** When set, on-device packs cannot make cloud-path voice look ready. */
  speechPath?: 'cloud' | 'ondevice' | 'none'
}): boolean {
  if (opts.speechPath === 'none') return false
  if (opts.speechPath === 'cloud') {
    return isSpeechAsrReady(opts.catalog) && opts.recognizeReady !== false
  }
  if (opts.speechPath === 'ondevice') {
    return opts.recognizeReady !== false
  }
  if (opts.ondeviceAsrReady) return opts.recognizeReady !== false
  return isSpeechAsrReady(opts.catalog) && opts.recognizeReady !== false
}

export const FIELD_HOLD_MS = 380
export const FIELD_HOLD_SLOP_PX = 12

export type FieldHoldVoicePhase = 'pending' | 'start' | 'cancel'

export function resolveFieldHoldVoicePhase(input: {
  elapsedMs: number
  movePx: number
  holdMs?: number
  slopPx?: number
}): FieldHoldVoicePhase {
  const holdMs = input.holdMs ?? FIELD_HOLD_MS
  const slopPx = input.slopPx ?? FIELD_HOLD_SLOP_PX
  if (input.movePx > slopPx) return 'cancel'
  if (input.elapsedMs >= holdMs) return 'start'
  return 'pending'
}

export function fieldHoldVoiceAllowed(input: {
  voiceAvailable: boolean
  classicVoiceMode: boolean
  disabled: boolean
  recognizing: boolean
  /** After a completed tap, long-press is the native paste/select menu. */
  nativeMenu?: boolean
}): boolean {
  return (
    input.voiceAvailable &&
    !input.classicVoiceMode &&
    !input.disabled &&
    !input.recognizing &&
    !input.nativeMenu
  )
}

export type FieldNativeMenuEvent = 'tap' | 'blur' | 'hold'

/** Tap arms the system text menu; blur or a hold-to-talk leaves it off. */
export function resolveFieldNativeMenu(event: FieldNativeMenuEvent): boolean {
  return event === 'tap'
}

export function fieldPlaceholderMentionsHold(
  placeholder: string,
  holdToTalk: string,
): boolean {
  const hint = holdToTalk.trim()
  if (!hint) return false
  return placeholder.toLowerCase().includes(hint.toLowerCase())
}

/** After paste takes the long-press, drop hold-to-talk from the empty-field hint. */
export function resolveFieldPlaceholder(input: {
  placeholder?: string
  nativeMenu: boolean
  holdToTalk: string
  typedPlaceholder: string
}): string | undefined {
  const text = input.placeholder
  if (!text) return text
  if (!input.nativeMenu) return text
  if (!fieldPlaceholderMentionsHold(text, input.holdToTalk)) return text
  return input.typedPlaceholder
}

export function initialComposerMode(
  voiceAvailable: boolean,
  preferVoiceInput = false,
): VoiceComposerMode {
  return voiceAvailable && preferVoiceInput ? 'voice' : 'text'
}

/** Only flip composer mode when prefer-input actually changed. */
export function composerModeAfterIoChange(input: {
  voiceAvailable: boolean
  prevPreferInput: boolean
  nextPreferInput: boolean
}): VoiceComposerMode | null {
  if (input.prevPreferInput === input.nextPreferInput) return null
  return initialComposerMode(input.voiceAvailable, input.nextPreferInput)
}

/** Release always ends the utterance. Never keep the mic open after pointerup. */
export function resolvePendingAfterMicGrant(opts: {
  pending: VoicePendingAfterStart
  waitedMs: number
}): VoicePendingAfterStart {
  void opts.waitedMs
  return opts.pending
}

export function modeAfterTranscript(text: string): VoiceComposerMode {
  return String(text || '').trim() ? 'text' : 'voice'
}

export type VoiceHoldCopy = {
  holdToTalk: string
  releaseToFinish: string
  recognizing: string
}

/** Status copy lives on the hold button. Idle/preparing stay “hold to talk”. */
export function resolveVoiceHoldLabel(opts: {
  recording: boolean
  recognizing: boolean
  liveText?: string
  copy: VoiceHoldCopy
}): string {
  const live = String(opts.liveText || '').trim()
  if (opts.recognizing) return live || opts.copy.recognizing
  if (opts.recording) return live || opts.copy.releaseToFinish
  return opts.copy.holdToTalk
}

/** Mic opened but session was cancelled or superseded — discard and clear preparing UI. */
export function shouldAbortMicSession(opts: {
  sessionGen: number
  startGen: number
  pending: VoicePendingAfterStart
}): boolean {
  return opts.sessionGen !== opts.startGen || opts.pending === 'cancel'
}

/** Stop/encode failures stay on-device; only a finished WAV is an ASR error. */
export function voiceRecognizeJournalContext(
  hasWav: boolean,
  opts?: { ondevice?: boolean },
): {
  kind: 'cloud' | 'host'
  tags: string[]
} {
  if (!hasWav) return { kind: 'host', tags: ['speech', 'record'] }
  if (opts?.ondevice) return { kind: 'host', tags: ['speech', 'asr', 'ondevice'] }
  return { kind: 'cloud', tags: ['speech', 'asr'] }
}
