import {
  applyMigrationsToward,
  clipStorageValue,
  expectedDataSchema,
  formatStorageIndex,
  readStoredSchema,
} from '../../../appDataMigrate.ts'
import {
  commitLabeledAppVersion,
  formatVersionIndexLines,
  listAppVersionMetas,
  migrateLiveAppStorage,
  restoreAppVersionById,
} from '../../../appVersionHost.ts'
import { getApp, getAppStorageSnapshot, replaceAppStorage } from '../../../db.ts'
import type { ToolCall, ToolResult, WorkspaceState } from '../types.ts'
import { restoredSettings, settingsAtSave } from '../../../recordSettings.ts'
import { parseArgs } from '../workspace.ts'

function requireAppId(workspace: WorkspaceState): string {
  const id = workspace.currentAppId.trim()
  if (!id) throw new Error('缺少当前应用')
  return id
}

export async function execListAppStorage(
  workspace: WorkspaceState,
  call: ToolCall,
): Promise<ToolResult> {
  const appId = requireAppId(workspace)
  const storage = await getAppStorageSnapshot(appId)
  const expected = expectedDataSchema(workspace.files)
  const stored = readStoredSchema(storage)
  return {
    toolCallId: call.id,
    name: call.name,
    content: [
      `现用格式 ${stored}${expected != null ? `，工作区期望 ${expected}` : '（工作区未声明格式）'}`,
      formatStorageIndex(storage),
    ].join('\n'),
  }
}

export async function execReadAppStorage(
  workspace: WorkspaceState,
  call: ToolCall,
): Promise<ToolResult> {
  const appId = requireAppId(workspace)
  const { key } = parseArgs<{ key: string }>(call.arguments)
  if (typeof key !== 'string' || !key.trim()) {
    throw new Error('需要 key')
  }
  const storage = await getAppStorageSnapshot(appId)
  const raw = storage[key.trim()]
  if (raw == null) {
    throw new Error(`没有键 ${key.trim()}`)
  }
  const clipped = clipStorageValue(raw)
  return {
    toolCallId: call.id,
    name: call.name,
    content: clipped.truncated
      ? `${clipped.value}\n…（已截断）`
      : clipped.value,
  }
}

export async function execRunDataMigration(
  workspace: WorkspaceState,
  call: ToolCall,
): Promise<ToolResult> {
  const appId = requireAppId(workspace)
  const { to } = parseArgs<{ to?: number }>(call.arguments)
  const storage = await getAppStorageSnapshot(appId)
  const target =
    typeof to === 'number' && Number.isInteger(to) && to >= 1
      ? to
      : expectedDataSchema(workspace.files)
  if (target == null) {
    return {
      toolCallId: call.id,
      name: call.name,
      content: '工作区没有 data-schema.json 或 migrations，未改记录',
    }
  }
  const from = readStoredSchema(storage)
  if (from === target) {
    return {
      toolCallId: call.id,
      name: call.name,
      content: `记录已是格式 ${target}，未改`,
    }
  }
  if (target === expectedDataSchema(workspace.files) && to == null) {
    const migrated = await migrateLiveAppStorage(appId, workspace.files, storage)
    if (migrated.error) throw new Error(migrated.error)
    return {
      toolCallId: call.id,
      name: call.name,
      content: migrated.changed
        ? `已把记录从格式 ${from} 升级到 ${target}`
        : `记录已是格式 ${target}，未改`,
    }
  }
  const next = applyMigrationsToward(workspace.files, storage, target)
  await replaceAppStorage(appId, next)
  return {
    toolCallId: call.id,
    name: call.name,
    content: `已把记录从格式 ${from} ${target > from ? '升级' : '回退'}到 ${target}`,
  }
}

export async function execListAppVersions(
  workspace: WorkspaceState,
  call: ToolCall,
): Promise<ToolResult> {
  const appId = requireAppId(workspace)
  const rows = await listAppVersionMetas(appId)
  return {
    toolCallId: call.id,
    name: call.name,
    content: formatVersionIndexLines(rows),
  }
}

export async function execRestoreAppVersion(
  workspace: WorkspaceState,
  call: ToolCall,
): Promise<ToolResult> {
  const appId = requireAppId(workspace)
  const { versionId } = parseArgs<{ versionId: string }>(call.arguments)
  if (typeof versionId !== 'string' || !versionId.trim()) {
    throw new Error('需要 versionId（来自 list_app_versions）')
  }
  const app = await getApp(appId, { restorePoint: true })
  if (!app) throw new Error('缺少当前应用')
  const restored = await restoreAppVersionById(app, versionId.trim())
  workspace.files = { ...restored.files }
  Object.assign(workspace.meta, restoredSettings(restored))
  if (restored.entry) workspace.meta.entry = restored.entry
  workspace.meta.createPlan = restored.createPlan ?? null
  workspace.meta.appSpec = restored.appSpec ?? null
  workspace.mutatedThisRun = true
  return {
    toolCallId: call.id,
    name: call.name,
    content: `已换回 ${versionId.trim()}`,
  }
}

export async function execCommitAppVersion(
  workspace: WorkspaceState,
  call: ToolCall,
): Promise<ToolResult> {
  const appId = requireAppId(workspace)
  const { label } = parseArgs<{ label?: string }>(call.arguments)
  const app = await getApp(appId)
  if (!app) throw new Error('缺少当前应用')
  const named = typeof label === 'string' ? label.trim() : ''
  const meta = await commitLabeledAppVersion({
    app: {
      ...app,
      ...settingsAtSave(app, workspace.meta),
      files: workspace.files,
      createPlan: workspace.meta.createPlan ?? app.createPlan,
      appSpec: workspace.meta.appSpec ?? app.appSpec,
    },
    label: named || '检查点',
  })
  return {
    toolCallId: call.id,
    name: call.name,
    content: meta ? `已记下 ${meta.id}` : '当前应用不能记下版本',
  }
}
