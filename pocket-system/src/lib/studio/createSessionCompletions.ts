/**
 * Create-session LLM cassette routing (like a scoped VCR).
 * Replay binds here only — never on HOST_SPACES.llmChat or chatClient transport.
 */

import type { ApiSettings, LlmCapabilityId } from '../../types.ts'
import {
  agentMaxTokenPlan,
  chatCompletions,
  extractThinking,
  humanizeHttpError,
  normalizeChatCompletionMessage,
  parseTokenUsage,
  resolveChatTemperature,
  resolveThinkingField,
  type ChatCompletionMessage,
  type FinishReason,
  ApiRequestError,
} from '../chatClient.ts'
import { effectiveAiTransport } from '../cloud/preferOfficialCloud.ts'
import {
  createReplayChatFacade,
  isCreateReplayBoundTo,
} from './replayChatRegistry.ts'

/** Call sites that must use bound replay during create/remix instead of global transport. */
export const CREATE_SESSION_ONESHOT_SITES = [
  'src/lib/studio/createBrief.ts',
  'src/lib/createGuide/generateIdea.ts',
  'src/lib/createGuide/brainstormKeywords/llmFetch.ts',
  'src/lib/createGuide/discoverIdeaBatch.ts',
  'src/lib/llm/sidecarClassify.ts',
] as const

/** Every oneshot site must be session-scoped or explicitly global (Discover). */
export const CREATE_SESSION_ONESHOT_SITE_SCOPE: Record<
  (typeof CREATE_SESSION_ONESHOT_SITES)[number],
  'session' | 'global'
> = {
  'src/lib/studio/createBrief.ts': 'session',
  'src/lib/createGuide/generateIdea.ts': 'session',
  'src/lib/createGuide/brainstormKeywords/llmFetch.ts': 'session',
  'src/lib/createGuide/discoverIdeaBatch.ts': 'global',
  'src/lib/llm/sidecarClassify.ts': 'session',
}

type ChatCompletionResult = Awaited<ReturnType<typeof chatCompletions>>

function parseWireCompletion(
  text: string,
  maxTokensUsed: number,
  lastAttemptMs?: number,
): ChatCompletionResult {
  let data: {
    choices?: Array<{
      message?: ChatCompletionMessage
      finish_reason?: FinishReason
    }>
    usage?: unknown
  }
  try {
    data = JSON.parse(text) as typeof data
  } catch {
    throw new ApiRequestError('invalid_json_response')
  }
  const choice = data.choices?.[0]
  const rawMessage = choice?.message
  if (!rawMessage) {
    throw new ApiRequestError('empty_model_response')
  }
  const message = normalizeChatCompletionMessage(rawMessage)
  const usage = parseTokenUsage(data)
  if (usage && usage.completionMs == null && lastAttemptMs != null) {
    usage.completionMs = lastAttemptMs
  }
  return {
    message,
    finishReason: choice?.finish_reason ?? null,
    raw: data,
    maxTokensUsed,
    usage,
    thinking: extractThinking(message),
    httpArgPiecesByCallId: undefined,
  }
}

function buildReplayWireBody(
  options: Parameters<typeof chatCompletions>[0],
): Record<string, unknown> {
  const body: Record<string, unknown> = {
    temperature: resolveChatTemperature(options.temperature),
    messages: options.messages,
    max_tokens: options.maxTokens ?? 8192,
    capability: options.capability ?? 'chat',
  }
  const thinkingField = resolveThinkingField(options.thinking)
  if (thinkingField) body.thinking = thinkingField
  if (options.tools?.length) {
    body.tools = options.tools
    if (options.toolChoice) body.tool_choice = options.toolChoice
  }
  if (options.onDeviceToolsPrompt) {
    body.onDeviceToolsPrompt = options.onDeviceToolsPrompt
  }
  return body
}

async function facadeChatCompletions(
  options: Parameters<typeof chatCompletions>[0],
  forAppId?: string,
): Promise<ChatCompletionResult> {
  const facade = createReplayChatFacade(forAppId)
  if (!facade) {
    return chatCompletions({ ...options, usageSource: { kind: 'studio' } })
  }
  const attemptStarted = Date.now()
  const maxTokens = options.maxTokens ?? 8192
  const { status, text } = await facade.chatCompletions({
    settings: options.settings,
    body: buildReplayWireBody(options),
    signal: options.signal,
    onThinking: options.onThinking,
    onContent: options.onContent,
  })
  if (status < 200 || status >= 300) {
    throw new ApiRequestError(humanizeHttpError(status, text), status, text)
  }
  return parseWireCompletion(text, maxTokens, Date.now() - attemptStarted)
}

export type CompleteForCreateSessionOptions = Parameters<typeof chatCompletions>[0] & {
  /** When set, product remix cassette only serves this Studio app id. */
  createSessionAppId?: string
}

/** Create / remix oneshots and sidecars — uses bound replay when active. */
export async function completeForCreateSession(
  options: CompleteForCreateSessionOptions,
): Promise<ChatCompletionResult> {
  const { createSessionAppId, ...chatOpts } = options
  const facade = createReplayChatFacade(createSessionAppId)
  if (facade) {
    return facadeChatCompletions(chatOpts, createSessionAppId)
  }
  return chatCompletions({ ...chatOpts, usageSource: { kind: 'studio' } })
}

function aiTransport(settings: ApiSettings) {
  return effectiveAiTransport(settings)
}

/** Agent loop hook: replay facade with agentChatCompletions-shaped calls. */
export function createReplayAgentChatCompletions(
  currentAppId?: string,
): typeof import('../chatClient.ts').agentChatCompletions | undefined {
  if (!createReplayChatFacade(currentAppId)) return undefined
  if (!isCreateReplayBoundTo(currentAppId)) return undefined
  return async (options) => {
    const plan =
      options.tokenPlan ?? agentMaxTokenPlan(aiTransport(options.settings))
    return facadeChatCompletions(
      {
      ...options,
      capability: (options.capability ?? 'text') as Extract<
        LlmCapabilityId,
        'text' | 'chat'
      >,
      maxTokens: plan.maxTokens,
      maxTokenAttempts: plan.maxTokenAttempts,
      thinking: options.enableThinking ? 'enabled' : 'disabled',
      },
      currentAppId,
    )
  }
}