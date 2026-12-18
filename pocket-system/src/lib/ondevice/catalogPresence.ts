/**
 * An omitted on-device catalog has no rows, so boot can continue.
 * A catalog that has rows still has to contain the required one.
 */

export function soleRowWhenCatalogPresent<T>(
  table: readonly T[],
  matches: readonly T[],
  error: string,
): T | undefined {
  if (table.length === 0) return undefined
  if (matches.length !== 1) throw new Error(error)
  return matches[0]
}

export function firstRowWhenCatalogPresent<T>(
  table: readonly T[],
  matches: readonly T[],
  error: string,
): T | undefined {
  if (table.length === 0) return undefined
  if (matches.length === 0) throw new Error(error)
  return matches[0]
}
