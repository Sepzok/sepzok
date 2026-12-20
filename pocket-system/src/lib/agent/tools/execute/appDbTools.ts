import { expectedDbSchema } from '../../../appDbMigrate.ts'
import { durableTreeIfReady } from '../../../durableStore/runtime.ts'
import { parseDbSchemaManifest } from '../../../durableStore/appObjectStore.ts'
import { DB_SCHEMA_FILE } from '../../../runtime/storeContract.ts'
import type { ToolCall, ToolResult, WorkspaceState } from '../types.ts'
import { parseArgs } from '../workspace.ts'

function requireAppId(workspace: WorkspaceState): string {
  const id = workspace.currentAppId.trim()
  if (!id) throw new Error('缺少当前应用')
  return id
}

export async function execRunDbMigration(
  workspace: WorkspaceState,
  call: ToolCall,
): Promise<ToolResult> {
  const appId = requireAppId(workspace)
  const { to } = parseArgs<{ to?: number }>(call.arguments)
  if (!parseDbSchemaManifest(workspace.files[DB_SCHEMA_FILE])) {
    return {
      toolCallId: call.id,
      name: call.name,
      content: '工作区没有 db-schema.json，未改对象库',
    }
  }
  const expected = expectedDbSchema(workspace.files)
  const target =
    typeof to === 'number' && Number.isInteger(to) && to >= 1 ? to : expected
  if (target == null) {
    return {
      toolCallId: call.id,
      name: call.name,
      content: '工作区未声明对象库格式，未改对象库',
    }
  }
  const tree = await durableTreeIfReady()
  if (!tree) {
    throw new Error('本机对象库不可用')
  }
  const result = await tree.runAppDbMigrationTo(
    appId,
    workspace.files,
    target,
  )
  return {
    toolCallId: call.id,
    name: call.name,
    content: result.changed
      ? `试运行通过，未改正式数据。对象库从格式 ${result.from} ${target > result.from ? '升级' : '回退'}到 ${target}`
      : `对象库已是格式 ${target}，未改`,
  }
}