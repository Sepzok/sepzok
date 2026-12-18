import type { AppFileMap } from '../../types.ts'
import { isEmptyStarterApp } from './emptyStarter.ts'
import type {
  CreatePlanItemStatus,
  CreatePlanItem,
  CreatePlan,
} from './createPlanTypes.ts'
import {
  isCreatePlanItemStatus,
  createPlanRegionGroups,
  createPlanFeatureItems,
} from './createPlanTypes.ts'
import {
  planTextKey,
  isCreatePlanBoilerplateLabel,
  isCreatePlanPlaceholderItems,
  collapsePlanLabels,
  createPlanGoalAddsInfo,
} from './createPlanText.ts'

export function hasUsableCreatePlan(
  plan: CreatePlan | null | undefined,
): boolean {
  if (!plan) return false
  if (isCreatePlanPlaceholderItems(plan)) return false
  const labels = createPlanFeatureItems(plan)
    .map((row) => row.label.trim())
    .filter((label) => label && !isCreatePlanBoilerplateLabel(label))
  return new Set(labels.map((label) => planTextKey(label))).size >= 2
}

export function isCreatePlanConfirmed(
  plan: CreatePlan | null | undefined,
): boolean {
  return Boolean(plan?.confirmedAt)
}

export function isCreateExecuteRequested(
  plan: CreatePlan | null | undefined,
): boolean {
  return Boolean(plan?.executeRequestedAt)
}

/**
 * Sticky execute stamp — not a UI mode label, and not the same as CreatePageId
 * (idea/process/plan/preview) or CreateImCommandSurface (foot commands).
 */
export function isCreateExecuting(
  plan: CreatePlan | null | undefined,
): boolean {
  return isCreatePlanConfirmed(plan) || isCreateExecuteRequested(plan)
}

/**
 * One phase for empty-app create. Gates and「开始做」read this.
 * `making` = checkable plan + a make request + still the blank starter.
 * Stamps stay `confirmedAt` / `executeRequestedAt`; `makeRequested` is the
 * write-first latch (user already asked to start before the plan was checkable).
 */
export type CreateMakePhase = 'draft' | 'ready' | 'making' | 'built'

export function createMakePhaseFromFlags(input: {
  emptyStarter: boolean
  usable: boolean
  started: boolean
}): CreateMakePhase {
  if (!input.emptyStarter) return 'built'
  if (!input.usable) return 'draft'
  return input.started ? 'making' : 'ready'
}

export function createMakePhase(opts: {
  files?: AppFileMap | null
  plan?: CreatePlan | null
  makeRequested?: boolean
}): CreateMakePhase {
  return createMakePhaseFromFlags({
    emptyStarter: isEmptyStarterApp(opts.files),
    usable: hasUsableCreatePlan(opts.plan),
    started: Boolean(opts.makeRequested) || isCreateExecuting(opts.plan),
  })
}

/**
 * Sole replace rule for createPlan: only a usable checklist may become the
 * document. Missing / thin / null incoming is not a plan update.
 */
export function shouldReplaceCreatePlan(
  _keep: CreatePlan | null | undefined,
  incoming: CreatePlan | null | undefined,
): boolean {
  if (!incoming) return false
  return hasUsableCreatePlan(incoming)
}

function mergeCreatePlanIdentity(
  keep: CreatePlan,
  incoming: CreatePlan,
): CreatePlan {
  return {
    ...keep,
    ...(incoming.name != null && incoming.name !== ''
      ? { name: incoming.name }
      : {}),
    ...(incoming.description != null
      ? { description: incoming.description }
      : {}),
    ...(incoming.icon != null ? { icon: incoming.icon } : {}),
    ...(incoming.iconStatus != null
      ? { iconStatus: incoming.iconStatus }
      : {}),
    ...(incoming.previewStatus != null
      ? { previewStatus: incoming.previewStatus }
      : {}),
    ...(incoming.provideActions !== undefined
      ? { provideActions: incoming.provideActions }
      : {}),
    ...(incoming.invokeActions !== undefined
      ? { invokeActions: incoming.invokeActions }
      : {}),
    revision: Math.max(keep.revision ?? 0, incoming.revision ?? 0),
    updatedAt: Math.max(keep.updatedAt ?? 0, incoming.updatedAt ?? 0),
    ...(incoming.seenRevision != null
      ? { seenRevision: incoming.seenRevision }
      : {}),
    ...(incoming.submittedRevision != null
      ? { submittedRevision: incoming.submittedRevision }
      : {}),
    ...(incoming.edition != null ? { edition: incoming.edition } : {}),
  }
}

function withPreservedExecuteStamps(
  base: CreatePlan,
  keep: CreatePlan | null | undefined,
  incoming: CreatePlan,
): CreatePlan {
  const executeRequestedAt =
    incoming.executeRequestedAt ?? keep?.executeRequestedAt
  const confirmedAt = incoming.confirmedAt ?? keep?.confirmedAt
  if (
    executeRequestedAt === base.executeRequestedAt &&
    confirmedAt === base.confirmedAt
  ) {
    return base
  }
  return {
    ...base,
    ...(executeRequestedAt ? { executeRequestedAt } : {}),
    ...(confirmedAt ? { confirmedAt } : {}),
  }
}

/**
 * Keep execute / confirm stamps when a newer persist of an older snapshot
 * would otherwise drop them. Never install a non-usable plan document.
 */
export function mergePreservedCreatePlan(
  keep: CreatePlan | null | undefined,
  incoming: CreatePlan | null | undefined,
): CreatePlan | undefined {
  if (!incoming) return keep || undefined
  if (!shouldReplaceCreatePlan(keep, incoming)) {
    if (!keep) return undefined
    // Legacy thin↔thin persist races: take incoming fields, keep execute stamps.
    // Usable keep: only fold identity onto the checklist (never drop items).
    const base = hasUsableCreatePlan(keep)
      ? mergeCreatePlanIdentity(keep, incoming)
      : incoming
    return withPreservedExecuteStamps(base, keep, incoming)
  }
  if (!keep) return incoming
  return withPreservedExecuteStamps(incoming, keep, incoming)
}

export function keepCreateExecuteOnApp<
  T extends { id?: string; createPlan?: CreatePlan },
>(live: T, incoming: T): T {
  if (incoming.id && live.id && incoming.id !== live.id) return incoming
  const createPlan = mergePreservedCreatePlan(live.createPlan, incoming.createPlan)
  if (createPlan === incoming.createPlan) return incoming
  return { ...incoming, createPlan }
}

/** Pure helper for tests / gates. Do not bind to chrome labels. */
export type CreateWorkPhase = 'plan' | 'making'

export function createWorkPhase(
  plan: CreatePlan | null | undefined,
): CreateWorkPhase {
  return isCreateExecuting(plan) ? 'making' : 'plan'
}

export function sealCreatePlanExecuteIfReady(
  plan: CreatePlan,
  at = Date.now(),
): CreatePlan {
  if (plan.confirmedAt) return plan
  if (!plan.executeRequestedAt) return plan
  if (!hasUsableCreatePlan(plan)) return plan
  return markCreatePlanConfirmed(plan, at)
}

/**
 * Rising edge: model just produced a usable plan this session.
 * `wasUsable` is null until the first sample — opening an already-planned
 * conversation must stay on the current page.
 */
export function shouldRevealCreatePlanSurface(input: {
  wasUsable: boolean | null
  usable: boolean
  /** Kept for callers; late plans during make must still reveal. */
  confirmed?: boolean
  surface: string
}): boolean {
  if (input.wasUsable !== false || !input.usable) {
    return false
  }
  if (input.surface === 'preview') return false
  return true
}

/**
 * Whether the plan editor draft should be written back over `current`.
 * Hidden-panel seed/template copies must not clobber a newer model plan.
 */
export function shouldFlushCreatePlanDraft(
  draft: CreatePlan | null | undefined,
  current: CreatePlan | null | undefined,
): boolean {
  if (!draft || !current) return false
  if (planContentEqual(draft, current)) return false
  // Never let a thin host snapshot replace a usable editor draft (higher
  // revision alone is not enough — meta-only persists bump revision).
  if (hasUsableCreatePlan(draft) && !hasUsableCreatePlan(current)) return true
  if (hasUsableCreatePlan(current) && !hasUsableCreatePlan(draft)) return false
  if ((draft.revision ?? 0) < (current.revision ?? 0)) return false
  if ((draft.updatedAt ?? 0) < (current.updatedAt ?? 0)) return false
  return true
}

export function parsePlanStatus(raw: unknown): CreatePlanItemStatus | undefined {
  return typeof raw === 'string' && isCreatePlanItemStatus(raw) ? raw : undefined
}

export function itemLabelsKey(items: readonly CreatePlanItem[]): string {
  return items.map((row) => row.label).join('\n')
}

export function planContentEqual(a: CreatePlan, b: CreatePlan): boolean {
  return (
    a.goal === b.goal &&
    a.name === b.name &&
    (a.description || '') === (b.description || '') &&
    (a.icon?.id || '') === (b.icon?.id || '') &&
    (a.icon?.color || '') === (b.icon?.color || '') &&
    (a.icon?.background || '') === (b.icon?.background || '') &&
    (a.previewStatus || 'todo') === (b.previewStatus || 'todo') &&
    (a.iconStatus === 'dropped' ? '' : a.iconStatus || 'todo') ===
      (b.iconStatus === 'dropped' ? '' : b.iconStatus || 'todo') &&
    JSON.stringify(a.outOfScope || []) === JSON.stringify(b.outOfScope || []) &&
    JSON.stringify(
      createPlanFeatureItems(a).map((row) => [
        row.id,
        row.label,
        row.status,
        row.skipReason || '',
        JSON.stringify(row.needs || []),
        JSON.stringify(row.opinions || []),
      ]),
    ) ===
      JSON.stringify(
        createPlanFeatureItems(b).map((row) => [
          row.id,
          row.label,
          row.status,
          row.skipReason || '',
          JSON.stringify(row.needs || []),
          JSON.stringify(row.opinions || []),
        ]),
      ) &&
    JSON.stringify(
      createPlanRegionGroups(a).map((group) => [
        group.id,
        group.title,
        JSON.stringify(group.opinions || []),
      ]),
    ) ===
      JSON.stringify(
        createPlanRegionGroups(b).map((group) => [
          group.id,
          group.title,
          JSON.stringify(group.opinions || []),
        ]),
      ) &&
    JSON.stringify(a.opinions || []) === JSON.stringify(b.opinions || []) &&
    Boolean(a.provideActions) === Boolean(b.provideActions) &&
    JSON.stringify(a.invokeActions || []) === JSON.stringify(b.invokeActions || [])
  )
}

export function createPlanUnread(plan: CreatePlan | null | undefined): boolean {
  if (!hasUsableCreatePlan(plan) || !plan) return false
  return (plan.seenRevision ?? 0) < plan.revision
}

export function createPlanCardLines(
  plan: CreatePlan | null | undefined,
): string[] {
  if (!hasUsableCreatePlan(plan) || !plan) return []
  const itemLines = collapsePlanLabels(
    [...new Set(createPlanFeatureItems(plan).map((row) => row.label.trim()).filter(Boolean))],
  )
  const goal = plan.goal.trim()
  const lines = createPlanGoalAddsInfo(goal, itemLines)
    ? [goal, ...itemLines]
    : itemLines
  return collapsePlanLabels(lines)
}

export function markCreatePlanConfirmed(
  plan: CreatePlan,
  at = Date.now(),
): CreatePlan {
  return {
    ...plan,
    confirmedAt: plan.confirmedAt ?? at,
    submittedRevision: plan.revision,
    seenRevision: plan.revision,
  }
}
