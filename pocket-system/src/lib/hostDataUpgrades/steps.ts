import {
  deleteUserSkinRecord,
  getUserSkinRecord,
  listApps,
  listUserSkinRecords,
  purgeRetiredMascotRecords,
  putApp,
  putUserSkinRecord,
} from '../db.ts'
import { reportProcessError } from '../diagnostics/reportProcessError.ts'
import { listBusinessApps } from '../homes.ts'
import { hostStorageGet, hostStorageRemove, hostStorageSet } from '../hostStorage.ts'
import { SKIN_FOUC_KEY, SKIN_STORAGE_KEY } from '../skin.ts'
import { planDuplicateRenames } from '../appNames.ts'
import { LEGACY_IDS } from './legacyIds.generated.ts'
import { rewriteLegacyIdsAll } from './rewriters/index.ts'
import type { LegacyIdRow } from './rewriters/types.ts'
import { backfillHostCapabilityRequests } from '../migrateHostCapabilityRequests.ts'
import { backfillUserPackageKeys } from '../migrateUserPackageKeys.ts'
import type { PocketApp } from '../../types.ts'

const LEGACY_PRESET_IDS = [
  'today-workbench',
  'zhuanchang',
  'ai-chat',
  'story-local',
] as const

export type HostDataUpgradeStep = {
  /** Version this step upgrades *to* (1-based ladder). */
  to: number
  id: string
  up: () => Promise<{ dirty: boolean }>
}

async function upLegacyPresetOrigins(): Promise<{ dirty: boolean }> {
  try {
    const { legacyPresetOrigin } = await import('../officialTemplates/index.ts')
    const apps = await listBusinessApps()
    let wrote = 0
    for (const app of apps) {
      if (
        app.presetId &&
        (LEGACY_PRESET_IDS as readonly string[]).includes(app.presetId) &&
        !app.origin
      ) {
        const next: PocketApp = {
          ...app,
          origin: legacyPresetOrigin(app.presetId),
          updatedAt: Date.now(),
        }
        await putApp(next)
        wrote += 1
      }
    }
    return { dirty: wrote > 0 }
  } catch (error) {
    reportProcessError(error, {
      kind: 'host',
      tags: ['host-data-upgrade', 'legacy-preset-origins'],
    })
    throw error
  }
}

async function upHostCapabilityRequests(): Promise<{ dirty: boolean }> {
  const updated = await backfillHostCapabilityRequests()
  return { dirty: updated > 0 }
}

async function upUserPackageKeys(): Promise<{ dirty: boolean }> {
  const updated = await backfillUserPackageKeys()
  return { dirty: updated > 0 }
}

const RETIRED_MASCOT_STORAGE_KEYS = [
  'sepzok.mascot.id',
  'sepzok.mascot.appMessages',
  'sepzok.mascot.interactAt',
  'sepzok.mascot.interactAt.home',
  'sepzok.mascot.interactAt.studio',
  'sepzok.mascot.orbitSlots.v1',
  'sepzok.mascot.restoreScale.v1',
  'sepzok.mascot.scale.v1',
  'sepzok.mascot.seatHelp.dismissed',
  'sepzok.mascot.seatLock.v1',
  'sepzok.mascot.studioCoach.v1',
  'sepzok.mascot.switcher.v1',
  'sepzok.home.mascot.docked.v1',
  'sepzok.home.mascot.docked.v2',
  'sepzok.home.mascot.pos',
  'sepzok.studio.mascotChrome.pos',
  'sepzok.studio.mascotBubble.snooze',
] as const

async function upRetireMascotData(): Promise<{ dirty: boolean }> {
  for (const key of RETIRED_MASCOT_STORAGE_KEYS) hostStorageRemove(key)
  await purgeRetiredMascotRecords()
  return { dirty: false }
}

export type { LegacyIdRow } from './rewriters/types.ts'

/**
 * Rewrite stored official-template ids from a legacy table. Covers every
 * origin that records a templateId (official copy, trial, legacy preset).
 */
export async function rewriteLegacyOfficialTemplateIds(
  table: readonly LegacyIdRow[],
): Promise<{ dirty: boolean }> {
  const renamed = new Map<string, string>()
  for (const row of table) {
    if (row.kind === 'officialTemplate') renamed.set(row.from, row.to)
  }
  if (renamed.size === 0) return { dirty: false }
  try {
    const apps = await listApps()
    let wrote = 0
    for (const app of apps) {
      const origin = app.origin
      if (!origin) continue
      const next = renamed.get(origin.templateId)
      if (!next) continue
      await putApp({
        ...app,
        origin: { ...origin, templateId: next },
        updatedAt: Date.now(),
      })
      wrote += 1
    }
    return { dirty: wrote > 0 }
  } catch (error) {
    reportProcessError(error, {
      kind: 'host',
      tags: ['host-data-upgrade', 'legacy-official-template-ids'],
    })
    throw error
  }
}

async function upLegacyOfficialTemplateIds(): Promise<{ dirty: boolean }> {
  return rewriteLegacyOfficialTemplateIds(LEGACY_IDS)
}

/** Rewrite one id string inside a JSON-or-plain stored value. Returns null when it does not match. */
function rewriteStoredSkinId(raw: string, renamed: Map<string, string>): string | null {
  const direct = renamed.get(raw)
  if (direct) return direct
  try {
    const parsed = JSON.parse(raw) as unknown
    if (parsed && typeof parsed === 'object') {
      const id = (parsed as { id?: unknown }).id
      if (typeof id === 'string' && renamed.has(id)) {
        return JSON.stringify({ ...parsed, id: renamed.get(id) })
      }
    }
  } catch {
    /* plain value that is not JSON */
  }
  return null
}

/**
 * Rewrite stored user-skin ids from a legacy table: the skin records themselves,
 * the selected skin, and the first-paint cache. Runs once (step tip).
 */
export async function rewriteLegacyUserSkinIds(
  table: readonly LegacyIdRow[],
): Promise<{ dirty: boolean }> {
  const renamed = new Map<string, string>()
  for (const row of table) {
    if (row.kind === 'userSkin') renamed.set(row.from, row.to)
  }
  if (renamed.size === 0) return { dirty: false }
  try {
    let wrote = 0
    for (const record of await listUserSkinRecords()) {
      const next = renamed.get(record.id)
      if (!next) continue
      // Target already present: keep it and drop the legacy duplicate.
      if (!(await getUserSkinRecord(next))) {
        await putUserSkinRecord({ ...record, id: next, updatedAt: Date.now() })
      }
      await deleteUserSkinRecord(record.id)
      wrote += 1
    }
    for (const key of [SKIN_STORAGE_KEY, SKIN_FOUC_KEY]) {
      const raw = hostStorageGet(key)
      if (!raw) continue
      const rewritten = rewriteStoredSkinId(raw, renamed)
      if (rewritten == null) continue
      hostStorageSet(key, rewritten)
      wrote += 1
    }
    return { dirty: wrote > 0 }
  } catch (error) {
    reportProcessError(error, {
      kind: 'host',
      tags: ['host-data-upgrade', 'legacy-user-skin-ids'],
    })
    throw error
  }
}

async function upLegacyUserSkinIds(): Promise<{ dirty: boolean }> {
  return rewriteLegacyUserSkinIds(LEGACY_IDS)
}

async function upLegacyIds(): Promise<{ dirty: boolean }> {
  return rewriteLegacyIdsAll(LEGACY_IDS)
}

/**
 * Apps saved before names were unique can share one. The oldest keeps the
 * name; the others are numbered (「记账」「记账 2」), as a new write would.
 */
async function upUniqueAppNames(): Promise<{ dirty: boolean }> {
  const apps = await listApps()
  const renames = planDuplicateRenames(apps)
  const byId = new Map(apps.map((a) => [a.id, a]))
  for (const { id, name } of renames) {
    await putApp({ ...byId.get(id)!, name })
  }
  return { dirty: renames.length > 0 }
}

/**
 * Ordered host-data upgrades. Append with `to: HOST_DATA_UPGRADE_VERSION`
 * after bumping the tip in version.ts.
 */
export const HOST_DATA_UPGRADE_STEPS: readonly HostDataUpgradeStep[] = [
  { to: 1, id: 'legacy-preset-origins', up: upLegacyPresetOrigins },
  { to: 2, id: 'host-capability-requests', up: upHostCapabilityRequests },
  { to: 3, id: 'user-package-keys', up: upUserPackageKeys },
  { to: 4, id: 'retire-mascot-data', up: upRetireMascotData },
  { to: 5, id: 'legacy-official-template-ids', up: upLegacyOfficialTemplateIds },
  { to: 6, id: 'legacy-user-skin-ids', up: upLegacyUserSkinIds },
  { to: 7, id: 'legacy-ids', up: upLegacyIds },
  { to: 8, id: 'unique-app-names', up: upUniqueAppNames },
]
