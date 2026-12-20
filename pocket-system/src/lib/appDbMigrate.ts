/**
 * Light-app object store schema + up/down scripts.
 * Workspace: db-schema.json · scripts: db-migrations/<n>.js → APP_DB_MIGRATIONS.
 * Live version: apps/{id}/db/meta.json schemaVersion.
 */
import {
  APP_DB_MIGRATIONS_GLOBAL,
  DB_MIGRATIONS_DIR,
  DB_SCHEMA_FILE,
} from './runtime/storeContract.ts'
import { parseDbSchemaManifest, storeError, type StoreRecord } from './durableStore/appObjectStore.ts'

export type DbSnapshot = {
  collections: Record<string, StoreRecord[]>
}

export type DbMigrationFn = (snapshot: DbSnapshot) => DbSnapshot

export type DbMigrationPair = {
  up: DbMigrationFn
  down: DbMigrationFn | null
}

export type DbMigrationRegistry = Record<number, DbMigrationPair>

export function migrationNumberFromDbPath(path: string): number | null {
  const name = path.replace(/\\/g, '/').split('/').pop() || ''
  const m = name.match(/^(\d+)\.js$/i)
  if (!m) return null
  const n = Number.parseInt(m[1], 10)
  if (!Number.isInteger(n) || n < 2) return null
  return n
}

export function listDbMigrationPaths(files: Record<string, string>): string[] {
  return Object.keys(files)
    .filter((path) => {
      const n = path.replace(/\\/g, '/')
      return (
        n.startsWith(DB_MIGRATIONS_DIR) &&
        migrationNumberFromDbPath(n) != null &&
        typeof files[path] === 'string'
      )
    })
    .sort((a, b) => {
      const na = migrationNumberFromDbPath(a) || 0
      const nb = migrationNumberFromDbPath(b) || 0
      return na - nb
    })
}

export function expectedDbSchema(files: Record<string, string>): number | null {
  const schema = parseDbSchemaManifest(files[DB_SCHEMA_FILE])
  if (schema != null) return schema.version
  const nums = listDbMigrationPaths(files)
    .map((path) => migrationNumberFromDbPath(path))
    .filter((n): n is number => n != null)
  if (!nums.length) return null
  return Math.max(...nums)
}

export function loadDbMigrationRegistry(bodies: string[]): DbMigrationRegistry {
  const root: { APP_DB_MIGRATIONS?: Record<string, unknown> } = {}
  for (const body of bodies) {
    const fn = new Function(
      'globalThis',
      'window',
      `${body}\n;return globalThis.${APP_DB_MIGRATIONS_GLOBAL} || window.${APP_DB_MIGRATIONS_GLOBAL};`,
    )
    fn(root, root)
  }
  const raw = root.APP_DB_MIGRATIONS || {}
  const out: DbMigrationRegistry = {}
  for (const [key, value] of Object.entries(raw)) {
    const n = Number.parseInt(key, 10)
    if (!Number.isInteger(n) || n < 2) continue
    if (!value || typeof value !== 'object') continue
    const pair = value as { up?: unknown; down?: unknown }
    if (typeof pair.up !== 'function') continue
    out[n] = {
      up: pair.up as DbMigrationFn,
      down: typeof pair.down === 'function' ? (pair.down as DbMigrationFn) : null,
    }
  }
  return out
}

export function loadDbMigrationsFromFiles(
  files: Record<string, string>,
): DbMigrationRegistry {
  const bodies = listDbMigrationPaths(files).map((path) => files[path] || '')
  return loadDbMigrationRegistry(bodies)
}

function cloneSnapshot(snapshot: DbSnapshot): DbSnapshot {
  const collections: Record<string, StoreRecord[]> = {}
  for (const [name, rows] of Object.entries(snapshot.collections)) {
    collections[name] = rows.map((row) => ({ ...row }))
  }
  return { collections }
}

function runDbStep(
  fn: DbMigrationFn,
  snapshot: DbSnapshot,
  label: string,
): DbSnapshot {
  const input = cloneSnapshot(snapshot)
  const result = fn(input)
  if (!result || typeof result !== 'object' || !result.collections) {
    throw new Error(`${label} 必须返回带 collections 的快照`)
  }
  const collections: Record<string, StoreRecord[]> = {}
  for (const [name, rows] of Object.entries(result.collections)) {
    if (!Array.isArray(rows)) {
      throw new Error(`${label} 的 collections.${name} 须为数组`)
    }
    collections[name] = rows as StoreRecord[]
  }
  return { collections }
}

export function applyDbMigrationChain(input: {
  snapshot: DbSnapshot
  from: number
  to: number
  migrations: DbMigrationRegistry
  compatible?:boolean
}): DbSnapshot {
  const from = input.from
  const to = input.to
  if (!Number.isInteger(from) || !Number.isInteger(to) || from < 1 || to < 1) {
    throw new Error('对象库格式版本必须是正整数')
  }
  let snapshot = cloneSnapshot(input.snapshot)
  if (from === to) return snapshot
  if (to > from) {
    for (let n = from + 1; n <= to; n++) {
      const pair = input.migrations[n]
      if (!pair && input.compatible) continue
      if (!pair?.up) {
        throw new Error(`缺少 db-migrations/${n}.js 的 up`)
      }
      snapshot = runDbStep(pair.up, snapshot, `db-migrations/${n}.js up`)
    }
    return snapshot
  }
  for (let n = from; n > to; n--) {
    const pair = input.migrations[n]
    if (!pair?.down) {
      throw storeError(
        'store_migration_missing_down',
        `缺少 db-migrations/${n}.js 的 down，不能退回旧对象库格式`,
      )
    }
    snapshot = runDbStep(pair.down, snapshot, `db-migrations/${n}.js down`)
  }
  return snapshot
}

export function applyDbMigrationsToward(
  files: Record<string, string>,
  snapshot: DbSnapshot,
  liveVersion: number,
  targetSchema: number,
): DbSnapshot {
  if (liveVersion === targetSchema) return cloneSnapshot(snapshot)
  return applyDbMigrationChain({
    snapshot,
    from: liveVersion,
    to: targetSchema,
    migrations: loadDbMigrationsFromFiles(files),
  })
}

export function applyWorkspaceDbMigrations(
  files: Record<string, string>,
  snapshot: DbSnapshot,
  liveVersion: number,
  compatible=false,
): { snapshot: DbSnapshot; from: number; to: number; changed: boolean } {
  const to = expectedDbSchema(files)
  const from = liveVersion
  if (to == null || to === from) {
    return { snapshot, from, to: to ?? from, changed: false }
  }
  const next = applyDbMigrationChain({
    compatible,
    snapshot,
    from,
    to,
    migrations: loadDbMigrationsFromFiles(files),
  })
  return { snapshot: next, from, to, changed: true }
}

export function formatDbSnapshotIndex(snapshot: DbSnapshot): string {
  const names = Object.keys(snapshot.collections).sort()
  if (!names.length) return '（空）'
  return names
    .map((name) => {
      const n = snapshot.collections[name]?.length ?? 0
      return `${name} (${n} 条)`
    })
    .join('\n')
}