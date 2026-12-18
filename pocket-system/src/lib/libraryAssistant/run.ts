import type { ApiSettings, PocketApp } from '../../types'
import { assertPointsAvailable } from '../cloud/pointsSpendGuard.ts'
import {
  chatCompletions,
  normalizeChatCompletionMessage,
  type ChatCompletionMessage,
} from '../chatClient'
import { buildUserContentWithImages, type MessageContent } from '../llm/messageContent.ts'
import { isHomeApp } from '../homes'
import { t } from '../i18n/runtime.ts'
import { isArchived } from '../libraryOrg'
import {
  LIBRARY_ASSISTANT_SYSTEM_PROMPT,
  QUICK_CLASSIFY_USER_PROMPT,
  QUICK_ONESHOT_USER_PROMPT,
} from './prompt'
import {
  appToAssistantSummary,
  type MutationPlan,
  parseMutationPlan,
} from './mutations'
import {
  LIBRARY_ASSISTANT_TOOLS,
  executeLibraryTool,
} from './tools'

const MAX_TURNS = 6

type LlmMessage =
  | {
      role: 'system' | 'user' | 'assistant'
      content: MessageContent
      tool_calls?: ChatCompletionMessage['tool_calls']
    }
  | { role: 'tool'; tool_call_id: string; content: string }

export interface LibraryAssistantEvent {
  type: 'status' | 'assistant' | 'error' | 'propose'
  text?: string
  plan?: MutationPlan
}

export interface LibraryAssistantResult {
  assistantText: string
  plan: MutationPlan | null
}

function businessApps(apps: PocketApp[]): PocketApp[] {
  return apps.filter((a) => !isHomeApp(a))
}

function appsContextBlock(apps: PocketApp[], mode: 'active' | 'all'): string {
  const list =
    mode === 'active' ? apps.filter((a) => !isArchived(a)) : apps
  return JSON.stringify({
    apps: list.map(appToAssistantSummary),
  })
}

async function runLoop(options: {
  settings: ApiSettings
  userPrompt: string
  apps: PocketApp[]
  signal?: AbortSignal
  onEvent?: (e: LibraryAssistantEvent) => void
  /** Optional image data URLs for the current user turn. */
  imageDataUrls?: string[]
}): Promise<LibraryAssistantResult> {
  const { settings, userPrompt, apps, signal, onEvent, imageDataUrls } = options
  const catalog = businessApps(apps)
  const userContent: MessageContent =
    imageDataUrls?.length
      ? buildUserContentWithImages(userPrompt, imageDataUrls)
      : userPrompt
  if (imageDataUrls?.length) {
    onEvent?.({
      type: 'status',
      text: t('library.assistant.describingImages'),
    })
  }
  const messages: LlmMessage[] = [
    { role: 'system', content: LIBRARY_ASSISTANT_SYSTEM_PROMPT },
    { role: 'user', content: userContent },
  ]

  let assistantText = ''
  let plan: MutationPlan | null = null

  for (let turn = 0; turn < MAX_TURNS; turn++) {
    if (signal?.aborted) throw new Error(t('library.assistant.error.cancelled'))
    onEvent?.({
      type: 'status',
      text:
        turn === 0
          ? t('library.assistant.status.thinking')
          : t('library.assistant.status.continue'),
    })

    assertPointsAvailable({ surface: 'chat' })
    const response = await chatCompletions({
      usageSource: { kind: 'assistant' },
      settings,
      messages,
      tools: LIBRARY_ASSISTANT_TOOLS,
      toolChoice: 'auto',
      signal,
      maxTokens: 4096,
      thinking: 'disabled',
    })

    const message = normalizeChatCompletionMessage(response.message)
    const content = (message.content || '').trim()
    if (content) assistantText = content

    const toolCalls = message.tool_calls || []
    if (!toolCalls.length) {
      // After a plan exists, keep long copy on the plan card — do not dump
      // another essay into chat on a trailing text-only turn.
      if (content && !plan) {
        onEvent?.({ type: 'assistant', text: content })
      }
      return { assistantText, plan }
    }

    messages.push({
      role: 'assistant',
      content: message.content,
      tool_calls: toolCalls,
    })

    let proposedThisTurn = false
    for (const tc of toolCalls) {
      const name = tc.function.name
      const result = await executeLibraryTool(
        name,
        tc.function.arguments,
        catalog,
      )
      if (result.kind === 'propose') {
        plan = result.plan
        proposedThisTurn = true
        // Plan card owns rationale; chat only gets a short ready line.
        onEvent?.({
          type: 'propose',
          plan: result.plan,
          text: t('library.assistant.status.planReady'),
        })
      } else if (result.kind === 'error') {
        onEvent?.({ type: 'error', text: result.content })
      }
      messages.push({
        role: 'tool',
        tool_call_id: tc.id,
        content: result.content,
      })
    }
    // Same turn as propose, or any turn after a plan is already open: skip the
    // long assistant essay so the confirm surface is not buried.
    if (!proposedThisTurn && content && !plan) {
      onEvent?.({ type: 'assistant', text: content })
    }
  }

  return { assistantText, plan }
}

export async function runLibraryAssistantChat(options: {
  settings: ApiSettings
  userPrompt: string
  apps: PocketApp[]
  history?: { role: 'user' | 'assistant'; content: string }[]
  signal?: AbortSignal
  onEvent?: (e: LibraryAssistantEvent) => void
  imageDataUrls?: string[]
}): Promise<LibraryAssistantResult> {
  const historyBlock =
    options.history?.length
      ? `\n\n【近期对话】\n${options.history
          .slice(-8)
          .map((m) => `${m.role}: ${m.content}`)
          .join('\n')}`
      : ''
  const prompt = `${options.userPrompt}${historyBlock}

【当前活跃应用】
${appsContextBlock(businessApps(options.apps), 'active')}`

  return runLoop({
    settings: options.settings,
    userPrompt: prompt,
    apps: options.apps,
    signal: options.signal,
    onEvent: options.onEvent,
    imageDataUrls: options.imageDataUrls,
  })
}

export async function runQuickClassify(options: {
  settings: ApiSettings
  apps: PocketApp[]
  signal?: AbortSignal
  onEvent?: (e: LibraryAssistantEvent) => void
}): Promise<LibraryAssistantResult> {
  const active = businessApps(options.apps).filter((a) => !isArchived(a))
  const prompt = `${QUICK_CLASSIFY_USER_PROMPT}

【应用列表】
${JSON.stringify({ apps: active.map(appToAssistantSummary) })}`

  return runLoop({
    settings: options.settings,
    userPrompt: prompt,
    apps: options.apps,
    signal: options.signal,
    onEvent: options.onEvent,
  })
}

export async function runQuickOneshotDetect(options: {
  settings: ApiSettings
  apps: PocketApp[]
  signal?: AbortSignal
  onEvent?: (e: LibraryAssistantEvent) => void
}): Promise<LibraryAssistantResult> {
  const active = businessApps(options.apps).filter((a) => !isArchived(a))
  const prompt = `${QUICK_ONESHOT_USER_PROMPT}

【应用列表】
${JSON.stringify({ apps: active.map(appToAssistantSummary) })}`

  return runLoop({
    settings: options.settings,
    userPrompt: prompt,
    apps: options.apps,
    signal: options.signal,
    onEvent: options.onEvent,
  })
}

/** Re-export for UI apply path */
export { parseMutationPlan }
