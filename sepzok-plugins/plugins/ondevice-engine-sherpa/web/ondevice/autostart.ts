/**
 * On-device speech pack auto-start: when the wired ASR/TTS pack is installed
 * but not loaded into the native engine, load it right before the first
 * invoke so users stop hitting "尚未加载语音识别/合成模型" and have to go to
 * Settings → 语音 to manually 启用.
 *
 * Auto-loaded packs are NOT pinned: they are unloaded again after an idle
 * window (no recognize/speak use), so memory returns to baseline. Packs the
 * user explicitly loads in Settings stay under the original release rules
 * (background / low-memory only).
 */
import { appendFacadeLog } from '../../../../src/lib/capability/facadeLog.ts'
import { canUseSpeechImeHost, readSpeechImeStatus } from '../../../composition-input/web/imeHost.ts'
import {
  canUseOnDeviceSpeechInfer,
  loadOnDeviceSpeechPack,
  readOnDeviceSpeechRuntimeStatus,
  unloadOnDeviceSpeechPack,
  type SpeechOnDeviceRuntimeStatus,
} from './infer.ts'

export type OnDeviceSpeechDirection = 'asr' | 'tts'

export const SPEECH_AUTO_UNLOAD_IDLE_MS = 60_000
export const SPEECH_AUTO_UNLOAD_SWEEP_MS = 30_000

const SLOT_BY_DIRECTION: Record<OnDeviceSpeechDirection, string> = {
  asr: 'speech.asr',
  tts: 'speech.tts',
}

export function shouldAutoStartSpeechPack(input: {
  packId: string | undefined
  canUse: boolean
  runtime: SpeechOnDeviceRuntimeStatus | null
  direction: OnDeviceSpeechDirection
}): boolean {
  if (!input.packId) return false
  if (!input.canUse) return false
  if (!input.runtime) return false
  const loaded =
    input.direction === 'asr'
      ? input.runtime.loadedAsrPackId
      : input.runtime.loadedTtsPackId
  return loaded !== input.packId
}

/**
 * Load the wired pack when it is installed-but-not-loaded. No-op when already
 * loaded or when the native engine is unavailable. Throws when the load fails.
 * Returns true when it actually started a load.
 */
export async function autoStartOnDeviceSpeechPack(
  packId: string,
  direction: OnDeviceSpeechDirection,
  slotId: string,
): Promise<boolean> {
  const canUse = canUseOnDeviceSpeechInfer()
  const runtime = canUse ? readOnDeviceSpeechRuntimeStatus() : null
  if (!shouldAutoStartSpeechPack({ packId, canUse, runtime, direction })) {
    return false
  }
  appendFacadeLog({
    scope: 'autostart',
    level: 'w',
    pluginId: packId,
    slotId,
    message: `${direction} pack ${packId} not loaded → auto load`,
  })
  try {
    await loadOnDeviceSpeechPack(packId)
  } catch (err) {
    appendFacadeLog({
      scope: 'autostart',
      level: 'e',
      pluginId: packId,
      slotId,
      message: `${direction} auto load failed`,
      detail: err instanceof Error ? err.message : String(err ?? ''),
    })
    throw err
  }
  appendFacadeLog({
    scope: 'autostart',
    pluginId: packId,
    slotId,
    message: `${direction} pack ${packId} loaded`,
  })
  noteAutoLoadedSpeechPack(packId, direction)
  ensureSweepStarted()
  return true
}

// --- idle auto-unload -------------------------------------------------------

type AutoLoadedEntry = {
  packId: string
  direction: OnDeviceSpeechDirection
  lastUsed: number
}

const autoLoaded = new Map<string, AutoLoadedEntry>()
let sweepTimer: ReturnType<typeof setInterval> | undefined

/** Mark a pack as auto-loaded (eligible for idle auto-unload). */
export function noteAutoLoadedSpeechPack(
  packId: string,
  direction: OnDeviceSpeechDirection,
): void {
  autoLoaded.set(packId, { packId, direction, lastUsed: deps.now() })
}

/** Any on-device recognize/speak on this pack resets its idle window. */
export function noteSpeechPackUsed(packId: string): void {
  const entry = autoLoaded.get(packId)
  if (entry) entry.lastUsed = deps.now()
}

/** User loaded/unloaded the pack in Settings — stop auto-managing it. */
export function noteSpeechPackUserManaged(packId: string): void {
  autoLoaded.delete(packId)
}

function ensureSweepStarted(): void {
  if (sweepTimer != null) return
  sweepTimer = setInterval(() => {
    void sweepSpeechAutoUnloads()
  }, SPEECH_AUTO_UNLOAD_SWEEP_MS)
}

export function stopSpeechAutoUnloadSweep(): void {
  if (sweepTimer != null) {
    clearInterval(sweepTimer)
    sweepTimer = undefined
  }
}

export type SpeechAutoUnloadDeps = {
  canUse: () => boolean
  runtime: () => SpeechOnDeviceRuntimeStatus | null
  unload: (packId: string) => unknown
  /** True while the Sepzok IME is the current IME with an open input view. */
  isImeAsrActive: () => boolean
  now: () => number
}

const defaultDeps: SpeechAutoUnloadDeps = {
  canUse: () => canUseOnDeviceSpeechInfer(),
  runtime: () => (canUseOnDeviceSpeechInfer() ? readOnDeviceSpeechRuntimeStatus() : null),
  unload: (packId) => unloadOnDeviceSpeechPack(packId),
  isImeAsrActive: () => isSpeechImeAsrActive(),
  now: () => Date.now(),
}

let deps: SpeechAutoUnloadDeps = defaultDeps

/** Test hook: override native gates / clock. */
export function __setSpeechAutoUnloadDepsForTests(
  partial: Partial<SpeechAutoUnloadDeps> | null,
): void {
  deps = partial ? { ...defaultDeps, ...partial } : defaultDeps
}

/** Test hook: drop auto-loaded tracking + stop the interval. */
export function resetSpeechAutoUnloadForTests(): void {
  stopSpeechAutoUnloadSweep()
  autoLoaded.clear()
}

function isSpeechImeAsrActive(): boolean {
  if (!canUseSpeechImeHost()) return false
  try {
    const snap = readSpeechImeStatus()
    return Boolean(snap?.current && snap.inputViewActive)
  } catch {
    return false
  }
}

/**
 * Unload auto-loaded packs whose idle window has passed. Mirrors the native
 * keepAsr rule: the ASR pack stays loaded while the Sepzok IME is showing an
 * input view (dictation). Returns the pack ids that were unloaded.
 */
export function sweepSpeechAutoUnloads(now = deps.now()): string[] {
  const unloaded: string[] = []
  if (!autoLoaded.size) return unloaded
  const canUse = deps.canUse()
  const runtime = canUse ? deps.runtime() : null
  for (const [packId, entry] of [...autoLoaded]) {
    if (now - entry.lastUsed < SPEECH_AUTO_UNLOAD_IDLE_MS) continue
    if (!canUse) continue
    if (runtime && entry.direction === 'asr' && runtime.asrBusy) continue
    if (runtime && entry.direction === 'tts' && runtime.ttsBusy) continue
    if (entry.direction === 'asr' && deps.isImeAsrActive()) continue
    try {
      deps.unload(packId)
      autoLoaded.delete(packId)
      unloaded.push(packId)
      appendFacadeLog({
        scope: 'autostart',
        level: 'w',
        pluginId: packId,
        slotId: SLOT_BY_DIRECTION[entry.direction],
        message: `${entry.direction} pack ${packId} auto unload after idle`,
        detail: `idleMs=${now - entry.lastUsed}`,
      })
    } catch (err) {
      appendFacadeLog({
        scope: 'autostart',
        level: 'e',
        pluginId: packId,
        slotId: SLOT_BY_DIRECTION[entry.direction],
        message: `${entry.direction} auto unload failed`,
        detail: err instanceof Error ? err.message : String(err ?? ''),
      })
    }
  }
  return unloaded
}
