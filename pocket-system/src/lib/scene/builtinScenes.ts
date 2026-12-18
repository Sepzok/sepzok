import type { PocketScene } from './types'
import { dedupeAppsByIdentity } from '../appsDedupe'
import { t } from '../i18n/runtime.ts'
import { purgeRetiredLegacyChrome } from '../retireLegacyChrome'
import { setActiveSceneId, getActiveSceneId } from './activeScene'
import { getActiveHomeAppId } from '../settings'
import { ensureDefaultLayout } from '../layout'
import { syncHomeScenes } from './homeScenes'

type BuiltinSceneTemplate = Omit<PocketScene, 'id' | 'createdAt' | 'updatedAt'>

/**
 * Builtin compose templates (阅读书房 / 交付台 / 教师工作日) are retired.
 * Factory domain apps must not be reinstalled here.
 */
export function getBuiltinScenes(): BuiltinSceneTemplate[] {
  return []
}

/** Localized at access time (Proxy) so locale switches refresh names. */
export const BUILTIN_SCENES: BuiltinSceneTemplate[] = new Proxy(
  [] as BuiltinSceneTemplate[],
  {
    get(_target, prop, _receiver) {
      const list = getBuiltinScenes()
      const value = Reflect.get(list, prop, list)
      return typeof value === 'function' ? (value as Function).bind(list) : value
    },
  },
)

export async function ensureBuiltinScenes(): Promise<PocketScene[]> {
  await purgeRetiredLegacyChrome()
  await dedupeAppsByIdentity()
  const homeScenes = await syncHomeScenes()
  ensureDefaultLayout()
  const activeId = getActiveSceneId()
  if (activeId && !homeScenes.some((s) => s.id === activeId)) {
    setActiveSceneId(null)
  }
  return homeScenes
}

function resolveDefaultScene(
  homeScenes: PocketScene[],
  compose: PocketScene[],
): PocketScene | undefined {
  const homeAppId = getActiveHomeAppId()
  const byHome = homeAppId
    ? homeScenes.find((s) => s.homeAppId === homeAppId)
    : undefined
  if (byHome) return byHome
  return (
    homeScenes.find((s) => s.homePresetId === 'home-v1') ||
    compose[0] ||
    homeScenes[0]
  )
}

/**
 * Resolve the active atomic scene, or null when in free-mix
 * (layout + appearance without a locked scene).
 */
export async function ensureActiveScene(): Promise<PocketScene | null> {
  const scenes = await ensureBuiltinScenes()
  const activeId = getActiveSceneId()
  if (!activeId) return null
  const hit = scenes.find((s) => s.id === activeId)
  if (hit && (hit.kind === 'home' || hit.kind === 'compose')) {
    return hit
  }
  setActiveSceneId(null)
  return null
}

/** Require an atomic scene (compose agent / wires). Free-mix → error. */
export async function requireActiveScene(): Promise<PocketScene> {
  const hit = await ensureActiveScene()
  if (hit) return hit
  const scenes = await ensureBuiltinScenes()
  const homes = scenes.filter((s) => s.kind === 'home')
  const compose = scenes.filter((s) => s.kind === 'compose')
  const preferred = resolveDefaultScene(homes, compose)
  if (!preferred) throw new Error(t('library.error.noBuiltinScene'))
  setActiveSceneId(preferred.id)
  return preferred
}
