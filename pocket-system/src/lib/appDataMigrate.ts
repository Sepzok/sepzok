/**
 * Light-app data schema + up/down scripts.
 * Expected schema lives in workspace `data-schema.json`.
 * Live schema lives in storage key `__sepzok_data_schema`.
 * Leftover keys `__sepzap_data_schema` / `__zaoget_data_schema` / `__pocket_data_schema`
 * still count. Missing the current key must not look like version 1.
 * Scripts: `migrations/<n>.js` register APP_MIGRATIONS[n] = { up, down }.
 */

export const DATA_SCHEMA_FILE = 'data-schema.json'
export const DATA_SCHEMA_KEY = '__sepzok_data_schema'
/** Leftover gens. Read only. A missing current key must not look like version 1. */
const LEGACY_DATA_SCHEMA_KEYS = [
  '__sepzap_data_schema',
  '__zaoget_data_schema',
  '__pocket_data_schema',
] as const
export const MIGRATIONS_DIR = 'migrations/'

export type StorageBag = Record<string, string>

export type MigrationFn = (storage: StorageBag) => StorageBag

export type MigrationPair = {
  up: MigrationFn
  down: MigrationFn
}

export type MigrationRegistry = Record<number, MigrationPair>

export function parseDataSchemaManifest(raw: string | undefined): number | null {
  if (!raw || !raw.trim()) return null
  try {
    const parsed = JSON.parse(raw) as { version?: unknown }
    const n = Number(parsed?.version)
    if (!Number.isInteger(n) || n < 1) return null
    return n
  } catch {
    return null
  }
}

function parseSchemaValue(raw: string | undefined): number | null {
  if (raw == null || raw === '') return null
  const n = Number.parseInt(String(raw), 10)
  if (!Number.isInteger(n) || n < 1) return null
  return n
}

export function readStoredSchema(storage: StorageBag): number {
  const current = parseSchemaValue(storage[DATA_SCHEMA_KEY])
  if (current != null) return current
  for (const key of LEGACY_DATA_SCHEMA_KEYS) {
    const legacy = parseSchemaValue(storage[key])
    if (legacy != null) return legacy
  }
  return 1
}

export function writeStoredSchema(storage: StorageBag, version: number): StorageBag {
  const next = { ...storage }
  next[DATA_SCHEMA_KEY] = String(version)
  return next
}

export function migrationNumberFromPath(path: string): number | null {
  const name = path.replace(/\\/g, '/').split('/').pop() || ''
  const m = name.match(/^(\d+)\.js$/i)
  if (!m) return null
  const n = Number.parseInt(m[1], 10)
  if (!Number.isInteger(n) || n < 2) return null
  return n
}

export function listMigrationPaths(files: Record<string, string>): string[] {
  return Object.keys(files)
    .filter((path) => {
      const n = path.replace(/\\/g, '/')
      return (
        n.startsWith(MIGRATIONS_DIR) &&
        migrationNumberFromPath(n) != null &&
        typeof files[path] === 'string'
      )
    })
    .sort((a, b) => {
      const na = migrationNumberFromPath(a) || 0
      const nb = migrationNumberFromPath(b) || 0
      return na - nb
    })
}

export function expectedDataSchema(files: Record<string, string>): number | null {
  const fromManifest = parseDataSchemaManifest(files[DATA_SCHEMA_FILE])
  if (fromManifest != null) return fromManifest
  const nums = listMigrationPaths(files)
    .map((path) => migrationNumberFromPath(path))
    .filter((n): n is number => n != null)
  if (!nums.length) return null
  return Math.max(...nums)
}

export function loadMigrationRegistry(bodies: string[]): MigrationRegistry {
  const root: { APP_MIGRATIONS?: Record<string, unknown> } = {}
  for (const body of bodies) {
    const fn = new Function(
      'globalThis',
      'window',
      `${body}\n;return globalThis.APP_MIGRATIONS || window.APP_MIGRATIONS;`,
    )
    fn(root, root)
  }
  const raw = root.APP_MIGRATIONS || {}
  const out: MigrationRegistry = {}
  for (const [key, value] of Object.entries(raw)) {
    const n = Number.parseInt(key, 10)
    if (!Number.isInteger(n) || n < 2) continue
    if (!value || typeof value !== 'object') continue
    const pair = value as { up?: unknown; down?: unknown }
    if (typeof pair.up !== 'function' || typeof pair.down !== 'function') continue
    out[n] = {
      up: pair.up as MigrationFn,
      down: pair.down as MigrationFn,
    }
  }
  return out
}

export function loadMigrationsFromFiles(
  files: Record<string, string>,
): MigrationRegistry {
  const bodies = listMigrationPaths(files).map((path) => files[path] || '')
  return loadMigrationRegistry(bodies)
}

function cloneBag(storage: StorageBag): StorageBag {
  const next: StorageBag = {}
  for (const [key, value] of Object.entries(storage)) {
    if (typeof value === 'string') next[key] = value
  }
  return next
}

function runStep(
  fn: MigrationFn,
  storage: StorageBag,
  label: string,
): StorageBag {
  const input = cloneBag(storage)
  const result = fn(input)
  if (result && typeof result === 'object') {
    const out: StorageBag = {}
    for (const [key, value] of Object.entries(result)) {
      if (typeof value === 'string') out[key] = value
    }
    return out
  }
  throw new Error(`${label} 必须返回键值对象`)
}

export function applyMigrationChain(input: {
  storage: StorageBag
  from: number
  to: number
  migrations: MigrationRegistry
}): StorageBag {
  const from = input.from
  const to = input.to
  if (!Number.isInteger(from) || !Number.isInteger(to) || from < 1 || to < 1) {
    throw new Error('数据格式版本必须是正整数')
  }
  let storage = cloneBag(input.storage)
  if (from === to) return writeStoredSchema(storage, to)
  if (to > from) {
    for (let n = from + 1; n <= to; n++) {
      const pair = input.migrations[n]
      if (!pair?.up) {
        throw new Error(`缺少 migrations/${n}.js 的 up`)
      }
      storage = runStep(pair.up, storage, `migrations/${n}.js up`)
    }
    return writeStoredSchema(storage, to)
  }
  for (let n = from; n > to; n--) {
    const pair = input.migrations[n]
    if (!pair?.down) {
      throw new Error(`缺少 migrations/${n}.js 的 down，不能退回旧数据格式`)
    }
    storage = runStep(pair.down, storage, `migrations/${n}.js down`)
  }
  return writeStoredSchema(storage, to)
}

export function applyMigrationsToward(
  files: Record<string, string>,
  storage: StorageBag,
  targetSchema: number,
): StorageBag {
  const from = readStoredSchema(storage)
  if (from === targetSchema) return writeStoredSchema(cloneBag(storage), targetSchema)
  return applyMigrationChain({
    storage,
    from,
    to: targetSchema,
    migrations: loadMigrationsFromFiles(files),
  })
}

export function applyWorkspaceMigrations(
  files: Record<string, string>,
  storage: StorageBag,
): { storage: StorageBag; from: number; to: number; changed: boolean } {
  const to = expectedDataSchema(files)
  const from = readStoredSchema(storage)
  if (to == null || to === from) {
    return { storage, from, to: to ?? from, changed: false }
  }
  const migrations = loadMigrationsFromFiles(files)
  const next = applyMigrationChain({
    storage,
    from,
    to,
    migrations,
  })
  return { storage: next, from, to, changed: true }
}

export function formatStorageIndex(storage: StorageBag): string {
  const keys = Object.keys(storage).sort()
  if (!keys.length) return '（空）'
  return keys
    .map((key) => {
      const bytes = new TextEncoder().encode(storage[key] ?? '').length
      return `${key} (${bytes} 字节)`
    })
    .join('\n')
}

export const APP_STORAGE_READ_CHAR_MAX = 8_000

export function clipStorageValue(raw: string, max = APP_STORAGE_READ_CHAR_MAX): {
  value: string
  truncated: boolean
} {
  if (raw.length <= max) return { value: raw, truncated: false }
  return { value: raw.slice(0, max), truncated: true }
}
