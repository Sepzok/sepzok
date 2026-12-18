import {
  createHomeApp,
  getHomePresetMeta,
  HOME_PRESETS,
  restoreHomeAppFiles,
} from './presets/homes/catalog'
import { t } from './i18n/runtime.ts'
import { getApp, listApps, putApp } from './db'
import {
  HEAVY_BIZ_PRESET_IDS,
  isHeavyBizPreset,
} from './presets/heavyBizPresets'
import { loadAllowHeavyProjects } from './studio/heavyProjects'

export { HEAVY_BIZ_PRESET_IDS, isHeavyBizPreset }
import {
  getActiveHomeAppId,
  getDefaultHomePresetId,
  setActiveHomeAppId,
} from './settings'
import type { AppSummary, HomePresetId, PocketApp } from '../types'
import { isTrialApp } from './officialTemplates/trial.ts'

export { HOME_PRESETS }

export function isHomeApp(app: Pick<PocketApp, 'role' | 'presetId'>): boolean {
  return app.role === 'home' || Boolean(app.presetId?.startsWith('home-'))
}

export function toAppSummary(app: PocketApp): AppSummary {
  return {
    id: app.id,
    name: app.name,
    description: app.description,
    updatedAt: app.updatedAt,
    presetId: app.presetId,
    icon: app.icon,
    category: app.category?.trim() || undefined,
    ...(app.quickActions?.length ? { quickActions: app.quickActions } : {}),
  }
}

export async function listBusinessApps(): Promise<PocketApp[]> {
  const all = await listApps()
  return all.filter((a) => !isHomeApp(a) && !isTrialApp(a))
}

export async function listHomeApps(): Promise<PocketApp[]> {
  const all = await listApps()
  return all.filter((a) => isHomeApp(a))
}

/** Ensure default home exists and activeHomeAppId points at a valid home. */
export async function ensureActiveHome(): Promise<PocketApp> {
  const homes = await listHomeApps()
  const activeId = getActiveHomeAppId()
  if (activeId) {
    const full = await getApp(activeId)
    if (full && isHomeApp(full)) {
      setActiveHomeAppId(full.id)
      return full
    }
  }
  if (homes.length) {
    const full = await getApp(homes[0].id)
    if (full && isHomeApp(full)) {
      setActiveHomeAppId(full.id)
      return full
    }
  }
  const presetId = getDefaultHomePresetId() as HomePresetId
  const home = createHomeApp(presetId)
  await putApp(home)
  setActiveHomeAppId(home.id)
  return home
}

export async function switchHomePreset(presetId: HomePresetId): Promise<PocketApp> {
  const meta = getHomePresetMeta(presetId)
  if (!meta) throw new Error(t('errors.homes.unknownHomePreset', { presetId }))
  const existing = await getApp(meta.appId)
  const next = existing
    ? restoreHomeAppFiles({ ...existing, presetId, role: 'home' })
    : createHomeApp(presetId)
  await putApp(next)
  setActiveHomeAppId(next.id)
  return next
}

export async function restoreActiveHomePreset(): Promise<PocketApp> {
  const home = await ensureActiveHome()
  const presetId = (home.presetId || getDefaultHomePresetId()) as HomePresetId
  return switchHomePreset(presetId)
}

/**
 * Home host `installPreset` = always copy official template to a new personal app.
 * Never installs the official template body as a shared preset singleton.
 */
export async function installBizPreset(
  presetId: string,
): Promise<PocketApp> {
  if (isHeavyBizPreset(presetId) && !loadAllowHeavyProjects()) {
    throw new Error(t('errors.homes.heavyPresetDenied', { presetId }))
  }

  const { copyOfficialTemplate, getOfficialTemplate } = await import(
    './officialTemplates/index.ts'
  )
  const templateId =
    presetId === 'webgl-scene-lite'
      ? 'webgl-lite'
      : presetId === 'webgl-scene-full'
        ? 'webgl-full'
        : presetId === 'webgl-scene-character'
          ? 'webgl-character'
          : presetId === 'webgl-scene-game'
            ? 'webgl-game'
            : presetId === 'webgl-scene-royale'
              ? 'webgl-royale'
              : presetId === 'webgl-scene-moba'
                ? 'webgl-moba'
                : presetId

  if (getOfficialTemplate(templateId)) {
    return copyOfficialTemplate(templateId)
  }

  throw new Error(t('errors.homes.unknownBizPreset', { presetId }))
}

/**
 * Official templates are no longer pre-installed as personal apps.
 * One-time: stamp origin on leftover preinstalls (host-data upgrade step 1).
 */
export async function migrateLegacyPresetOriginsOnce(): Promise<{
  apps: PocketApp[]
  wrote: number
}> {
  const { runHostDataUpgrades } = await import('./hostDataUpgrades/run.ts')
  const result = await runHostDataUpgrades()
  return { apps: [], wrote: result.dirty ? 1 : 0 }
}
