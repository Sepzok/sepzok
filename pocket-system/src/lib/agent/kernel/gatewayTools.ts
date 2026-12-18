import {
  agentCallCapability,
  agentListCapabilities,
  agentReadProviderDocs,
  agentRegisterHttpRoutes,
} from '../../gateway/agent'
import { isStructuredGatewayFailureText } from '../../capability/errors.ts'
import { requestHttpGatewaySetup } from '../../gateway/httpGatewaySetupHost.ts'
import type { HttpGatewayShareDraft } from '../../gateway/httpGatewayShare.ts'
import {
  APP_ACCESS_DENIED,
  parseAppAccessToolError,
} from '../../appAccess/types.ts'
import { t } from '../../i18n/runtime.ts'
import type { ToolCall } from '../tools/types.ts'

function parseRequestHttpGatewayArgs(raw: string): HttpGatewayShareDraft {
  let args: {
    hint?: string
    suggestedId?: string
    suggestedLabel?: string
    suggestedBaseUrl?: string
    token?: unknown
    auth?: unknown
    headers?: unknown
  } = {}
  try {
    args = JSON.parse(raw || '{}') as typeof args
  } catch {
    args = {}
  }
  // Credentials from the model are ignored — user fills them in the modal.
  void args.token
  void args.auth
  void args.headers
  const baseUrl =
    typeof args.suggestedBaseUrl === 'string' ? args.suggestedBaseUrl.trim() : ''
  const draft: HttpGatewayShareDraft = { baseUrl }
  if (typeof args.suggestedId === 'string' && args.suggestedId.trim()) {
    draft.id = args.suggestedId.trim()
  }
  if (typeof args.suggestedLabel === 'string' && args.suggestedLabel.trim()) {
    draft.label = args.suggestedLabel.trim()
  }
  if (typeof args.hint === 'string' && args.hint.trim()) {
    draft.hint = args.hint.trim()
  }
  return draft
}

export async function executeGatewayTool(
  call: ToolCall,
): Promise<{ content: string; isError?: boolean }> {
  try {
    if (call.name === 'list_capabilities') {
      return { content: await agentListCapabilities() }
    }
    if (call.name === 'call_capability') {
      const args = JSON.parse(call.arguments || '{}') as {
        connectionId?: string
        name?: string
        arguments?: string
      }
      if (!args.connectionId || !args.name) {
        return { content: t('studio.loop.gatewayNeedsArgs'), isError: true }
      }
      const content = await agentCallCapability(
        args.connectionId,
        args.name,
        args.arguments || '{}',
      )
      return {
        content,
        isError:
          isStructuredGatewayFailureText(content) ||
          parseAppAccessToolError(content)?.error === APP_ACCESS_DENIED,
      }
    }
    if (call.name === 'read_provider_docs') {
      const args = JSON.parse(call.arguments || '{}') as { connectionId?: string }
      if (!args.connectionId?.trim()) {
        return { content: 'read_provider_docs 需要 connectionId', isError: true }
      }
      const content = await agentReadProviderDocs(args.connectionId.trim())
      return { content, isError: isStructuredGatewayFailureText(content) }
    }
    if (call.name === 'register_http_routes') {
      const args = JSON.parse(call.arguments || '{}') as {
        connectionId?: string
        routes?: unknown[]
      }
      if (!args.connectionId?.trim()) {
        return { content: 'register_http_routes 需要 connectionId', isError: true }
      }
      const content = await agentRegisterHttpRoutes(
        args.connectionId.trim(),
        Array.isArray(args.routes) ? args.routes : [],
      )
      return {
        content,
        isError:
          isStructuredGatewayFailureText(content) || content.includes('"error"'),
      }
    }
    if (call.name === 'request_http_gateway') {
      const draft = parseRequestHttpGatewayArgs(call.arguments || '{}')
      const result = await requestHttpGatewaySetup(draft, 'agent')
      if (result.saved === true) {
        return {
          content: t('prompts.httpGateway.agentSaved', {
            id: result.connectionId,
          }),
        }
      }
      if (result.reason === 'no_ui') {
        return { content: t('prompts.httpGateway.noUi'), isError: true }
      }
      return { content: t('prompts.httpGateway.cancelledAgent'), isError: true }
    }
    return {
      content: t('studio.loop.unknownGatewayTool', { name: call.name }),
      isError: true,
    }
  } catch (err) {
    return {
      content: err instanceof Error ? err.message : String(err),
      isError: true,
    }
  }
}
