/**
 * Legacy id table: a plugin declares `legacyIds` in plugin.json when an id it
 * owns was renamed and user data may still hold the old value. The generated
 * table is read by the kernel's host-data upgrade step; the kernel itself never
 * names the old ids.
 */
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

export const LEGACY_IDS_FILE = 'src/lib/hostDataUpgrades/legacyIds.generated.ts'
export const LEGACY_KINDS = [
  'officialTemplate',
  'hostPlugin',
  'userSkin',
  'connectionId',
  'hostApi',
]
const OFFICIAL_CATALOG = 'src/lib/officialTemplates/catalog.ts'

/** Official template ids, read from the catalog source (entries carry `    id: '...',`). */
export function officialTemplateIds(openRoot) {
  const path = join(openRoot, OFFICIAL_CATALOG)
  if (!existsSync(path)) return new Set()
  const ids = new Set()
  for (const match of readFileSync(path, 'utf8').matchAll(/^ {4}id: '([^']+)',/gm)) {
    ids.add(match[1])
  }
  return ids
}

/** Current ids of the given kind, used to reject a legacy `from` that is still live. */
function currentIds(kind, plugins, openRoot) {
  if (kind === 'officialTemplate') return officialTemplateIds(openRoot)
  if (kind === 'hostPlugin') return new Set(plugins.keys())
  // User skin ids are per-user records, and connection ids, host API namespaces and pack kinds
  // are not plugin ids; no live-id check applies to them.
  return new Set()
}

/**
 * Flatten every plugin's `legacyIds` into a sorted table.
 * @param {Map<string, any>} plugins
 */
export function legacyIdEntries(plugins) {
  const rows = []
  for (const [id, plugin] of plugins) {
    for (const row of Array.isArray(plugin.legacyIds) ? plugin.legacyIds : []) {
      rows.push({ kind: row.kind, from: row.from, to: row.to, owner: id })
    }
  }
  rows.sort((a, b) => (a.kind === b.kind ? (a.from < b.from ? -1 : a.from > b.from ? 1 : 0) : a.kind < b.kind ? -1 : 1))
  return rows
}

/**
 * Cross-plugin checks for `legacyIds`: kind enum, non-empty distinct from/to,
 * unique (kind, from), and `from` must not still be a live id.
 * @param {Map<string, any>} plugins
 * @param {string} openRoot
 * @returns {string[]}
 */
export function legacyIdErrors(plugins, openRoot) {
  const errors = []
  const seen = new Map()
  for (const row of legacyIdEntries(plugins)) {
    const where = `${row.owner} legacyIds`
    if (!LEGACY_KINDS.includes(row.kind)) {
      errors.push(`${where} kind must be one of ${LEGACY_KINDS.join(', ')}`)
      continue
    }
    if (typeof row.from !== 'string' || !row.from || typeof row.to !== 'string' || !row.to) {
      errors.push(`${where} from and to must be non-empty strings`)
      continue
    }
    if (row.from === row.to) errors.push(`${where} from equals to (${row.from})`)
    const key = `${row.kind}\u0000${row.from}`
    if (seen.has(key)) {
      errors.push(`${where} duplicates (${row.kind}, ${row.from}) already declared by ${seen.get(key)}`)
    } else {
      seen.set(key, row.owner)
    }
    if (currentIds(row.kind, plugins, openRoot).has(row.from)) {
      errors.push(`${where} from ${row.from} is still a live ${row.kind} id`)
    }
  }
  return errors
}

/** @param {ReturnType<typeof legacyIdEntries>} entries */
export function renderLegacyIds(entries) {
  const body = entries.map(({ kind, from, to }) => `  { kind: ${JSON.stringify(kind)}, from: ${JSON.stringify(from)}, to: ${JSON.stringify(to)} },`)
  return [
    '/** Generated legacy id table. Do not edit. Source: plugin.json legacyIds. */',
    'export const LEGACY_IDS: readonly { kind: string; from: string; to: string }[] = [',
    ...body,
    ']',
    '',
  ].join('\n')
}

/** @returns {string[]} */
export function legacyIdsDriftErrors(openRoot, plugins) {
  const path = join(openRoot, LEGACY_IDS_FILE)
  let recorded = ''
  try {
    recorded = readFileSync(path, 'utf8')
  } catch {
    return [`missing ${LEGACY_IDS_FILE}`]
  }
  if (recorded !== renderLegacyIds(legacyIdEntries(plugins))) {
    return [`${LEGACY_IDS_FILE} drifted from plugins/*/plugin.json legacyIds`]
  }
  return []
}
