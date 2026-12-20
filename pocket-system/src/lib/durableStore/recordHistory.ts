import { canonical, type Head } from './recordTransaction.ts'
import { readText } from './vfs.ts'
import { joinRel } from './paths.ts'
import { storeError } from './appObjectStore.ts'

// History checkpoints carry code and settings, not a replacement record set.
// Only inspect the small active head, never export every attachment on rollback.
export async function checkRecordHistory(
  id: string,
  current: Record<string, string>,
  target: Record<string, string>,
  readHead?: () => string | null,
) {
  if (!('db-schema.json' in current) && !('db-schema.json' in target)) return
  let text
  if (readHead) text = readHead()
  else {
    const { durableTreeIfReady, isTransientTree } = await import('./runtime.ts')
    const tree = await durableTreeIfReady()
    if (!tree || isTransientTree(tree)) throw storeError('store_unavailable', '本机对象库不可用')
    text = await readText(tree.vfs, joinRel('apps', id, 'db/meta.json'))
  }
  if (text === null) return
  const head: Head = JSON.parse(text)
  if (head.initializing && !head.layoutVersion && !head.index) return
  const { parseDbSchemaManifest } = await import('./appObjectStore.ts')
  const schema = parseDbSchemaManifest(target['db-schema.json'])
  if (!schema || head.schemaVersion !== schema.version ||
      (head.schema && canonical(schema) !== canonical(head.schema))) {
    throw storeError('store_schema_mismatch', '这个版本无法读取现有记录，请从完整备份恢复')
  }
}
