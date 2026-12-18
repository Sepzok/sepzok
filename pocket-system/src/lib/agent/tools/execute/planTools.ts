import type {
  ToolCall,
  ToolResult,
  WorkspaceState,
} from '../types.ts'
import { TASK_BRIEF_MAX_CHARS } from '../types.ts'
import { parseArgs } from '../workspace.ts'
import {
  applyCreatePlanUpdate,
  createPlanArgsReplaceStructure,
  createPlanDisplayIcon,
  createPlanIconChangeGate,
  createPlanPatchFromBrief,
  createPlanIconArgError,
  createPlanIconSchemaEchoNote,
  createPlanPatchFromToolArgs,
  createPlanQualityError,
  seedCreatePlanLockedIcon,
  createPlanSkipReasonError,
  formatCreatePlanToolReceipt,
  hasUsableCreatePlan,
  userPromptAllowsIconChange,
} from '../../../studio/createPlan.ts'
import {
  applyAppSpecPatch,
  appSpecPatchLooksLikeSourceDump,
  formatAppSpecText,
} from '../../../studio/appSpec.ts'
import { persistAppSpecFile, persistCreatePlanFile } from '../../../studio/planSync.ts'
import { emitModelPlanGate } from '../../../studio/studioEvents/emit.ts'
import { waitingForCreatePlanConfirm } from '../../../studio/createPlanChatConfirm.ts'
import { ideaDiscussWriteHeldMessage } from '../../../studio/ideaDiscuss.ts'
import {
  receiptTaskBriefCleared,
  receiptTaskBriefKept,
  receiptTaskBriefUpdated,
} from '../toolReceipt.ts'

export function execUpdateCreatePlan(
  workspace: WorkspaceState,
  call: ToolCall,
): ToolResult {
  const name = call.name
  const args = parseArgs<{
    goal?: unknown
    items?: unknown
    groups?: unknown
    outOfScope?: unknown
    replace?: unknown
    plan?: unknown
    text?: unknown
    name?: unknown
    description?: unknown
    icon?: unknown
    preview?: unknown
    previewStatus?: unknown
    iconStatus?: unknown
  }>(call.arguments)
  const current = workspace.meta.createPlan
  const hadUsablePlan = hasUsableCreatePlan(current)
  const locale = workspace.locale === 'en' ? 'en' : 'zh-CN'
  const iconArgErr = createPlanIconArgError(args.icon, locale)
  if (iconArgErr) {
    return {
      toolCallId: call.id,
      name,
      content: iconArgErr,
      isError: true,
    }
  }
  let patch = createPlanPatchFromToolArgs(args)
  if (args.plan != null && !patch.items?.length) {
    return {
      toolCallId: call.id,
      name,
      content: locale === 'en'
        ? 'Send plan as a list of checkable sentences.'
        : '请用短句数组提交计划，每项写一条能验收的要求。',
      isError: true,
    }
  }
  const iconEchoNote =
    createPlanIconSchemaEchoNote(args.icon, locale) ??
    (patch.icon ? createPlanIconSchemaEchoNote(patch.icon, locale) : null) ??
    ''
  const lockedIcon = createPlanDisplayIcon(current, workspace.meta.icon)
  const iconOnly = createPlanPatchIsIconOnly(patch)
  const iconGate = createPlanIconChangeGate(lockedIcon, patch.icon, {
    allow: userPromptAllowsIconChange(workspace.lastUserPrompt),
    locale,
    iconOnly,
  })
  if (iconGate?.rejectOnly) {
    return {
      toolCallId: call.id,
      name,
      content: iconGate.message,
      isError: true,
    }
  }
  let iconStripNote = ''
  if (iconGate?.strip) {
    patch = { ...patch, icon: undefined }
    delete (patch as { icon?: unknown }).icon
    iconStripNote = iconGate.message
  }
  const skipErr = createPlanSkipReasonError(
    current,
    patch,
    locale,
  )
  if (skipErr) {
    return {
      toolCallId: call.id,
      name,
      content: skipErr,
      isError: true,
    }
  }
  const next = seedCreatePlanLockedIcon(
    applyCreatePlanUpdate(current, patch),
    lockedIcon,
  )
  const replacingStructure = createPlanArgsReplaceStructure(args)
  const pitchSources = [
    next.name,
    current?.name,
    current?.goal,
    workspace.meta.createIdeaHint?.ideaNotes,
  ]
  if (replacingStructure) {
    const qualityErr = createPlanQualityError(next, locale, pitchSources)
    if (qualityErr) {
      return {
        toolCallId: call.id,
        name,
        content: qualityErr,
        isError: true,
      }
    }
  }
  workspace.meta.createPlan = next
  workspace.files = persistCreatePlanFile(workspace.files, next, current)
  if (next.name) workspace.meta.name = next.name
  if (next.description) workspace.meta.description = next.description
  if (next.icon) workspace.meta.icon = next.icon
  if (next !== current && hasUsableCreatePlan(next)) {
    emitModelPlanGate(hadUsablePlan, { createPlan: next })
  }
  const baseReceipt = formatCreatePlanToolReceipt(next, locale)
  const receipt = waitingForCreatePlanConfirm(workspace.files, next)
    ? `${baseReceipt}\n${ideaDiscussWriteHeldMessage(locale === 'en' ? 'en' : 'zh-CN')}`
    : baseReceipt
  const notes = [iconStripNote, iconEchoNote].filter(Boolean).join('\n')
  return {
    toolCallId: call.id,
    name,
    content: notes ? `${receipt}\n${notes}` : receipt,
  }
}

/** True when the patch only touches the launcher icon (no plan body / name / …). */
function createPlanPatchIsIconOnly(
  patch: ReturnType<typeof createPlanPatchFromToolArgs>,
): boolean {
  return (
    patch.icon !== undefined &&
    patch.goal === undefined &&
    patch.items === undefined &&
    patch.groups === undefined &&
    patch.outOfScope === undefined &&
    patch.name === undefined &&
    patch.description === undefined &&
    patch.previewStatus === undefined &&
    patch.iconStatus === undefined &&
    patch.provideActions === undefined &&
    patch.invokeActions === undefined
  )
}

export function execUpdateTaskBrief(
  workspace: WorkspaceState,
  call: ToolCall,
): ToolResult {
  const name = call.name
  const { brief } = parseArgs<{ brief: string }>(call.arguments)
  const text = typeof brief === 'string' ? brief.trim() : ''
  if (!text) {
    return {
      toolCallId: call.id,
      name,
      content: receiptTaskBriefCleared(workspace.locale),
    }
  }
  const clipped = text.slice(0, TASK_BRIEF_MAX_CHARS)
  const current = workspace.meta.createPlan
  const hadUsablePlan = hasUsableCreatePlan(current)
  const patch = createPlanPatchFromBrief(clipped)
  if (hadUsablePlan && (patch.items?.length ?? 0) < 2) {
    return {
      toolCallId: call.id,
      name,
      content: receiptTaskBriefKept(workspace.locale),
    }
  }
  const next = applyCreatePlanUpdate(
    current,
    patch,
  )
  if (!hasUsableCreatePlan(next)) {
    throw new Error(
      workspace.locale === 'en'
        ? 'Could not turn that brief into a plan. Use short lines for the goal and items.'
        : '这段说明写不成计划。请用短句写下目标和要做的事。',
    )
  }
  workspace.meta.createPlan = next
  workspace.files = persistCreatePlanFile(workspace.files, next, current)
  emitModelPlanGate(hadUsablePlan, { createPlan: next })
  return {
    toolCallId: call.id,
    name,
    content: receiptTaskBriefUpdated(
      clipped.length,
      text.length > TASK_BRIEF_MAX_CHARS ? TASK_BRIEF_MAX_CHARS : undefined,
      workspace.locale,
    ),
  }
}

export function execUpdateAppSpec(
  workspace: WorkspaceState,
  call: ToolCall,
): ToolResult {
  const name = call.name
  const args = parseArgs<{
    purpose?: unknown
    usage?: unknown
    data?: unknown
    features?: unknown
    outOfScope?: unknown
  }>(call.arguments)
  const patch = {
    purpose: typeof args.purpose === 'string' ? args.purpose : undefined,
    usage: typeof args.usage === 'string' ? args.usage : undefined,
    data: typeof args.data === 'string' ? args.data : undefined,
    features: Array.isArray(args.features)
      ? args.features.filter((row): row is string => typeof row === 'string')
      : undefined,
    outOfScope: Array.isArray(args.outOfScope)
      ? args.outOfScope.filter((row): row is string => typeof row === 'string')
      : undefined,
  }
  if (appSpecPatchLooksLikeSourceDump(patch)) {
    return {
      toolCallId: call.id,
      name,
      content:
        workspace.locale === 'en'
          ? 'Could not update the app blueprint. Write purpose / usage / data in plain language, not source or tool names.'
          : '写不成应用蓝图。请用白话写用途、用法、数据，不要贴源码或工具名。',
      isError: true,
    }
  }
  const next = applyAppSpecPatch(workspace.meta.appSpec, patch)
  if (!next) {
    return {
      toolCallId: call.id,
      name,
      content:
        workspace.locale === 'en'
          ? 'Could not update the app blueprint. Write purpose / usage / data in plain language, not source or tool names.'
          : '写不成应用蓝图。请用白话写用途、用法、数据，不要贴源码或工具名。',
      isError: true,
    }
  }
  workspace.meta.appSpec = next
  workspace.files = persistAppSpecFile(workspace.files, next)
  const text = formatAppSpecText(next) || ''
  return {
    toolCallId: call.id,
    name,
    content:
      workspace.locale === 'en'
        ? `Updated the app blueprint.\n${text}`
        : `已更新应用蓝图。\n${text}`,
  }
}
