import type { WorkspaceState } from '../agent/tools/types.ts'
import {
  isCreatePlanEditionSealed,
  openNextCreatePlanEdition,
} from './createPlan.ts'
import { isPlanDocPath } from './planFiles.ts'
import { persistCreatePlanFile } from './planSync.ts'

const APP_FILE_WRITE_TOOLS = new Set(['write_file', 'edit_file', 'delete_file'])

export function isAppFileWriteTool(toolName: string | undefined): boolean {
  return Boolean(toolName && APP_FILE_WRITE_TOOLS.has(toolName))
}

export function shouldHoldAppFileWriteForPlanEdition(opts: {
  toolName?: string
  path?: string
  createPlan?: import('./createPlanTypes.ts').CreatePlan | null
}): boolean {
  if (!isAppFileWriteTool(opts.toolName)) return false
  if (isPlanDocPath(opts.path)) return false
  const plan = opts.createPlan
  if (!plan) return false
  if (plan.editionRewritePending) return true
  return isCreatePlanEditionSealed(plan)
}

export function openPlanEditionBeforeAppWrite(workspace: WorkspaceState): void {
  const plan = workspace.meta.createPlan
  if (!plan || !isCreatePlanEditionSealed(plan)) return
  const next = openNextCreatePlanEdition(plan)
  workspace.files = persistCreatePlanFile(workspace.files, next, plan)
  workspace.meta.createPlan = next
  workspace.emitCreatePlan = true
}

export function editionRewriteWriteHeldMessage(locale: 'zh-CN' | 'en'): string {
  return locale === 'en'
    ? 'This edition needs a full plan before app files change. Call update_create_plan with the complete checklist for this round: keep standing items, change what this round needs, drop what no longer applies (not a delta-only patch). Then write app files.'
    : '这一版要先写好完整计划再改应用文件。请用 update_create_plan 提交本轮完整清单：保留仍要做的项，改本轮要动的，去掉不再做的（不要只写增量）。然后再写应用文件。'
}