/**
 * Corp homepage「说得出，造得出」showcase contract for create companion
 * plan / preview pages: system opens play a reveal and stay where they
 * landed; only the user's own tap collapses to the bubble (or chrome) anchor.
 */
import {
  createPlanRegionGroups,
  type CreatePlan,
} from './createPlanTypes.ts'
import { hasUsableCreatePlan } from './createPlanState.ts'
import {
  collapsePlanLabels,
  createPlanGoalAddsInfo,
  remapItemsToCollapsedLabels,
} from './createPlanText.ts'
import type { CreatePageId } from './createSurfaces.ts'

export type ShowcaseKind = 'plan' | 'preview'
export type ShowcaseOpenSource = 'system' | 'manual'
export type ShowcasePhase =
  | 'idle'
  | 'revealing'
  | 'dwell'
  | 'collapsing'
  | 'done'

/** steps: one chapter per plan region, scrolling; full: the whole plan document. */
export type PlanViewMode = 'steps' | 'full'

export type ShowcaseQueueItem = {
  kind: ShowcaseKind
  source: ShowcaseOpenSource
}

/** Align with the official site home plan stagger. */
export const SHOWCASE_PLAN_LINE_MS = 200
/** Short read pause after the last trunk line. */
export const SHOWCASE_PLAN_DWELL_MS = 800
/** Blank beat before the skeleton shows. */
export const SHOWCASE_PREVIEW_BLANK_MS = 60
/** Skeleton pulse before the scan (home-r.js: sleep 550 after data-build=1). */
export const SHOWCASE_PREVIEW_SKELETON_MS = 550
/** Align with home-r.css @keyframes scan (1.2s). */
export const SHOWCASE_PREVIEW_SCAN_MS = 1200
export const SHOWCASE_PREVIEW_DWELL_MS = 400
/** Extra wait for the native overlay to load before the reveal is abandoned. */
export const SHOWCASE_PREVIEW_NATIVE_GRACE_MS = 5000
export const SHOWCASE_MORPH_MS = 360
export type PlanChapterLine = {
  label: string
  itemId: string
  /** 1-based index in the original region group (matches full-plan quote). */
  index: number
}

export type PlanChapter = {
  id: string
  title: string
  lines: PlanChapterLine[]
}

/** One chapter per plan region (大类), every item as a line. */
export function createPlanChapters(
  plan: CreatePlan | null | undefined,
): PlanChapter[] {
  if (!plan || !hasUsableCreatePlan(plan)) return []
  const chapters: PlanChapter[] = []
  for (const group of createPlanRegionGroups(plan)) {
    const labels = collapsePlanLabels([
      ...new Set(group.items.map((row) => row.label.trim()).filter(Boolean)),
    ])
    const mapped = remapItemsToCollapsedLabels(group.items, labels)
    if (mapped.length === 0) continue
    chapters.push({
      id: group.id,
      title: group.title.trim(),
      lines: mapped.flatMap((item) => {
        const index = group.items.findIndex((row) => row.id === item.id) + 1
        if (index < 1) return []
        return [
          {
            label: item.label.trim(),
            itemId: item.id,
            index,
          },
        ]
      }),
    })
  }
  return chapters
}

/** The plan goal, only when it says something the chapter lines do not. */
export function createPlanGoalLead(
  plan: CreatePlan | null | undefined,
  chapters: readonly PlanChapter[] = createPlanChapters(plan),
): string {
  if (!plan) return ''
  const goal = plan.goal.trim()
  const itemLines = chapters.flatMap((chapter) =>
    chapter.lines.map((line) => line.label),
  )
  return goal && createPlanGoalAddsInfo(goal, itemLines) ? goal : ''
}

export function planChaptersLineCount(
  chapters: readonly PlanChapter[],
): number {
  return chapters.reduce((sum, chapter) => sum + chapter.lines.length, 0)
}

export function planRevealDurationMs(lineCount: number): number {
  const n = Math.max(0, lineCount)
  return n * SHOWCASE_PLAN_LINE_MS + SHOWCASE_PLAN_DWELL_MS
}

/**
 * Index of the next chapter that starts below `scrollTop`, or -1 at the end.
 * Kept for scroll-snap callers; the create plan steps face uses immersion
 * (`planChapterIndexForVisibleCount`) instead of stacking every chapter.
 */
export function nextPlanChapterIndex(
  chapterTops: readonly number[],
  scrollTop: number,
  slackPx = 1,
): number {
  for (let i = 0; i < chapterTops.length; i += 1) {
    if (chapterTops[i]! > scrollTop + slackPx) return i
  }
  return -1
}

/** Chapter that owns the Nth revealed line (1-based count, clamped). */
export function planChapterIndexForVisibleCount(
  chapters: readonly PlanChapter[],
  visibleCount: number,
): number {
  if (chapters.length === 0) return 0
  if (visibleCount <= 0) return 0
  let seen = 0
  for (let i = 0; i < chapters.length; i += 1) {
    seen += chapters[i]!.lines.length
    if (visibleCount <= seen) return i
  }
  return chapters.length - 1
}

/** Chapter that contains `itemId`, or -1 when missing. */
export function planChapterIndexForItemId(
  chapters: readonly PlanChapter[],
  itemId: string,
): number {
  const id = itemId.trim()
  if (!id) return -1
  return chapters.findIndex((chapter) =>
    chapter.lines.some((line) => line.itemId === id),
  )
}

/** Whole preview timeline: blank, skeleton, scan, then read pause. */
export function previewRevealDurationMs(): number {
  return (
    SHOWCASE_PREVIEW_BLANK_MS +
    SHOWCASE_PREVIEW_SKELETON_MS +
    SHOWCASE_PREVIEW_SCAN_MS +
    SHOWCASE_PREVIEW_DWELL_MS
  )
}

export function shouldSeamlessHandoffPlanToPreview(
  source: ShowcaseOpenSource,
  kind: ShowcaseKind,
): boolean {
  return source === 'system' && kind === 'plan'
}

/** Next queued item is a system preview handoff after a system plan showcase. */
export function peekSeamlessPreviewHandoff(
  queue: readonly ShowcaseQueueItem[],
  planSource: ShowcaseOpenSource,
  planKind: ShowcaseKind,
): ShowcaseQueueItem | null {
  if (!shouldSeamlessHandoffPlanToPreview(planSource, planKind)) return null
  const head = peekShowcase(queue)
  if (head?.kind === 'preview' && head.source === 'system') return head
  return null
}

/**
 * While a system showcase is on plan/preview, do not run the legacy
 * executing→leave path — showcase owns the exit (morph to anchor).
 */
export function shouldBlockLeaveDuringShowcase(input: {
  showcasing: boolean
  page: CreatePageId
}): boolean {
  return (
    input.showcasing &&
    (input.page === 'plan' || input.page === 'preview')
  )
}

export function enqueueShowcase(
  queue: readonly ShowcaseQueueItem[],
  item: ShowcaseQueueItem,
): ShowcaseQueueItem[] {
  if (queue.some((row) => row.kind === item.kind)) return [...queue]
  if (item.kind === 'plan') {
    return [item, ...queue.filter((row) => row.kind !== 'plan')]
  }
  return [...queue, item]
}

export function peekShowcase(
  queue: readonly ShowcaseQueueItem[],
): ShowcaseQueueItem | null {
  return queue[0] ?? null
}

export function shiftShowcase(
  queue: readonly ShowcaseQueueItem[],
): { next: ShowcaseQueueItem | null; rest: ShowcaseQueueItem[] } {
  if (queue.length === 0) return { next: null, rest: [] }
  return { next: queue[0]!, rest: queue.slice(1) }
}

function asElement(node: Element | null): HTMLElement | null {
  if (!node) return null
  // Duck-typed: node tests may lack DOM HTMLElement.
  if (typeof (node as HTMLElement).getBoundingClientRect === 'function') {
    return node as HTMLElement
  }
  if (typeof (node as { id?: string }).id === 'string') {
    return node as HTMLElement
  }
  return null
}

/** Prefer bubble page link, then foot/chrome command, then any anchor. */
export function resolveShowcaseAnchor(
  kind: ShowcaseKind,
  root: ParentNode = typeof document !== 'undefined' ? document : (null as unknown as ParentNode),
): HTMLElement | null {
  if (!root || typeof root.querySelector !== 'function') return null
  const bubble = asElement(
    root.querySelector(
      `[data-showcase-anchor="${kind}"][data-showcase-tier="bubble"]`,
    ),
  )
  if (bubble) return bubble
  const panel = asElement(
    root.querySelector(
      `[data-showcase-anchor="${kind}"][data-showcase-tier="panel"]`,
    ),
  )
  if (panel) return panel
  const chrome = asElement(
    root.querySelector(
      `[data-showcase-anchor="${kind}"][data-showcase-tier="chrome"]`,
    ),
  )
  if (chrome) return chrome
  return asElement(root.querySelector(`[data-showcase-anchor="${kind}"]`))
}

export function showcaseKindForPage(
  page: CreatePageId,
): ShowcaseKind | null {
  if (page === 'plan') return 'plan'
  if (page === 'preview') return 'preview'
  return null
}
