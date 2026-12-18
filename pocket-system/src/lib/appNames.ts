/**
 * App display names are unique among the apps a user can see and open
 * (active, not the home app, not an official trial row, not a hidden
 * create discussion). A colliding name gets the next free number, the way a
 * file manager names the second copy of a file: 「记账」→「记账 2」.
 *
 * The durable tree applies this on every write; this module is the single
 * definition of who competes for a name and how the number is picked.
 */

/** Official trial rows are keyed `trial__<templateId>` and share template names. */
export const TRIAL_APP_ID_PREFIX = 'trial__'

export type NameClaimant = {
  id: string
  role?: string
  archivedAt?: number
  createPending?: boolean
}

/** Whether this row takes part in name uniqueness. */
export function claimsAppName(app: NameClaimant): boolean {
  return (
    app.role !== 'home' &&
    !app.archivedAt &&
    !app.createPending &&
    !app.id.startsWith(TRIAL_APP_ID_PREFIX)
  )
}

/** Comparison key: case-insensitive, trimmed, Unicode-normalized. */
export function appNameKey(name: string): string {
  return name.trim().normalize('NFC').toLowerCase()
}

const TRAILING_NUMBER = /\s+\d+$/

/**
 * `desired` when free, else `<base> N` with the smallest N ≥ 2 that is free.
 * An existing trailing number is replaced (「记账 2」collides → 「记账 3」).
 */
export function uniqueAppName(
  desired: string,
  taken: ReadonlySet<string>,
): string {
  const name = desired.trim()
  if (!name || !taken.has(appNameKey(name))) return desired
  const stripped = name.replace(TRAILING_NUMBER, '').trim()
  const base = stripped || name
  for (let n = 2; ; n += 1) {
    const candidate = `${base} ${n}`
    if (!taken.has(appNameKey(candidate))) return candidate
  }
}

/**
 * Renames for rows that already share a name (data from before names were
 * unique). Per name the oldest row keeps it; the others are numbered in
 * creation order and never take a name another row already holds.
 * Returns only the rows whose name changes.
 */
export function planDuplicateRenames<
  T extends NameClaimant & { name: string; createdAt: number },
>(apps: readonly T[]): Array<{ id: string; name: string }> {
  const rows = apps
    .filter(claimsAppName)
    .sort((a, b) => a.createdAt - b.createdAt || a.id.localeCompare(b.id))
  const taken = new Set<string>()
  const movers: T[] = []
  for (const row of rows) {
    const key = appNameKey(row.name)
    if (!key) continue
    if (taken.has(key)) movers.push(row)
    else taken.add(key)
  }
  const renames: Array<{ id: string; name: string }> = []
  for (const row of movers) {
    const name = uniqueAppName(row.name, taken)
    taken.add(appNameKey(name))
    renames.push({ id: row.id, name })
  }
  return renames
}

/** `app` carrying the name the store actually kept (see `putApp`). */
export function withStoredName<T extends { name: string }>(
  app: T,
  stored: { name: string },
): T {
  return stored.name === app.name ? app : { ...app, name: stored.name }
}
