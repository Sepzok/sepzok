/**
 * On-device image pack auto-start: when the pack is installed but not loaded
 * into RAM, load it right before generate. Auto-loaded packs unload after an
 * idle window. Packs the user loads in Settings stay until they release them
 * or the memory policy unloads on background / low memory.
 */
import { appendFacadeLog } from '../../capability/facadeLog.ts'
import {
  canUseOnDeviceImage,
  loadOnDeviceImagePack,
  readOnDeviceImageRuntimeStatus,
  unloadOnDeviceImagePack,
  type ImageOnDeviceRuntimeStatus,
} from './infer.ts'

export const IMAGE_AUTO_UNLOAD_IDLE_MS = 60_000
export const IMAGE_AUTO_UNLOAD_SWEEP_MS = 30_000

const IMAGE_SLOT = 'image.generate'

export function shouldAutoStartImagePack(input: {
  packId: string | undefined
  canUse: boolean
  runtime: ImageOnDeviceRuntimeStatus | null
}): boolean {
  if (!input.packId) return false
  if (!input.canUse) return false
  if (!input.runtime) return false
  return input.runtime.loadedPackId !== input.packId
}

export async function autoStartOnDeviceImagePack(packId: string): Promise<boolean> {
  const canUse = canUseOnDeviceImage()
  const runtime = canUse ? readOnDeviceImageRuntimeStatus() : null
  if (!shouldAutoStartImagePack({ packId, canUse, runtime })) {
    return false
  }
  appendFacadeLog({
    scope: 'autostart',
    level: 'w',
    pluginId: packId,
    slotId: IMAGE_SLOT,
    message: `image pack ${packId} not loaded → auto load`,
  })
  try {
    await loadOnDeviceImagePack(packId)
  } catch (err) {
    appendFacadeLog({
      scope: 'autostart',
      level: 'e',
      pluginId: packId,
      slotId: IMAGE_SLOT,
      message: `image auto load failed`,
      detail: err instanceof Error ? err.message : String(err ?? ''),
    })
    throw err
  }
  appendFacadeLog({
    scope: 'autostart',
    pluginId: packId,
    slotId: IMAGE_SLOT,
    message: `image pack ${packId} loaded`,
  })
  noteAutoLoadedImagePack(packId)
  ensureSweepStarted()
  return true
}

type AutoLoadedEntry = {
  packId: string
  lastUsed: number
}

const autoLoaded = new Map<string, AutoLoadedEntry>()
let sweepTimer: ReturnType<typeof setInterval> | undefined

export function noteAutoLoadedImagePack(packId: string): void {
  autoLoaded.set(packId, { packId, lastUsed: deps.now() })
}

export function noteImagePackUsed(packId: string): void {
  const entry = autoLoaded.get(packId)
  if (entry) entry.lastUsed = deps.now()
}

export function noteImagePackUserManaged(packId: string): void {
  autoLoaded.delete(packId)
}

function ensureSweepStarted(): void {
  if (sweepTimer != null) return
  sweepTimer = setInterval(() => {
    void sweepImageAutoUnloads()
  }, IMAGE_AUTO_UNLOAD_SWEEP_MS)
}

export function stopImageAutoUnloadSweep(): void {
  if (sweepTimer != null) {
    clearInterval(sweepTimer)
    sweepTimer = undefined
  }
}

export type ImageAutoUnloadDeps = {
  canUse: () => boolean
  runtime: () => ImageOnDeviceRuntimeStatus | null
  unload: (packId: string) => unknown
  now: () => number
}

const defaultDeps: ImageAutoUnloadDeps = {
  canUse: () => canUseOnDeviceImage(),
  runtime: () => (canUseOnDeviceImage() ? readOnDeviceImageRuntimeStatus() : null),
  unload: (packId) => unloadOnDeviceImagePack(packId),
  now: () => Date.now(),
}

let deps: ImageAutoUnloadDeps = defaultDeps

export function __setImageAutoUnloadDepsForTests(
  partial: Partial<ImageAutoUnloadDeps> | null,
): void {
  deps = partial ? { ...defaultDeps, ...partial } : defaultDeps
}

export function resetImageAutoUnloadForTests(): void {
  stopImageAutoUnloadSweep()
  autoLoaded.clear()
}

export function sweepImageAutoUnloads(now = deps.now()): string[] {
  const unloaded: string[] = []
  if (!autoLoaded.size) return unloaded
  const canUse = deps.canUse()
  const runtime = canUse ? deps.runtime() : null
  for (const [packId, entry] of [...autoLoaded]) {
    if (now - entry.lastUsed < IMAGE_AUTO_UNLOAD_IDLE_MS) continue
    if (!canUse) continue
    if (runtime?.imageBusy) continue
    try {
      deps.unload(packId)
      autoLoaded.delete(packId)
      unloaded.push(packId)
      appendFacadeLog({
        scope: 'autostart',
        level: 'w',
        pluginId: packId,
        slotId: IMAGE_SLOT,
        message: `image pack ${packId} auto unload after idle`,
        detail: `idleMs=${now - entry.lastUsed}`,
      })
    } catch (err) {
      appendFacadeLog({
        scope: 'autostart',
        level: 'e',
        pluginId: packId,
        slotId: IMAGE_SLOT,
        message: `image auto unload failed`,
        detail: err instanceof Error ? err.message : String(err ?? ''),
      })
    }
  }
  return unloaded
}
