import type { AppFileMap } from '../types.ts'
import { applyWorkspaceDbMigrations, expectedDbSchema } from './appDbMigrate.ts'
import {
  loadDbSnapshotFromVfs,
  writeDbSnapshotToVfs,
} from './durableStore/appDbTree.ts'
import {
  parseDbSchemaManifest,
  readDbMeta,
  requireDbSchema,
  writeDbMeta,
  isStoreErrorCode,
} from './durableStore/appObjectStore.ts'
import { durableTreeIfReady } from './durableStore/runtime.ts'
import { DB_SCHEMA_FILE } from './runtime/storeContract.ts'
export async function migrateLiveAppDb(
  appId: string,
  files: AppFileMap,
  cancelled?: () => boolean,
): Promise<{
  changed: boolean
  from: number
  to: number
  error?: string
}> {
  const target = expectedDbSchema(files)
  if (target == null || !parseDbSchemaManifest(files[DB_SCHEMA_FILE])) {
    return { changed: false, from: 1, to: 1 }
  }
  const tree = await durableTreeIfReady()
  if (cancelled?.()) return { changed: false, from: target, to: target }
  if (!tree) {
    return { changed: false, from: 1, to: target,error:'本机对象库不可用' }
  }
  try {
    return await tree.migrateAppDb(appId, files)
  } catch (err) {
    const code =
      err && typeof err === 'object'
        ? (err as { code?: unknown }).code
        : undefined
    if (isStoreErrorCode(code)) {
      return {
        changed: false,
        from: 1,
        to: target,
        error: err instanceof Error ? err.message : String(err),
      }
    }
    return {
      changed: false,
      from: 1,
      to: target,
      error: err instanceof Error ? err.message : String(err),
    }
  }
}

/** Used by DurableTree.migrateAppDb — exported for tests. */
export async function migrateAppDbOnVfs(
  vfs: import('./durableStore/vfs.ts').Vfs,
  appId: string,
  files: Record<string, string>,
  compatible=false,
): Promise<{ changed: boolean; from: number; to: number }> {
  const schema = requireDbSchema(files)
  const meta = await readDbMeta(vfs, appId)
  if (meta.schemaVersion === schema.version) {
    if (!(await vfs.exists('apps/'+appId+'/db/meta.json'))) await writeDbMeta(vfs,appId,meta)
    return {changed:false,from:schema.version,to:schema.version}
  }
  if (meta.schemaVersion > schema.version) throw new Error('请先恢复与此版本匹配的数据')
  const snapshot = await loadDbSnapshotFromVfs(vfs, appId, schema)
  if (!(await vfs.exists('apps/'+appId+'/db/meta.json')) && !Object.values(snapshot.collections).some(rows=>rows.length)) {
    await writeDbMeta(vfs,appId,{schemaVersion:schema.version})
    return {changed:true,from:1,to:schema.version}
  }
  const result = applyWorkspaceDbMigrations(files, snapshot, meta.schemaVersion,compatible)
  if (result.changed) {
    await writeDbSnapshotToVfs(vfs, appId, result.snapshot)
    await writeDbMeta(vfs,appId,{schemaVersion:result.to})
    const {exportAppDbForBackup}=await import('./durableStore/appDbTree.ts')
    await exportAppDbForBackup(vfs,appId,files)
  }
  // Always persist live version so upgrades read disk truth (missing meta defaults to 1).
  await writeDbMeta(vfs, appId, { schemaVersion: result.to })
  return {
    changed: result.changed,
    from: result.from,
    to: result.to,
  }
}