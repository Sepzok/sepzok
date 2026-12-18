export type StoredPluginData = {
  version: number
  value: unknown
}

export type PluginMigration = {
  from: number
  to: number
  migrate(value: unknown): unknown
}

export function migratePluginData(
  stored: StoredPluginData,
  migrations: readonly PluginMigration[],
  targetVersion: number,
): StoredPluginData {
  if (!Number.isInteger(stored.version) || stored.version < 1) {
    throw new Error('plugin data version must be a positive integer')
  }
  if (stored.version > targetVersion) {
    throw new Error(`plugin data version ${stored.version} is newer than ${targetVersion}`)
  }
  let version = stored.version
  let value = stored.value
  while (version < targetVersion) {
    const step = migrations.find((migration) => migration.from === version)
    if (!step || step.to !== version + 1) {
      throw new Error(`missing plugin data migration from ${version}`)
    }
    value = step.migrate(value)
    version = step.to
  }
  return { version, value }
}
