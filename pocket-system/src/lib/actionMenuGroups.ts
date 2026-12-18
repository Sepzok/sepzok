/** Split a flat menu into visual groups. Consecutive items share a group key. */

export function partitionActionItemsByGroup<T extends { group?: string }>(
  items: T[],
): T[][] {
  const groups: T[][] = []
  for (const item of items) {
    const last = groups[groups.length - 1]
    if (last && last[0]?.group === item.group) {
      last.push(item)
    } else {
      groups.push([item])
    }
  }
  return groups
}

export function actionGroupIsPriority<T extends { priority?: boolean }>(
  group: T[],
): boolean {
  return group.some((item) => item.priority === true)
}

/** First non-empty groupLabel on the block. Missing → no visible heading. */
export function actionGroupLabel<T extends { groupLabel?: string }>(
  group: T[],
): string | undefined {
  for (const item of group) {
    const label = item.groupLabel?.trim()
    if (label) return label
  }
  return undefined
}
