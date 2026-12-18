import { invokeGatewayCapability } from '../gateway/client.ts'
import { ZAOGET_SLM_CONNECTION } from '../gateway/slmConnection.ts'
import { HOST_SETTINGS_PRINCIPAL } from '../gateway/principal.ts'
import type { InvokeResult } from '../gateway/types.ts'
import {
  chatCompletionsInvokeArgs,
  extractAssistantContent,
  unwrapChatInvokeData,
  type ChatCompletionsInvokeArgs,
} from './gatewayLlmInvoke.ts'

export { ZAOGET_SLM_CONNECTION } from '../gateway/slmConnection.ts'


function chatPayloadFromInvoke(result: InvokeResult): Record<string, unknown> {
  return unwrapChatInvokeData(result.result ?? result)
}

export async function invokeHostSlmChatCompletions(
  args: ChatCompletionsInvokeArgs,
): Promise<string> {
  const result = await invokeGatewayCapability(
    HOST_SETTINGS_PRINCIPAL,
    ZAOGET_SLM_CONNECTION,
    'chat_completions',
    chatCompletionsInvokeArgs(args),
  )
  const data = chatPayloadFromInvoke(result)
  return extractAssistantContent(data)
}
