import { hostStorageGet, hostStorageSet } from '../../../../src/lib/hostStorage.ts'
import { speechTtsBackendShipped } from '../../../../src/lib/capability/hostPluginBundle.ts'
import {
  SPEECH_ASR_CLOUD_ID,
  SPEECH_TTS_CLOUD_ID,
  SPEECH_TTS_ONDEVICE_FAST_ID,
  SPEECH_TTS_ONDEVICE_XIAOYA_ID,
  SPEECH_TTS_SYSTEM_ID,
  isOnDeviceAsrPluginId,
  isOnDeviceSpeechPluginId,
  isOnDeviceTtsPluginId,
  isSystemTtsPluginId,
} from '../../../../src/lib/speech/ondevice/ids.ts'

const STORAGE_KEY = 'sepzok.speech.ondevice.v1'
export const SPEECH_ONDEVICE_CHANGE_EVENT = 'sepzok-speech-ondevice-changed'

export type SpeechOnDevicePrefs = {
  speechAsrPluginId: string
  speechTtsPluginId: string
  installedPackIds: string[]
  /** Set only by Settings → selectSpeechProvider. Survives login. */
  pinLocalAsr?: boolean
  pinLocalTts?: boolean
  /** Last chosen speaker id per TTS plugin (cloud Doubao id / Kokoro name / xiaoya). */
  speechTtsSpeakerByPlugin?: Record<string, string>
  speechTtsEmotionByPlugin?: Record<string, string>
  speechTtsStyleByPlugin?: Record<string, string>
  speechTtsSpeedByPlugin?: Record<string, number>
}

const DEFAULT_PREFS: SpeechOnDevicePrefs = {
  speechAsrPluginId: SPEECH_ASR_CLOUD_ID,
  speechTtsPluginId: SPEECH_TTS_CLOUD_ID,
  installedPackIds: [],
  speechTtsSpeakerByPlugin: {},
  speechTtsEmotionByPlugin: {},
  speechTtsStyleByPlugin: {},
  speechTtsSpeedByPlugin: {},
}

function emit(): void {
  if (typeof window === 'undefined') return
  if (typeof window.dispatchEvent !== 'function') return
  window.dispatchEvent(new Event(SPEECH_ONDEVICE_CHANGE_EVENT))
}

function normalizeSpeakerMap(raw: unknown): Record<string, string> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {}
  const out: Record<string, string> = {}
  for (const [pluginId, speaker] of Object.entries(raw as Record<string, unknown>)) {
    if (!pluginId.trim()) continue
    if (typeof speaker !== 'string' || !speaker.trim()) continue
    out[pluginId] = speaker.trim()
  }
  return out
}

function normalizeSpeedMap(raw: unknown): Record<string, number> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {}
  const out: Record<string, number> = {}
  for (const [pluginId, speed] of Object.entries(raw as Record<string, unknown>)) {
    if (!pluginId.trim()) continue
    const n = typeof speed === 'number' ? speed : Number(speed)
    if (!Number.isFinite(n)) continue
    out[pluginId] = Math.min(2, Math.max(0.5, n))
  }
  return out
}

function readRaw(): Partial<SpeechOnDevicePrefs> {
  if (typeof localStorage === 'undefined') return {}
  try {
    const raw = hostStorageGet(STORAGE_KEY)
    if (!raw) return {}
    const parsed = JSON.parse(raw) as unknown
    if (!parsed || typeof parsed !== 'object') return {}
    return parsed as Partial<SpeechOnDevicePrefs>
  } catch {
    return {}
  }
}

function normalizeSpeechSlotId(
  raw: unknown,
  fallback: string,
  isKnown: (id: string) => boolean,
): string {
  if (typeof raw !== 'string') return fallback
  const id = raw.trim()
  if (!id) return ''
  return isKnown(id) ? id : fallback
}

export function normalizeSpeechOnDevicePrefs(
  raw: Partial<SpeechOnDevicePrefs> = {},
  backendShipped = speechTtsBackendShipped,
): SpeechOnDevicePrefs {
  const asr = normalizeSpeechSlotId(
    raw.speechAsrPluginId,
    DEFAULT_PREFS.speechAsrPluginId,
    (id) => id === SPEECH_ASR_CLOUD_ID || isOnDeviceAsrPluginId(id),
  )
  const ttsRaw = normalizeSpeechSlotId(
    raw.speechTtsPluginId,
    DEFAULT_PREFS.speechTtsPluginId,
    (id) =>
      id === SPEECH_TTS_CLOUD_ID ||
      id === SPEECH_TTS_ONDEVICE_FAST_ID ||
      isSystemTtsPluginId(id) ||
      isOnDeviceTtsPluginId(id),
  )
  let tts =
    ttsRaw === SPEECH_TTS_ONDEVICE_FAST_ID
      ? SPEECH_TTS_ONDEVICE_XIAOYA_ID
      : ttsRaw
  if (
    // An empty slot is an explicit opt-out. Only migrate unavailable cloud selections.
    tts === SPEECH_TTS_CLOUD_ID &&
    !backendShipped(SPEECH_TTS_CLOUD_ID) &&
    backendShipped(SPEECH_TTS_SYSTEM_ID)
  ) {
    tts = SPEECH_TTS_SYSTEM_ID
  }
  const installed = Array.isArray(raw.installedPackIds)
    ? raw.installedPackIds.filter(
        (id): id is string =>
          typeof id === 'string' &&
          id !== SPEECH_TTS_ONDEVICE_FAST_ID &&
          isOnDeviceSpeechPluginId(id),
      )
    : []
  return {
    speechAsrPluginId: asr,
    speechTtsPluginId: tts,
    installedPackIds: [...new Set(installed)],
    pinLocalAsr: raw.pinLocalAsr === true,
    pinLocalTts: raw.pinLocalTts === true,
    speechTtsSpeakerByPlugin: normalizeSpeakerMap(raw.speechTtsSpeakerByPlugin),
    speechTtsEmotionByPlugin: normalizeSpeakerMap(raw.speechTtsEmotionByPlugin),
    speechTtsStyleByPlugin: normalizeSpeakerMap(raw.speechTtsStyleByPlugin),
    speechTtsSpeedByPlugin: normalizeSpeedMap(raw.speechTtsSpeedByPlugin),
  }
}

export function loadSpeechOnDevicePrefs(): SpeechOnDevicePrefs {
  return normalizeSpeechOnDevicePrefs(readRaw())
}

function sameSpeechPrefs(a: SpeechOnDevicePrefs, b: SpeechOnDevicePrefs): boolean {
  if (a.speechAsrPluginId !== b.speechAsrPluginId) return false
  if (a.speechTtsPluginId !== b.speechTtsPluginId) return false
  if (Boolean(a.pinLocalAsr) !== Boolean(b.pinLocalAsr)) return false
  if (Boolean(a.pinLocalTts) !== Boolean(b.pinLocalTts)) return false
  if (a.installedPackIds.length !== b.installedPackIds.length) return false
  const set = new Set(a.installedPackIds)
  if (!b.installedPackIds.every((id) => set.has(id))) return false
  return (
    sameStringMap(a.speechTtsSpeakerByPlugin, b.speechTtsSpeakerByPlugin) &&
    sameStringMap(a.speechTtsEmotionByPlugin, b.speechTtsEmotionByPlugin) &&
    sameStringMap(a.speechTtsStyleByPlugin, b.speechTtsStyleByPlugin) &&
    sameNumberMap(a.speechTtsSpeedByPlugin, b.speechTtsSpeedByPlugin)
  )
}

function sameStringMap(
  a: Record<string, string> | undefined,
  b: Record<string, string> | undefined,
): boolean {
  const aMap = a || {}
  const bMap = b || {}
  const aKeys = Object.keys(aMap)
  const bKeys = Object.keys(bMap)
  if (aKeys.length !== bKeys.length) return false
  return aKeys.every((key) => aMap[key] === bMap[key])
}

function sameNumberMap(
  a: Record<string, number> | undefined,
  b: Record<string, number> | undefined,
): boolean {
  const aMap = a || {}
  const bMap = b || {}
  const aKeys = Object.keys(aMap)
  const bKeys = Object.keys(bMap)
  if (aKeys.length !== bKeys.length) return false
  return aKeys.every((key) => aMap[key] === bMap[key])
}

export function saveSpeechOnDevicePrefs(
  next: Partial<SpeechOnDevicePrefs>,
): SpeechOnDevicePrefs {
  const cur = loadSpeechOnDevicePrefs()
  const merged = normalizeSpeechOnDevicePrefs({
    ...cur,
    ...next,
  })
  if (sameSpeechPrefs(cur, merged)) return cur
  if (typeof localStorage !== 'undefined') {
    hostStorageSet(STORAGE_KEY, JSON.stringify(merged))
  }
  emit()
  return merged
}

export function markSpeechPackInstalled(
  packId: string,
  opts?: { select?: boolean },
): SpeechOnDevicePrefs {
  const cur = loadSpeechOnDevicePrefs()
  if (!isOnDeviceSpeechPluginId(packId)) return cur
  const installed = cur.installedPackIds.includes(packId)
    ? cur.installedPackIds
    : [...cur.installedPackIds, packId]
  const patch: Partial<SpeechOnDevicePrefs> = { installedPackIds: installed }
  if (opts?.select === true) {
    if (isOnDeviceAsrPluginId(packId)) patch.speechAsrPluginId = packId
    if (isOnDeviceTtsPluginId(packId)) patch.speechTtsPluginId = packId
  }
  return saveSpeechOnDevicePrefs(patch)
}

/**
 * Replace installed ids with the native list and drop selected on-device
 * plugins that are no longer installed.
 *
 * An empty native list is ignored while prefs still list packs, unless
 * `allowEmpty` (engine confirmed gone). Polling must not treat a glitch
 * as “switch everything to cloud”.
 */
export function reconcileSpeechPacksFromNative(
  nativePackIds: string[],
  opts?: { allowEmpty?: boolean },
): SpeechOnDevicePrefs {
  const installed = [
    ...new Set(
      nativePackIds.filter((id) => isOnDeviceSpeechPluginId(id)),
    ),
  ]
  const cur = loadSpeechOnDevicePrefs()
  if (!installed.length && cur.installedPackIds.length && !opts?.allowEmpty) {
    return cur
  }
  const patch: Partial<SpeechOnDevicePrefs> = { installedPackIds: installed }
  if (
    isOnDeviceAsrPluginId(cur.speechAsrPluginId) &&
    !installed.includes(cur.speechAsrPluginId)
  ) {
    patch.speechAsrPluginId = ''
    patch.pinLocalAsr = false
  }
  if (
    isOnDeviceTtsPluginId(cur.speechTtsPluginId) &&
    !installed.includes(cur.speechTtsPluginId)
  ) {
    patch.speechTtsPluginId = ''
    patch.pinLocalTts = false
  }
  return saveSpeechOnDevicePrefs(patch)
}

export function markSpeechPackRemoved(packId: string): SpeechOnDevicePrefs {
  const cur = loadSpeechOnDevicePrefs()
  const installed = cur.installedPackIds.filter((id) => id !== packId)
  const patch: Partial<SpeechOnDevicePrefs> = { installedPackIds: installed }
  if (cur.speechAsrPluginId === packId) {
    patch.speechAsrPluginId = ''
    patch.pinLocalAsr = false
  }
  if (cur.speechTtsPluginId === packId) {
    patch.speechTtsPluginId = ''
    patch.pinLocalTts = false
  }
  return saveSpeechOnDevicePrefs(patch)
}

export function isOnDeviceAsrSelected(prefs = loadSpeechOnDevicePrefs()): boolean {
  return isOnDeviceAsrPluginId(prefs.speechAsrPluginId)
}

export function isOnDeviceTtsSelected(prefs = loadSpeechOnDevicePrefs()): boolean {
  return isOnDeviceTtsPluginId(prefs.speechTtsPluginId)
}

export function isOnDeviceAsrReady(prefs = loadSpeechOnDevicePrefs()): boolean {
  return (
    isOnDeviceAsrPluginId(prefs.speechAsrPluginId) &&
    prefs.installedPackIds.includes(prefs.speechAsrPluginId)
  )
}

export function isOnDeviceTtsReady(prefs = loadSpeechOnDevicePrefs()): boolean {
  if (
    isSystemTtsPluginId(prefs.speechTtsPluginId) &&
    speechTtsBackendShipped(prefs.speechTtsPluginId)
  ) {
    return true
  }
  return (
    isOnDeviceTtsPluginId(prefs.speechTtsPluginId) &&
    prefs.installedPackIds.includes(prefs.speechTtsPluginId)
  )
}

/** Empty when cloud or pack not installed — do not send as native packId. */
export function selectedOnDeviceAsrPackId(
  prefs = loadSpeechOnDevicePrefs(),
): string {
  return isOnDeviceAsrReady(prefs) ? prefs.speechAsrPluginId : ''
}

export function selectedOnDeviceTtsPackId(
  prefs = loadSpeechOnDevicePrefs(),
): string {
  return isOnDeviceTtsReady(prefs) ? prefs.speechTtsPluginId : ''
}
