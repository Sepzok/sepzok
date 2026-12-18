/** One row of the generated legacy id table (plugin.json `legacyIds`, flattened). */
export type LegacyIdRow = { kind: string; from: string; to: string }

/** Build a `from -> to` map for one kind. Later rows for the same `from` cannot exist (checked at build time). */
export function legacyRenameMap(
  table: readonly LegacyIdRow[],
  kind: string,
): Map<string, string> {
  const renamed = new Map<string, string>()
  for (const row of table) {
    if (row.kind === kind) renamed.set(row.from, row.to)
  }
  return renamed
}
