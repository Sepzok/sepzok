import { rewriteOfficialAppId } from '../officialAppIds.ts'
import { newId } from '../id.ts'
import {
  ATOMIC_HOME_SCENE_SEEDS,
  hasAtomicHomeScene,
  isFreeHomePreset,
  layoutFromHomeAppId,
  layoutFromHomePreset,
  setLayoutId,
} from '../layout'
import {
  createHomeApp,
  getHomeFiles,
  getHomePresetMeta,
  HOME_PRESETS,
} from '../presets/homes/catalog'
import { getApp, listApps, putApp } from '../db'
import { setActiveHomeAppId } from '../settings'
import {
  loadSkinId,
  setSkinId,
  skinIdFromHomeAppId,
  skinIdFromHomePreset,
  type SkinId,
} from '../skin'
import { findUserSkinByHomeAppId } from '../userSkins'
import type { HomePresetId, PocketApp } from '../../types'
import { deleteScene, getSceneByKey, putScene } from './sceneDb'
import { setActiveSceneId } from './activeScene'
import type { PocketScene } from './types'

export function homeSceneKeyFromPreset(presetId: string): string {
  return `pocket.scene.home.${presetId}`
}

export function homeSceneKeyFromAppId(homeAppId: string): string {
  return `pocket.scene.home.app.${homeAppId}`
}

function resolveBuiltinSkinId(
  presetId?: string,
  homeAppId?: string,
): string | undefined {
  if (presetId) {
    const fromPreset = skinIdFromHomePreset(presetId)
    if (fromPreset) return fromPreset
  }
  if (homeAppId) return skinIdFromHomeAppId(homeAppId)
  return undefined
}

/** Pure builder for builtin home preset → atomic scene (layout + paired skin). */
export function buildHomeSceneFromPreset(
  presetId: HomePresetId,
  homeAppId: string,
  name: string,
  description: string,
  existing?: PocketScene,
  skinId?: string,
): PocketScene {
  const now = Date.now()
  const paired =
    skinId || resolveBuiltinSkinId(presetId, homeAppId) || existing?.skinId
  return {
    id: existing?.id || newId('scene'),
    name,
    description,
    sceneKey: homeSceneKeyFromPreset(presetId),
    kind: 'home',
    homePresetId: presetId,
    homeAppId,
    skinId: paired,
    depends: [],
    slots: [],
    wires: [],
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
  }
}

export function buildHomeSceneFromApp(
  home: PocketApp,
  existing?: PocketScene,
  skinId?: string,
): PocketScene {
  const now = Date.now()
  const presetId =
    typeof home.presetId === 'string' && home.presetId.startsWith('home-')
      ? (home.presetId as HomePresetId)
      : undefined
  const sceneKey = presetId
    ? homeSceneKeyFromPreset(presetId)
    : homeSceneKeyFromAppId(home.id)
  const paired =
    skinId ||
    resolveBuiltinSkinId(presetId, home.id) ||
    existing?.skinId
  return {
    id: existing?.id || newId('scene'),
    name: home.name,
    description: home.description || '',
    sceneKey,
    kind: 'home',
    homePresetId: presetId,
    homeAppId: home.id,
    skinId: paired,
    depends: [],
    slots: [],
    wires: [],
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
  }
}

/** Ensure builtin home apps exist; patch home-v1 CSS overflow fix when missing. */
export async function ensureBuiltinHomeApps(): Promise<PocketApp[]> {
  const out: PocketApp[] = []
  for (const meta of HOME_PRESETS) {
    let home = await getApp(meta.appId)
    if (!home) {
      home = createHomeApp(meta.presetId)
      await putApp(home)
    } else if (
      meta.presetId === 'home-v1' &&
      !(home.files['styles.css'] || '').includes('min-width: 0')
    ) {
      const bundled = getHomeFiles(meta.presetId)
      home = {
        ...home,
        files: { ...home.files, 'styles.css': bundled['styles.css'] },
        updatedAt: Date.now(),
      }
      await putApp(home)
    }
    out.push(home)
  }
  return out
}

/**
 * Upsert optional atomic home scene bundles + user home apps.
 * Layout-only presets (mixable, no atomic seed) are not listed as scenes;
 * curated atomic seeds (v2/v4/v6) remain selectable as scene bundles.
 */
export async function syncHomeScenes(): Promise<PocketScene[]> {
  await ensureBuiltinHomeApps()
  const apps = await listApps()
  const homes = apps.filter(
    (a) => a.role === 'home' || Boolean(a.presetId?.startsWith('home-')),
  )
  const seenKeys = new Set<string>()
  const out: PocketScene[] = []

  for (const seed of ATOMIC_HOME_SCENE_SEEDS) {
    const presetMeta = getHomePresetMeta(seed.homePresetId)
    if (!presetMeta) continue
    const key = seed.sceneKey
    seenKeys.add(key)
    const existing = await getSceneByKey(key)
    const scene = buildHomeSceneFromPreset(
      seed.homePresetId,
      seed.homeAppId,
      presetMeta.name,
      presetMeta.description,
      existing,
      seed.skinId,
    )
    await putScene(scene)
    out.push(scene)
  }

  // Drop legacy auto-scenes for layout-only presets (not atomic seeds).
  for (const meta of HOME_PRESETS) {
    if (!isFreeHomePreset(meta.presetId)) continue
    const key = homeSceneKeyFromPreset(meta.presetId)
    const legacy = await getSceneByKey(key)
    if (legacy) await deleteScene(legacy.id)
  }

  for (const home of homes) {
    const meta = home.presetId ? getHomePresetMeta(home.presetId) : undefined
    if (meta && meta.appId === home.id) {
      // Builtin preset apps: atomics upserted above; others are free-mix layouts.
      continue
    }
    if (home.presetId && isFreeHomePreset(home.presetId)) continue
    if (home.presetId && hasAtomicHomeScene(home.presetId)) continue
    const key = home.presetId?.startsWith('home-')
      ? homeSceneKeyFromPreset(home.presetId)
      : homeSceneKeyFromAppId(home.id)
    if (seenKeys.has(key)) continue
    seenKeys.add(key)
    const existing = await getSceneByKey(key)
    const userSkin = await findUserSkinByHomeAppId(home.id)
    const scene = buildHomeSceneFromApp(
      home,
      existing,
      userSkin?.id || existing?.skinId,
    )
    await putScene(scene)
    out.push(scene)
  }

  return out
}

export function sceneIdForHomeApp(
  homeAppId: string,
  scenes: PocketScene[],
): string | null {
  const current = rewriteOfficialAppId(homeAppId)
  return (
    scenes.find(
      (s) =>
        s.kind === 'home' &&
        (s.homeAppId === homeAppId || s.homeAppId === current),
    )?.id ?? null
  )
}

async function applySceneSkin(skinId: string | undefined): Promise<void> {
  if (!skinId) return
  if (loadSkinId() === skinId) return
  // Apply chrome without going through selectAppearance (must not clear scene).
  const { getSkinMeta, isBuiltinSkinId, isUserSkinId } = await import('../skin')
  const { hydrateUserSkins } = await import('../userSkins')
  if (isBuiltinSkinId(skinId)) {
    setSkinId(skinId as SkinId, getSkinMeta(skinId as SkinId))
    return
  }
  if (isUserSkinId(skinId)) {
    await hydrateUserSkins()
    setSkinId(skinId as SkinId, getSkinMeta(skinId as SkinId))
  }
}

/**
 * Activate an atomic scene (layout + appearance locked together).
 * - Sets activeSceneId
 * - Applies scene.skinId (chrome)
 * - home scenes also switch home + layout id
 * - compose scenes only change scene id (+ optional skin)
 */
export async function selectScene(scene: PocketScene): Promise<void> {
  setActiveSceneId(scene.id)
  await applySceneSkin(scene.skinId)

  if (scene.kind !== 'home') return

  const layout =
    layoutFromHomePreset(scene.homePresetId) ||
    layoutFromHomeAppId(scene.homeAppId)
  if (layout) setLayoutId(layout.id)

  if (scene.homeAppId) {
    const home = await getApp(scene.homeAppId)
    if (home && (home.role === 'home' || home.presetId?.startsWith('home-'))) {
      setActiveHomeAppId(home.id)
      return
    }
  }

  if (scene.homePresetId) {
    const { switchHomePreset } = await import('../homes')
    await switchHomePreset(scene.homePresetId as HomePresetId)
  }
}
