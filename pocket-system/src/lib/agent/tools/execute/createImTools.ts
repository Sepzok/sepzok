import { getLocale } from '../../../i18n/runtime.ts'
import { ideaCapabilityIdsFromDraft } from '../../../createGuide/ideaCapabilities.ts'
import {
  luckyCustomTopic,
  type IdeaCategoryId,
} from '../../../createGuide/createIdeaLucky.ts'
import { isCustomStoreId } from '../../../createGuide/taxonomyCore.ts'
import type {
  ExecuteToolOptions,
  ToolCall,
  ToolResult,
  WorkspaceMeta,
  WorkspaceState,
} from '../types.ts'
import { parseArgs } from '../workspace.ts'
import { shouldBlockIdeaDiscussWrites, suggestIdeaBlockedByPlanMessage } from '../../../studio/ideaDiscuss.ts'
import { hasUsableCreatePlan } from '../../../studio/createPlan.ts'

export function resolveSuggestIdeaOpts(
  hint: WorkspaceMeta['createIdeaHint'] | undefined,
  note: string,
): {
  categoryId?: IdeaCategoryId
  categoryIds?: IdeaCategoryId[]
  topicId?: string
  topicIds?: string[]
  capabilityIds?: string[]
  customTopic: ReturnType<typeof luckyCustomTopic>
  excludeTitles?: string[]
  excludeGoals?: string[]
  freshnessPriorCount?: number
  historyNotes?: string[]
  prefHints?: string
  actionHints?: string
  opinion?: string
  sparkKeywords?: string[]
} {
  const custom = luckyCustomTopic({
    categoryId: hint?.categoryId,
    topicId: hint?.topicId,
    categoryCustom: hint?.categoryCustom ?? '',
    topicCustom: hint?.topicCustom ?? '',
  })
  const excludeTitles = (hint?.excludeTitles ?? [])
    .map((row) => row.trim())
    .filter(Boolean)
  const excludeGoals = (hint?.excludeGoals ?? [])
    .map((row) => row.trim())
    .filter(Boolean)
  const freshnessPriorCount =
    typeof hint?.freshnessPriorCount === 'number' &&
    Number.isFinite(hint.freshnessPriorCount)
      ? Math.max(0, Math.floor(hint.freshnessPriorCount))
      : undefined
  const historyNotes = (hint?.historyNotes ?? [])
    .map((row) => row.trim())
    .filter(Boolean)
  const prefHints = hint?.prefHints?.trim() || undefined
  const actionHints = hint?.actionHints?.trim() || undefined
  const categoryIds = (hint?.categoryIds ?? [])
    .map((row) => row.trim())
    .filter((id): id is IdeaCategoryId => Boolean(id) && !isCustomStoreId(id))
  const topicIds = (hint?.topicIds ?? []).map((row) => row.trim()).filter(Boolean)
  const capabilityIds = ideaCapabilityIdsFromDraft({
    capabilityIds: hint?.capabilityIds,
  })
  const ideaNotes = hint?.ideaNotes?.trim() || ''
  const sparkKeywords = (hint?.sparkPicks ?? [])
    .map((row) => row.trim())
    .filter(Boolean)
    .slice(0, 6)
  return {
    categoryId:
      custom || !hint?.categoryId || isCustomStoreId(hint.categoryId)
        ? undefined
        : (hint.categoryId as IdeaCategoryId),
    categoryIds: custom || !categoryIds.length ? undefined : categoryIds,
    topicId:
      custom || !hint?.topicId || isCustomStoreId(hint.topicId)
        ? undefined
        : hint.topicId,
    topicIds: custom || !topicIds.length ? undefined : topicIds,
    capabilityIds: capabilityIds.length ? capabilityIds : undefined,
    customTopic: custom,
    excludeTitles: excludeTitles.length ? excludeTitles : undefined,
    excludeGoals: excludeGoals.length ? excludeGoals : undefined,
    freshnessPriorCount,
    historyNotes: historyNotes.length ? historyNotes : undefined,
    prefHints,
    actionHints,
    opinion: note || ideaNotes || undefined,
    sparkKeywords: sparkKeywords.length ? sparkKeywords : undefined,
  }
}

export async function execSuggestIdea(
  workspace: WorkspaceState,
  call: ToolCall,
  _options?: ExecuteToolOptions,
): Promise<ToolResult> {
  const args = parseArgs(call.arguments) as { note?: unknown }
  const note = typeof args.note === 'string' ? args.note.trim() : ''
  const locale = getLocale() === 'en' ? 'en' : 'zh-CN'
  if (hasUsableCreatePlan(workspace.meta.createPlan)) {
    return {
      toolCallId: call.id,
      name: call.name,
      content: suggestIdeaBlockedByPlanMessage(locale),
      isError: true,
    }
  }
  const resolved = resolveSuggestIdeaOpts(workspace.meta.createIdeaHint, note)
  const request = (resolved.opinion || '').trim()
  if (!request) {
    return {
      toolCallId: call.id,
      name: call.name,
      content:
        locale === 'en'
          ? 'suggest_idea needs the user request.'
          : 'suggest_idea 需要用户原话。',
      isError: true,
    }
  }
  const avoid = [...(resolved.excludeTitles ?? []), ...(resolved.excludeGoals ?? [])]
    .map((row) => row.trim())
    .filter(Boolean)
    .slice(0, 8)
  const requestText = avoid.length
    ? `${request}\n${locale === 'en' ? 'Do not repeat these ideas:' : '不要重复这些想法：'}\n${avoid.join('\n')}`
    : request
  try {
    const { generateIdeaFromRequest } = await import(
      '../../../createGuide/ideaFromRequest.ts'
    )
    const idea = await generateIdeaFromRequest({
      locale,
      request: requestText,
      createSessionAppId: workspace.currentAppId,
    })
    return {
      toolCallId: call.id,
      name: call.name,
      content: JSON.stringify({ title: idea.title, goal: idea.goal }),
    }
  } catch (err) {
    const code = err instanceof Error ? err.message : String(err)
    return {
      toolCallId: call.id,
      name: call.name,
      content: code || '想词失败',
      isError: true,
    }
  }
}

export function execUpdateIdea(
  _workspace: WorkspaceState,
  call: ToolCall,
): ToolResult {
  const args = parseArgs(call.arguments) as { title?: unknown; goal?: unknown }
  const title = typeof args.title === 'string' ? args.title.trim() : ''
  const goal = typeof args.goal === 'string' ? args.goal.trim() : ''
  if (!title || !goal) {
    return {
      toolCallId: call.id,
      name: call.name,
      content:
        _workspace.locale === 'en'
          ? 'update_idea needs title and goal.'
          : 'update_idea 需要 title 和 goal。',
      isError: true,
    }
  }
  return {
    toolCallId: call.id,
    name: call.name,
    content: JSON.stringify({ title, goal }),
  }
}

export function execAdoptIdea(
  workspace: WorkspaceState,
  call: ToolCall,
): ToolResult {
  workspace.ideaDiscussAdopted = true
  workspace.ideaDiscussActive = false
  const waitForConfirm = shouldBlockIdeaDiscussWrites({
    files: workspace.files,
    messages: [],
    adoptedThisLoop: true,
    toolName: 'write_file',
    createPlan: workspace.meta.createPlan,
    harnessPackId: workspace.harnessPackId,
  })
  const wait =
    workspace.locale === 'en'
      ? 'Idea adopted. Write plans/1.md (or update_create_plan with two checkable steps), then wait for a making request. Do not write app files yet.'
      : '想法已采纳。请写 plans/1.md（或 update_create_plan，两条能勾的步骤），等用户发出要做的需求后再写应用文件。'
  return {
    toolCallId: call.id,
    name: call.name,
    content: JSON.stringify({
      adopted: true,
      writesUnlocked: !waitForConfirm,
      ...(waitForConfirm ? { wait } : {}),
    }),
  }
}
