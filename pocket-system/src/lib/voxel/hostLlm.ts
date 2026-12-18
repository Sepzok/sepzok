import { softErrorMessage } from '../diagnostics/userFacingError.ts'
import { t } from '../i18n/runtime.ts'
import { withResolvedModel } from '../llm/resolveEffortModel.ts'
import { agentChatCompletions, type ChatToolDef } from '../chatClient.ts'
import { hasApiKey } from '../settings.ts'
import type { ApiSettings } from '../../types'

export type VoxelHostChatMessage = {
  role: 'system' | 'user' | 'assistant' | 'tool'
  content: string
  name?: string
  tool_call_id?: string
  tool_calls?: Array<{
    id: string
    type: 'function'
    function: { name: string; arguments: string }
  }>
}

export function isVoxelHostLlmReady(settings: ApiSettings): boolean {
  return hasApiKey(settings)
}

export async function runVoxelHostChat(
  settings: ApiSettings,
  messages: VoxelHostChatMessage[],
  tools: unknown[],
): Promise<VoxelHostChatMessage> {
  if (!isVoxelHostLlmReady(settings)) {
    throw new Error(t('errors.soft.needAi'))
  }
  const resolved = withResolvedModel(settings, settings.effortTier || 'standard')
  try {
    const result = await agentChatCompletions({
      settings: resolved,
      messages: messages.map((m) => ({
        role: m.role,
        content: m.content,
        tool_call_id: m.tool_call_id,
        tool_calls: m.tool_calls,
      })),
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
