import type { AppFileMap } from '../../types.ts'
import type { AppSpec } from './appSpec.ts'
import type { CreatePlan } from './createPlan.ts'
import { isEmptyStarterApp } from './emptyStarter.ts'
import {
  createPlanEdition,
  createPlanFeatureItems,
  createPlanQualityError,
  hasUsableCreatePlan,
  mergePreservedCreatePlan,
  shouldReplaceCreatePlan,
} from './createPlan.ts'
import {
  parseAppSpecMarkdown,
  parseCreatePlanMarkdown,
  serializeAppSpecMarkdown,
  serializeCreatePlanMarkdown,
} from './createPlanMarkdown.ts'
import {
  isPlanRunPath,
  isPlanSpecPath,
  PLAN_SPEC_PATH,
  planRunEdition,
  planRunPath,
} from './planFiles.ts'
import { prunePlanEditionFiles } from './planArchive.ts'

function createPlanHasPersistableItems(plan: CreatePlan | null | undefined): boolean {
  return Boolean(
    plan && createPlanFeatureItems(plan).some((row) => row.label.trim()),
  )
}

export function syncPlanDocumentsToFiles(
  files: AppFileMap | undefined,
  plan: CreatePlan | null | undefined,
  spec?: AppSpec | null,
): AppFileMap {
  const next: AppFileMap = { ...(files || {}) }
  if (plan && createPlanHasPersistableItems(plan)) {
    const path = planRunPath(createPlanEdition(plan))
    const existing = next[path]
    const existingPlan =
      typeof existing === 'string' && existing.trim()
        ? parseCreatePlanMarkdown(existing, plan)
        : undefined
    if (shouldReplaceCreatePlan(existingPlan, plan)) {
      next[path] = serializeCreatePlanMarkdown(plan)
    }
  }
  if (spec) {
    next[PLAN_SPEC_PATH] = serializeAppSpecMarkdown(spec)
  }
  return plan ? prunePlanEditionFiles(next, createPlanEdition(plan)) : next
}

function latestPlanRunEdition(files: AppFileMap): number {
  let max = 1
  for (const path of Object.keys(files)) {
    const n = planRunEdition(path)
    if (n != null && n > max) max = n
  }
  return max
}

export function hydrateCreatePlanFromFiles(
  files: AppFileMap | undefined,
  current?: CreatePlan | null,
): CreatePlan | undefined {
  if (!files) return current || undefined
  const edition =
    current != null ? createPlanEdition(current) : latestPlanRunEdition(files)
  const body = files[planRunPath(edition)]
  if (typeof body !== 'string' || !body.trim()) return current || undefined
  const parsed = parseCreatePlanMarkdown(body, current)
  return mergePreservedCreatePlan(current, parsed) ?? current ?? undefined
}

export function hydrateAppSpecFromFiles(
  files: AppFileMap | undefined,
  current?: AppSpec | null,
): AppSpec | undefined {
  const body = files?.[PLAN_SPEC_PATH]
  if (typeof body !== 'string' || !body.trim()) return current || undefined
  return parseAppSpecMarkdown(body) || current || undefined
}

/** Apply a written plan document onto workspace meta. Returns an error to reject the write. */
export function planFileWriteError(
  path: string,
  body: string,
  current: CreatePlan | null | undefined,
  locale: 'zh-CN' | 'en',
  pitchTexts?: Array<string | undefined | null>,
): string | null {
  if (isPlanSpecPath(path)) return null
  if (!isPlanRunPath(path)) return null
  const parsed = parseCreatePlanMarkdown(body, current)
  const edition = planRunEdition(path)
  if (edition) parsed.edition = edition
  return createPlanQualityError(parsed, locale, pitchTexts)
}

export function applyPlanDocumentToMeta(input: {
  path: string
  body: string
  createPlan?: CreatePlan | null
  appSpec?: AppSpec | null
}): { createPlan?: CreatePlan; appSpec?: AppSpec } {
  if (isPlanSpecPath(input.path)) {
    return {
      createPlan: input.createPlan || undefined,
      appSpec: parseAppSpecMarkdown(input.body) || input.appSpec || undefined,
    }
  }
  if (isPlanRunPath(input.path)) {
    const parsed = parseCreatePlanMarkdown(input.body, input.createPlan)
    const edition = planRunEdition(input.path)
    if (edition) parsed.edition = edition
    return {
      createPlan:
        mergePreservedCreatePlan(input.createPlan, parsed) ??
        input.createPlan ??
        undefined,
      appSpec: input.appSpec || undefined,
    }
  }
  return {
    createPlan: input.createPlan || undefined,
    appSpec: input.appSpec || undefined,
  }
}

export function createPlanHasRunnableBody(plan: CreatePlan | null | undefined): boolean {
  return hasUsableCreatePlan(plan)
}

export function stampPlanFilesOnApp<
  T extends { files?: AppFileMap; createPlan?: CreatePlan; appSpec?: AppSpec },
>(app: T): T {
  const files = syncPlanDocumentsToFiles(app.files, app.createPlan, app.appSpec)
  if (files === app.files) return app
  return { ...app, files }
}

/**
 * Empty-starter runs must carry the usable checklist in `plans/<n>.md`.
 * A leftover one-line file in the payload shadows the disk copy and drops
 * the native phase back to draft, so app-file writes stay closed.
 */
export function syncUsablePlanOntoEmptyStarter<
  T extends { files?: AppFileMap; createPlan?: CreatePlan | null },
>(app: T): T {
  if (!isEmptyStarterApp(app.files)) return app
  const hydrated =
    hydrateCreatePlanFromFiles(app.files, app.createPlan) || app.createPlan || undefined
  const withPlan =
    hydrated && hydrated !== app.createPlan
      ? { ...app, createPlan: hydrated }
      : app
  if (!hasUsableCreatePlan(withPlan.createPlan)) return withPlan
  return stampPlanFilesOnApp(withPlan)
}

function writeCreatePlanRunFile(
  files: AppFileMap,
  plan: CreatePlan | null | undefined,
): AppFileMap {
  if (!plan || !createPlanHasPersistableItems(plan)) return files
  return {
    ...files,
    [planRunPath(createPlanEdition(plan))]: serializeCreatePlanMarkdown(plan),
  }
}

/**
 * Write the current `plans/<n>.md`. When `prior` is an older edition, keep that
 * file too so the version menu can open 蓝图 / 第 1 版 after a bump.
 */
export function persistCreatePlanFile(
  files: AppFileMap,
  plan: CreatePlan | null | undefined,
  prior?: CreatePlan | null,
): AppFileMap {
  let next = files
  if (
    prior &&
    plan &&
    createPlanEdition(plan) > createPlanEdition(prior)
  ) {
    next = writeCreatePlanRunFile(next, prior)
  }
  next = writeCreatePlanRunFile(next, plan)
  return plan ? prunePlanEditionFiles(next, createPlanEdition(plan)) : next
}

export function persistAppSpecFile(
  files: AppFileMap,
  spec: AppSpec | null | undefined,
): AppFileMap {
  if (!spec) return files
  return {
    ...files,
    [PLAN_SPEC_PATH]: serializeAppSpecMarkdown(spec),
  }
}
