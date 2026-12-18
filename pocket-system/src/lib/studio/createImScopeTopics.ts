import { topicsForCategories } from '../createGuide/topics.ts'

export function pruneTopicIdsForCategories(
  topicIds: readonly string[],
  categoryIds: readonly string[],
  opts?: { allowHeavy?: boolean; allowVoxel?: boolean },
): string[] {
  if (!topicIds.length) return []
  const allowed = new Set(
    topicsForCategories(categoryIds, opts).map((topic) => topic.id),
  )
  return topicIds.filter((id) => allowed.has(id))
}

export function collapseIdeaScopeSelection(opts: {
  categoryIds: readonly string[]
  topicIds: readonly string[]
  allowHeavy?: boolean
  allowVoxel?: boolean
}): { categoryIds: string[]; topicIds: string[] } {
  const collapseScopeSelection = (ids: readonly string[]): string[] => {
    const next = ids.filter(Boolean)
    if (next.length <= 1) return next
    return [next[next.length - 1]]
  }
  const categoryIds = collapseScopeSelection(opts.categoryIds)
  return {
    categoryIds,
    topicIds: collapseScopeSelection(
      pruneTopicIdsForCategories(opts.topicIds, categoryIds, {
        allowHeavy: opts.allowHeavy,
        allowVoxel: opts.allowVoxel,
      }),
    ),
  }
}