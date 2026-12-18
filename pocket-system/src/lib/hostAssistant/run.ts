import type { ApiSettings } from '../../types.ts'
import { assertPointsAvailable } from '../cloud/pointsSpendGuard.ts'
import {
  chatCompletions,
  normalizeChatCompletionMessage,
  type ChatCompletionMessage,
} from '../chatClient.ts'
import { flattenToText } from '../llm/messageContent.ts'
import { t } from '../i18n/runtime.ts'
import { chatNetworkSettings, chatUsesOfficialPoints } from '../voiceChat/route.ts'
import type { VoiceChatReplyPhase, VoiceChatTurn } from '../voiceChat/reply.ts'
import {
  claimsCreateEntryDone,
  createEntryRepair,
  expandHostAssistantHistory,
  type HostHistoryMessage,
} from './history.ts'
import { buildHostAssistantSystemPrompt } from './prompt.ts'
import {
  executeHostAssistantTool,
  HOST_ASSISTANT_LEAVING_TOOLS,
  hostAssistantTools,
  type ExecutedHostAction,
  type HostAssistantAsk,
} from './tools.ts'

export const HOST_ASSISTANT_MAX_TURNS = 6
export const HOST_ASSISTANT_REPLY_MAX_TOKENS = 768

type LlmMessage =
  | {
      role: 'system'
      content: string
    }
  | HostHistoryMessage

export type HostAssistantEvent =
  | { type: 'status'; phase: VoiceChatReplyPhase }
  | { type: 'assistant'; text: string }
  | { type: 'action'; action: ExecutedHostAction }

export type HostAssistantResult = {
  assistantText: string
  executedActions: ExecutedHostAction[]
  /** Model-written question with clickable options; waits for user choice. */
  ask?: HostAssistantAsk
  /** Model-written follow-ups; kept on the stored reply so returning still shows them. */
  nextSteps?: string[]
}

function resultOf(
  assistantText: string,
  executedActions: ExecutedHostAction[],
  nextSteps: string[] | undefined,
  ask: HostAssistantAsk | undefined,
): HostAssistantResult {
  return {
    assistantText,
    executedActions,
    ...(ask ? { ask } : {}),
    ...(!ask && nextSteps?.length ? { nextSteps } : {}),
  }
}

export async function runHostAssistant(options: {
  turns: readonly VoiceChatTurn[]
  carryOver?: string
  settings?: ApiSettings
  signal?: AbortSignal
  onEvent?: (e: HostAssistantEvent) => void
  /** Test seam. Production calls chatCompletions. */
  complete?: (input: {
    messages: LlmMessage[]
    signal?: AbortSignal
  }) => Promise<{ message: ChatCompletionMessage }>
}): Promise<HostAssistantResult> {
  const { turns, carryOver = '', signal, onEvent } = options
  const messages: LlmMessage[] = [
    { role: 'system', content: buildHostAssistantSystemPrompt(carryOver) },
    ...expandHostAssistantHistory(turns),
  ]

  const latestUserTurn = [...turns].reverse().find((item) => item.role === 'user')
  const latestUserText = latestUserTurn
    ? flattenToText(latestUserTurn.content).trim()
    : undefined

  let assistantText = ''
  const executedActions: ExecutedHostAction[] = []
  let nextSteps: string[] | undefined
  let pendingAsk: HostAssistantAsk | undefined

  async function finishTurn(): Promise<HostAssistantResult> {
    if (pendingAsk) {
      return resultOf(
        assistantText || pendingAsk.question,
        executedActions,
        undefined,
        pendingAsk,
      )
    }
    const repair = createEntryRepair({
      assistantText,
      turns,
      executed: executedActions,
    })
    if (repair) {
      const result = await executeHostAssistantTool(
        'navigate_host',
        JSON.stringify({
          destination: 'create',
          ...(repair.seedDraft ? { seedDraft: repair.seedDraft } : {}),
        }),
      )
      if (result.executed) {
        executedActions.push(result.executed)
        onEvent?.({ type: 'action', action: result.executed })
        if (!claimsCreateEntryDone(assistantText)) {
          assistantText = t('voiceChat.reply.openedCreate')
          onEvent?.({ type: 'assistant', text: assistantText })
        }
      } else {
        assistantText = result.content
        nextSteps = undefined
        onEvent?.({ type: 'assistant', text: assistantText })
      }
    }
    return resultOf(assistantText, executedActions, nextSteps, undefined)
  }

  for (let turn = 0; turn < HOST_ASSISTANT_MAX_TURNS; turn++) {
    if (signal?.aborted) throw new Error('已取消')
    onEvent?.({ type: 'status', phase: turn === 0 ? 'thinking' : 'continuing' })

    const settings = options.settings ?? chatNetworkSettings()
    assertPointsAvailable({ surface: 'chat', official: chatUsesOfficialPoints(settings) })
    const response = options.complete
      ? await options.complete({ messages, signal })
      : await chatCompletions({
          usageSource: { kind: 'assistant' },
          settings,
          messages,
          tools: hostAssistantTools(),
          toolChoice: 'auto',
          signal,
          maxTokens: HOST_ASSISTANT_REPLY_MAX_TOKENS,
          thinking: 'disabled',
        })

    const message = normalizeChatCompletionMessage(response.message)
    const content = (message.content || '').trim()
    if (content) {
      assistantText = content
      onEvent?.({ type: 'assistant', text: content })
    }

    const toolCalls = message.tool_calls || []
    if (!toolCalls.length) return finishTurn()

    messages.push({
      role: 'assistant',
      content: message.content,
      tool_calls: toolCalls,
    })

    const hasAskUser = toolCalls.some((tc) => tc.function.name === 'ask_user')
    for (const tc of toolCalls) {
      if (
        hasAskUser &&
        HOST_ASSISTANT_LEAVING_TOOLS.has(
          tc.function.name as ExecutedHostAction['tool'],
        )
      ) {
        messages.push({
          role: 'tool',
          tool_call_id: tc.id,
          content: '已调用 ask_user 等待用户选择，本轮不提前跳转或执行。',
        })
        continue
      }
      const result = await executeHostAssistantTool(
        tc.function.name,
        tc.function.arguments,
        { latestUserText },
      )
      if (result.ask) {
        pendingAsk = result.ask
        assistantText = result.ask.question
        nextSteps = undefined
        onEvent?.({ type: 'assistant', text: assistantText })
      }
      if (!pendingAsk && result.nextSteps?.length) nextSteps = result.nextSteps
      if (result.executed) {
        executedActions.push(result.executed)
        onEvent?.({ type: 'action', action: result.executed })
      }
      messages.push({
        role: 'tool',
        tool_call_id: tc.id,
        content: result.content,
      })
    }
    if (pendingAsk) return finishTurn()
    // Reply text and suggestions arrived together: nothing left to ask the model.
    if (
      content &&
      toolCalls.every((tc) => tc.function.name === 'suggest_next_steps')
    ) {
      return finishTurn()
    }
  }

  return finishTurn()
}
