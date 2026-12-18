import { lastNonEmptyLine } from './imRows.ts'
import { hasUsableCreatePlan } from './createPlanState.ts'
import {
  createPlanFeatureItems,
  createPlanRegionGroups,
  type CreatePlan,
  type CreatePlanItem,
} from './createPlanTypes.ts'

export type PlanItemWorkFocus = {
  /** Rows that show in-progress chrome (pulse). */
  activeIds: readonly string[]
}

const EMPTY_FOCUS: PlanItemWorkFocus = { activeIds: [] }

/**
 * While the agent is busy:
 * - explicit `doing` → that one row
 * - else → every open (`todo`) item in the first region that still has open work
 *   (so the user sees the chapter moving, not a single stuck first todo)
 */
export function planItemWorkFocus(
  plan: CreatePlan | null | undefined,
  busy: boolean,
): PlanItemWorkFocus {
  if (!busy || !hasUsableCreatePlan(plan) || !plan) return EMPTY_FOCUS

  const features = createPlanFeatureItems(plan)
  const doing = features.find((row) => row.status === 'doing')
  if (doing) {
    return { activeIds: [doing.id] }
  }

  const regions = createPlanRegionGroups(plan)
  const chapter =
    regions.find((group) =>
      group.items.some((row) => row.status === 'todo'),
    ) ?? null
  const open = (chapter?.items ?? features).filter(
    (row) => row.status === 'todo',
  )
  if (open.length === 0) return EMPTY_FOCUS
  return {
    activeIds: open.map((row) => row.id),
  }
}

export function planItemIsWorkActive(
  itemId: string,
  activeIds: readonly string[] | null | undefined,
): boolean {
  return Boolean(activeIds?.includes(itemId))
}

/** Stagger index within the active set, or -1 when not pulsing as a set member. */
export function planItemPulseIndex(
  itemId: string,
  activeIds: readonly string[] | null | undefined,
): number {
  if (!activeIds?.length) return -1
  return activeIds.indexOf(itemId)
}

/**
 * Fresh live copy for the plan foot bar. Thinking and HUD wait filler are
 * not progress — callers keep the previous line or the wait hint instead.
 */
export function planItemLiveDisplayText(
  liveLine: string,
  liveKind: string,
  waitText: string,
): string {
  if (liveKind === 'thinking') return ''
  const live = String(liveLine || '').trim()
  if (!live) return ''
  const wait = String(waitText || '').trim()
  if (wait && live === wait) return ''
  return lastNonEmptyLine(live)
}

/**
 * What the plan live bar shows: newest progress line, else the last one we
 * already showed, else the wait hint. Never blank while waitText is set.
 */
export function planItemLiveBarText(
  liveLine: string,
  liveKind: string,
  waitText: string,
  stickyLast: string,
): string {
  const next = planItemLiveDisplayText(liveLine, liveKind, waitText)
  if (next) return next
  const sticky = String(stickyLast || '').trim()
  if (sticky) return sticky
  return String(waitText || '').trim()
}

export function planChapterLineIsActive(
  lineLabel: string,
  activeLabels: readonly string[] | null | undefined,
): boolean {
  const line = String(lineLabel || '').trim()
  if (!line || !activeLabels?.length) return false
  return activeLabels.some((label) => String(label || '').trim() === line)
}

/** Labels for chapter-line matching from a focus + plan. */
export function planItemWorkActiveLabels(
  plan: CreatePlan | null | undefined,
  focus: PlanItemWorkFocus,
): string[] {
  if (!focus.activeIds.length || !plan) return []
  const byId = new Map(
    createPlanFeatureItems(plan).map((row) => [row.id, row] as const),
  )
  const labels: string[] = []
  for (const id of focus.activeIds) {
    const label = byId.get(id)?.label?.trim()
    if (label) labels.push(label)
  }
  return labels
}

/** Explicit doing still wins for StatusMark even outside busy focus. */
export function planItemShowsDoingPulse(
  item: Pick<CreatePlanItem, 'id' | 'status'>,
  activeIds: readonly string[] | null | undefined,
): boolean {
  if (item.status === 'doing') return true
  return planItemIsWorkActive(item.id, activeIds)
}
