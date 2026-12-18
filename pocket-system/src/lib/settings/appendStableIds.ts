/**
 * Row identity order for settings lists.
 * Ids already on screen keep their positions. Ids that were not in that
 * order append. A later sorted snapshot cannot move a new id upward.
 */
export function appendStableIds(
  previous: readonly string[],
  next: readonly string[],
): string[] {
  const nextSet = new Set(next)
  const kept: string[] = []
  const seen = new Set<string>()
  for (const id of previous) {
    if (!nextSet.has(id) || seen.has(id)) continue
    seen.add(id)
    kept.push(id)
  }
  const appended: string[] = []
  for (const id of next) {
    if (seen.has(id)) continue
    seen.add(id)
    appended.push(id)
  }
  return [...kept, ...appended]
}
