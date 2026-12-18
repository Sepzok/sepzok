export const STUDIO_PLUS_TAB_IDS = [
  'media',
  'model',
  'flow',
  'output',
  'more',
] as const

export type StudioPlusTabId = (typeof STUDIO_PLUS_TAB_IDS)[number]

export type StudioPlusTabFlags = {
  model: boolean
  flow: boolean
  more: boolean
  media?: boolean
  output?: boolean
}

export const PLUS_TAB_OVERFLOW_SLOP = 2

export function buildStudioPlusTabs(flags: StudioPlusTabFlags): StudioPlusTabId[] {
  const show: Record<StudioPlusTabId, boolean> = {
    media: flags.media !== false,
    model: flags.model,
    flow: flags.flow,
    output: flags.output !== false,
    more: flags.more,
  }
  return STUDIO_PLUS_TAB_IDS.filter((id) => show[id])
}

export function resolveStudioPlusTab(
  tabs: readonly StudioPlusTabId[],
  preferred: StudioPlusTabId | null,
): StudioPlusTabId {
  if (preferred && tabs.includes(preferred)) return preferred
  return tabs[0] ?? 'media'
}

export function plusTabOverflowEdges(
  metrics: { scrollLeft: number; clientWidth: number; scrollWidth: number },
  slop = PLUS_TAB_OVERFLOW_SLOP,
): { start: boolean; end: boolean } {
  const max = Math.max(0, metrics.scrollWidth - metrics.clientWidth)
  return {
    start: metrics.scrollLeft > slop,
    end: metrics.scrollLeft < max - slop,
  }
}

export function plusTabNudgeScrollLeft(
  tabs: ReadonlyArray<{ offsetLeft: number }>,
  scrollLeft: number,
  slop = PLUS_TAB_OVERFLOW_SLOP,
): number | null {
  let target: number | null = null
  for (const tab of tabs) {
    if (tab.offsetLeft < scrollLeft - slop) target = tab.offsetLeft
  }
  return target
}

export function plusTabNudgeScrollRight(
  tabs: ReadonlyArray<{ offsetLeft: number; offsetWidth: number }>,
  scrollLeft: number,
  clientWidth: number,
  slop = PLUS_TAB_OVERFLOW_SLOP,
): number | null {
  const edge = scrollLeft + clientWidth
  for (const tab of tabs) {
    if (tab.offsetLeft + tab.offsetWidth > edge + slop) return tab.offsetLeft
  }
  return null
}
