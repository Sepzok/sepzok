import type { AppFileMap } from '../../types.ts'
import type { AppSpec } from './appSpec.ts'
import { createPlanEdition, type CreatePlan } from './createPlan.ts'
import { parseCreatePlanMarkdown } from './createPlanMarkdown.ts'
import { planRunEdition, planRunPath } from './planFiles.ts'

export const PLAN_VERSION_CAP = 8

export type CreatePlanArchivePlanEntry = {
  kind: 'plan'
  edition: number
  current: boolean
  plan: CreatePlan | null
}

export type CreatePlanArchiveSpecEntry = {
  kind: 'spec'
  spec: AppSpec
}

export type CreatePlanArchiveEntry =
  | CreatePlanArchivePlanEntry
  | CreatePlanArchiveSpecEntry

export type CreatePlanArchive = {
  currentEdition: number
  current: CreatePlanArchivePlanEntry
  history: CreatePlanArchivePlanEntry[]
  spec: CreatePlanArchiveSpecEntry | null
}

/** Past editions. The current edition stays on the floor. */
export function createPlanArchiveBrowsable(
  archive: CreatePlanArchive,
): CreatePlanArchiveEntry[] {
  return [...archive.history, ...(archive.spec ? [archive.spec] : [])]
}

/**
 * Floor shows the current edition. History is other `plans/<n>.md`.
 * No separate blueprint row.
 */
export function listCreatePlanArchive(
  files: AppFileMap | undefined,
  plan: CreatePlan | null | undefined,
  _spec?: AppSpec | null,
): CreatePlanArchive {
  const currentEdition = createPlanEdition(plan)
  const current: CreatePlanArchivePlanEntry = {
    kind: 'plan',
    edition: currentEdition,
    current: true,
    plan: plan ?? null,
  }

  const history: CreatePlanArchivePlanEntry[] = []
  if (files) {
    const editions = new Set<number>()
    for (const path of Object.keys(files)) {
      const n = planRunEdition(path)
      if (n == null || n === currentEdition) continue
      editions.add(n)
    }
    for (const n of [...editions].sort((a, b) => b - a)) {
      const body = files[planRunPath(n)]
      if (typeof body !== 'string' || !body.trim()) continue
      const parsed = parseCreatePlanMarkdown(body)
      parsed.edition = n
      history.push({
        kind: 'plan',
        edition: n,
        current: false,
        plan: parsed,
      })
    }
  }

  return { currentEdition, current, history, spec: null }
}

/** Keep at most `cap` plan edition files (`plans/<n>.md`), always keeping `currentEdition`. */
export function prunePlanEditionFiles(
  files: AppFileMap,
  currentEdition: number,
  cap = PLAN_VERSION_CAP,
): AppFileMap {
  const editions: number[] = []
  for (const path of Object.keys(files)) {
    const n = planRunEdition(path)
    if (n != null) editions.push(n)
  }
  if (editions.length <= cap) return files
  const sorted = [...new Set(editions)].sort((a, b) => b - a)
  const keep = new Set<number>()
  if (sorted.includes(currentEdition)) keep.add(currentEdition)
  for (const n of sorted) {
    if (keep.size >= cap) break
    keep.add(n)
  }
  const next: AppFileMap = {}
  for (const [path, body] of Object.entries(files)) {
    const n = planRunEdition(path)
    if (n != null && !keep.has(n)) continue
    next[path] = body
  }
  return next
}

/**
 * Restore an archived plan as the new live edition so the current edition stays
 * preserved in `plans/<cur>.md` and can also be revisited.
 */
export function restorePlanFromArchive(
  currentPlan: CreatePlan | null | undefined,
  targetPlan: CreatePlan,
  now = Date.now(),
): CreatePlan {
  const curEdition = createPlanEdition(currentPlan)
  const targetEdition = createPlanEdition(targetPlan)
  const nextEdition = Math.max(curEdition, targetEdition) + 1
  const nextRevision = (currentPlan?.revision ?? targetPlan.revision ?? 0) + 1
  const items = targetPlan.items.map((item) => ({ ...item }))
  const groups = targetPlan.groups?.map((g) => ({
    ...g,
    items: g.items.map((item) => ({ ...item })),
  }))
  return {
    ...targetPlan,
    items,
    ...(groups ? { groups } : {}),
    edition: nextEdition,
    editionSealedAt: undefined,
    editionRewritePending: undefined,
    previewStatus: 'todo',
    revision: nextRevision,
    updatedAt: now,
    seenRevision: nextRevision,
    submittedRevision: nextRevision,
  }
}
