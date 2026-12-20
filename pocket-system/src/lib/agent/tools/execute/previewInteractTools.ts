import { prepareRecords } from './gateTools.ts'
import {
  formatInteractContent,
  MAX_INTERACT_PREVIEW_PER_RUN,
  runPreviewInteract,
  type PreviewInteractRequest,
} from '../../previewInteract.ts'
import type { InteractPreviewAction } from '../../../runtime.ts'
import type { ToolCall, ToolResult, WorkspaceState } from '../types.ts'
import { parseArgs } from '../workspace.ts'

const ACTIONS = new Set<InteractPreviewAction>([
  'snapshot',
  'click',
  'fill',
  'screenshot',
  'wait',
])

function parseAction(raw: unknown): InteractPreviewAction | null {
  const action = String(raw || '').trim()
  if (!ACTIONS.has(action as InteractPreviewAction)) return null
  return action as InteractPreviewAction
}

export async function execInteractPreview(
  workspace: WorkspaceState,
  call: ToolCall,
): Promise<ToolResult> {
  const name = call.name
  const max = workspace.maxInteractPreviewPerRun
  if (max != null && workspace.interactPreviewCount >= max) {
    return {
      toolCallId: call.id,
      name,
      content: `本轮 interact_preview 已达上限（${max}）。不要再空转查看预览；不挡 finish。`,
      isError: true,
    }
  }

  const args = parseArgs<{
    action?: string
    ref?: string
    selector?: string
    value?: string
    text?: string
    timeoutMs?: number
  }>(call.arguments)
  const action = parseAction(args.action)
  if (!action) {
    return {
      toolCallId: call.id,
      name,
      content: 'action 须为 snapshot、click、fill、screenshot 或 wait',
      isError: true,
    }
  }

  workspace.interactPreviewCount += 1
  const request: PreviewInteractRequest = {
    action,
    ref: args.ref,
    selector: args.selector,
    value: args.value,
    text: args.text,
    timeoutMs: args.timeoutMs,
  }
  prepareRecords(workspace)
  const result = await runPreviewInteract(workspace, {
    recordContractVersion: workspace.meta.recordContractVersion,
    requestedCapabilities: workspace.meta.requestedCapabilities ?? undefined,
    files: workspace.files,
    entry: workspace.meta.entry || 'index.html',
    request,
  })
  const content = formatInteractContent(result)
  if (result.unsupported) {
    return { toolCallId: call.id, name, content, isError: true }
  }
  if (!result.ok) {
    return { toolCallId: call.id, name, content, isError: true }
  }
  const images =
    result.dataUrl && action === 'screenshot' ? [result.dataUrl] : undefined
  if (images) workspace.interactPreviewScreenshotCount += 1
  return { toolCallId: call.id, name, content, images }
}

export { MAX_INTERACT_PREVIEW_PER_RUN }
