/**
 * Idempotent experience-pack seeding into the local library.
 * Runs once after lists_ready (idle); skips if already present.
 * Uses permanent official-copy installs (no trial expiry).
 *
 * Cold-start list is empty until we have product-valuable offline packs.
 * Platform API demos stay in library/discovery only — do not list them here.
 */

import { listApps } from '../db.ts'
import { hostStorageGet, hostStorageSet } from '../hostStorage.ts'
import {
  copyOfficialTemplate,
  officialCopyTemplateId,
} from '../officialTemplates/copy.ts'

/** Empty = do not auto-install. Add only offline packs with a real user task. */
export const EXPERIENCE_PACK_TEMPLATE_IDS = [] as const

export type ExperiencePackTemplateId =
  (typeof EXPERIENCE_PACK_TEMPLATE_IDS)[number]

export const EXPERIENCE_PACKS_SEEDED_KEY = 'sepzok.experiencePacks.seeded.v1'

export function isExperiencePackTemplateId(
  id: string,
): id is ExperiencePackTemplateId {
  return (EXPERIENCE_PACK_TEMPLATE_IDS as readonly string[]).includes(id)
}

function alreadyHasTemplate(
  apps: Awaited<ReturnType<typeof listApps>>,
  templateId: ExperiencePackTemplateId,
): boolean {
  return apps.some(
    (app) =>
      officialCopyTemplateId(app) === templateId ||
      app.packageKey === templateId,
  )
}

/**
 * Seed missing experience packs. Marks the device done even when every
 * template already exists so cold boots do not re-scan forever.
 * Empty list → no-op (no marker, no listApps).
 */
export async function seedExperiencePacksOnce(): Promise<{
  seeded: ExperiencePackTemplateId[]
  skipped: ExperiencePackTemplateId[]
}> {
  if (EXPERIENCE_PACK_TEMPLATE_IDS.length === 0) {
    return { seeded: [], skipped: [] }
  }

  if (hostStorageGet(EXPERIENCE_PACKS_SEEDED_KEY) === '1') {
    return { seeded: [], skipped: [...EXPERIENCE_PACK_TEMPLATE_IDS] }
  }

  const apps = await listApps()
  const seeded: ExperiencePackTemplateId[] = []
  const skipped: ExperiencePackTemplateId[] = []

  for (const templateId of EXPERIENCE_PACK_TEMPLATE_IDS) {
    if (alreadyHasTemplate(apps, templateId)) {
      skipped.push(templateId)
      continue
    }
    await copyOfficialTemplate(templateId)
    seeded.push(templateId)
  }

  try {
    hostStorageSet(EXPERIENCE_PACKS_SEEDED_KEY, '1')
  } catch {
    /* ignore */
  }

  return { seeded, skipped }
}
