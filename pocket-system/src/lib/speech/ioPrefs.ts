/** Host preference: voice-first input / playback, and first auto-mic consent. */

import { hostStorageGet, hostStorageRemove, hostStorageSet } from '../hostStorage.ts'
import { SPEECH_IO_PREF_KEY } from '../storageKeys.ts'
import {
  ASR_PRESENCE_CEIL_DEFAULT,
  ASR_PRESENCE_LEVEL_DEFAULT,
  clampAsrPresenceBand,
} from './pcmDenoise.ts'

export { SPEECH_IO_PREF_KEY }
export const SPEECH_IO_CHANGE_EVENT = 'sepzok-speech-io-changed'
/** Legacy Studio bubble speak flag — migrated into preferVoicePlayback. */
export const LEGACY_BUBBLE_SPEAK_KEY = 'sepzok.studio.mascotBubble.speak'

export type AutoMicConsent = 'unset' | 'allow' | 'deny'

export type SpeechIoPrefs = {
  preferVoiceInput: boolean
  preferVoicePlayback: boolean
  autoMicConsent: AutoMicConsent
  ioAsked: boolean
  /** 0 = quieter speech still counts; 100 = need a louder clip. */
  asrPresenceLevel: number
  /** 0 = even moderate talk is too loud; 100 = only near-clipping is cut. */
  asrPresenceCeil: number
}

const DEFAULT_PREFS: SpeechIoPrefs = {
  preferVoiceInput: false,
  preferVoicePlayback: false,
  autoMicConsent: 'unset',
  ioAsked: false,
  asrPresenceLevel: ASR_PRESENCE_LEVEL_DEFAULT,
  asrPresenceCeil: ASR_PRESENCE_CEIL_DEFAULT,
}

function emit(): void {
  if (typeof window === 'undefined') return
  window.dispatchEvent(new Event(SPEECH_IO_CHANGE_EVENT))
}

function parseConsent(raw: unknown): AutoMicConsent {
  if (raw === 'allow' || raw === 'deny') return raw
  return 'unset'
}

function readLegacyPlayback(): boolean {
  if (typeof localStorage === 'undefined') return false
  try {
    return hostStorageGet(LEGACY_BUBBLE_SPEAK_KEY) === '1'
  } catch {
    return false
  }
}

function parsePrefs(raw: unknown): SpeechIoPrefs {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_PREFS }
  const o = raw as Record<string, unknown>
  const band = clampAsrPresenceBand(
    o.asrPresenceLevel == null
      ? ASR_PRESENCE_LEVEL_DEFAULT
      : o.asrPresenceLevel,
    o.asrPresenceCeil == null ? ASR_PRESENCE_CEIL_DEFAULT : o.asrPresenceCeil,
  )
  return {
    preferVoiceInput:
      typeof o.preferVoiceInput === 'boolean'
        ? o.preferVoiceInput
        : DEFAULT_PREFS.preferVoiceInput,
    preferVoicePlayback: o.preferVoicePlayback === true,
    autoMicConsent: parseConsent(o.autoMicConsent),
    ioAsked: o.ioAsked === true,
    asrPresenceLevel: band.floor,
    asrPresenceCeil: band.ceil,
  }
}

export function loadSpeechIoPrefs(): SpeechIoPrefs {
  if (typeof localStorage === 'undefined') return { ...DEFAULT_PREFS }
  try {
    const raw = hostStorageGet(SPEECH_IO_PREF_KEY)
    const prefs = raw ? parsePrefs(JSON.parse(raw) as unknown) : { ...DEFAULT_PREFS }
    if (!prefs.preferVoicePlayback && readLegacyPlayback()) {
      const migrated = { ...prefs, preferVoicePlayback: true }
      hostStorageSet(SPEECH_IO_PREF_KEY, JSON.stringify(migrated))
      hostStorageRemove(LEGACY_BUBBLE_SPEAK_KEY)
      return migrated
    }
    return prefs
  } catch {
    return { ...DEFAULT_PREFS }
  }
}

export function saveSpeechIoPrefs(patch: Partial<SpeechIoPrefs>): SpeechIoPrefs {
  const next = parsePrefs({ ...loadSpeechIoPrefs(), ...patch })
  try {
    if (typeof localStorage !== 'undefined') {
      hostStorageSet(SPEECH_IO_PREF_KEY, JSON.stringify(next))
    }
  } catch {
    /* quota / private mode — still emit so in-memory listeners can update */
  }
  emit()
  return next
}

export function isSpeechIoAsked(): boolean {
  return loadSpeechIoPrefs().ioAsked
}

export function hasSavedSpeechIoPrefs(): boolean {
  if (typeof localStorage === 'undefined') return false
  try {
    return hostStorageGet(SPEECH_IO_PREF_KEY) != null
  } catch {
    return false
  }
}

export function settleSpeechIoFirstRun(choice: 'voice' | 'text'): SpeechIoPrefs {
  const voice = choice === 'voice'
  return saveSpeechIoPrefs({
    preferVoiceInput: voice,
    preferVoicePlayback: voice,
    ioAsked: true,
  })
}

export function shouldAskAutoMicConsent(
  _prefs: SpeechIoPrefs = loadSpeechIoPrefs(),
): boolean {
  return false
}

/** Host never auto-opens the mic. Light apps may start record() themselves. */
export function shouldAutoOpenMic(
  _prefs: SpeechIoPrefs,
  _voiceAvailable: boolean,
): boolean {
  return false
}
