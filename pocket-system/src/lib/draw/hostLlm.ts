import { softErrorMessage } from '../diagnostics/userFacingError.ts'
import { t } from '../i18n/runtime.ts'
import { withResolvedModel } from '../llm/resolveEffortModel.ts'
import { agentChatCompletions, type ChatToolDef } from '../chatClient.ts'
import { hasApiKey } from '../settings.ts'
import type { ApiSettings } from '../../types'

export type DrawHostChatContent =
  | string
  | Array<{ type: 'text'; text: string } | { type: 'image_url'; image_url: { url: string } }>

export type DrawHostChatMessage = {
  role: 'system' | 'user' | 'assistant' | 'tool'
  content: DrawHostChatContent
  name?: string
  tool_call_id?: string
  tool_calls?: Array<{
    id: string
    type: 'function'
    function: { name: string; arguments: string }
  }>
}

function contentEmpty(content: DrawHostChatContent): boolean {
  if (typeof content === 'string') return !content.trim()
  return !content.length
}

export function isDrawHostLlmReady(settings: ApiSettings): boolean {
  return hasApiKey(settings)
}

export function toDrawHostApiMessages(messages: DrawHostChatMessage[]) {
  return messages.map((m) => {
    if (m.role === 'tool') {
      return {
        role: 'tool' as const,
        tool_call_id: m.tool_call_id || '',
        content: m.content,
      }
    }
    const toolCalls = m.tool_calls
    const emptyToolAssistant =
      m.role === 'assistant' && Boolean(toolCalls?.length) && contentEmpty(m.content)
    return {
      role: m.role,
      content: emptyToolAssistant ? null : m.content,
      tool_calls: toolCalls,
    }
  })
}

export async function runDrawHostChat(
  settings: ApiSettings,
  messages: DrawHostChatMessage[],
  tools: unknown[],
): Promise<DrawHostChatMessage> {
  if (!isDrawHostLlmReady(settings)) {
    throw new Error(t('errors.soft.needAi'))
  }
  const resolved = withResolvedModel(settings, settings.effortTier || 'standard')
  try {
    const result = await agentChatCompletions({
      settings: resolved,
      messages: toDrawHostApiMessages(messages),
      tools: Array.isArray(tools) ? (tools as ChatToolDef[]) : [],
      toolChoice: 'auto',
    })
    return {
      role:
        result.message.role === 'system' ||
        result.message.role === 'user' ||
        result.message.role === 'assistant' ||
        result.message.role === 'tool'
          ? result.message.role
          : 'assistant',
      content: result.message.content || '',
      tool_calls: result.message.tool_calls,
    }
  } catch (err) {
    throw new Error(softErrorMessage(err))
  }
}
