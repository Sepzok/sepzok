import { hostStorageGet, hostStorageRemove, hostStorageSet } from '../hostStorage.ts'
import { queueWebglCoreOnDeviceDownload } from '../assetKits/ondevice.ts'
import { notifyStudioDevPrefs } from './devPrefs.ts'
/** Studio flag: user opted into 3D-game platform examples (default off). */

export const ALLOW_HEAVY_PROJECTS_STORAGE_KEY =
  'sepzok.studio.allowHeavyProjects'

const HEAVY_NEED_RE =
  /三维|立体几何|立体游戏|three\.js|threejs|\bwebgl\b|3d\s*演示|(?<!重度\s)(?<!heavy\s)\b3d\b/i

const THREE_LIB_PATH = /(^|\/)lib\/three\.min\.js$/i

export type HeavyResolveSource = {
  optedIn: boolean
  userPrompt?: string | null
  history?: readonly { role: string; content?: string }[] | null
  files?: Record<string, string> | null
}

export function loadAllowHeavyProjects(): boolean {
  try {
    return hostStorageGet(ALLOW_HEAVY_PROJECTS_STORAGE_KEY) === '1'
  } catch {
    return false
  }
}

/** @returns false when storage write failed (quota / private mode). */
export function saveAllowHeavyProjects(on: boolean): boolean {
  try {
    if (on) {
      hostStorageSet(ALLOW_HEAVY_PROJECTS_STORAGE_KEY, '1')
    } else {
      hostStorageRemove(ALLOW_HEAVY_PROJECTS_STORAGE_KEY)
    }
    const ok = loadAllowHeavyProjects() === on
    if (ok && on) queueWebglCoreOnDeviceDownload()
    if (ok) notifyStudioDevPrefs()
    return ok
  } catch {
    return false
  }
}

export function lastUserTextFromHistory(
  history?: readonly { role: string; content?: string }[] | null,
): string {
  if (!history?.length) return ''
  for (let i = history.length - 1; i >= 0; i--) {
    const row = history[i]
    if (row.role !== 'user') continue
    const text = typeof row.content === 'string' ? row.content : ''
    if (text.trim()) return text
  }
  return ''
}

export function textNeedsHeavyProjects(text?: string | null): boolean {
  if (!text) return false
  return HEAVY_NEED_RE.test(text)
}

export function filesNeedHeavyProjects(
  files?: Record<string, string> | null,
): boolean {
  if (!files) return false
  for (const [path, body] of Object.entries(files)) {
    if (THREE_LIB_PATH.test(path)) return true
    if (typeof body !== 'string' || !body) continue
    if (body.includes('WebGLRenderer') || body.includes('THREE.')) return true
  }
  return false
}

/**
 * Opt-in switch or this-turn need for 3D. Does not write the switch.
 * Only this-turn prompt, latest user message, and workspace files — not
 * assistant / system history.
 */
export function resolveAllowHeavyProjects(input: HeavyResolveSource): boolean {
  if (input.optedIn) return true
  if (textNeedsHeavyProjects(input.userPrompt)) return true
  if (textNeedsHeavyProjects(lastUserTextFromHistory(input.history))) return true
  return filesNeedHeavyProjects(input.files)
}

/** Queue on-device WebGL core when this run will use 3D but the switch is off. */
export function primeHeavyProjectAssetsIfNeeded(
  allow: boolean,
  optedIn: boolean,
): void {
  if (allow && !optedIn) queueWebglCoreOnDeviceDownload()
}
