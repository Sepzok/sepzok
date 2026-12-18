import {
  refreshMcpTools,
  upsertGatewayConnection,
  upsertGatewayCredential,
} from '../../gateway/client'
import { mcpDraftToConnection, parseMcpServersJson } from '../../gateway/mcpConfig'
import type { GatewayConnectionInfo } from '../../gateway/types'
import { t } from '../../i18n/runtime.ts'
import type { CapabilityPackage } from '../types.ts'
import { getCapabilityPackage } from './catalog.ts'

export type InstallTemplateInput = {
  packageId: string
  connectionId?: string
  label?: string
  baseUrl?: string
  db?: string
  uid?: number
  credential?: {
    type: 'bearer' | 'headers'
    token?: string
    headers?: Record<string, string>
  }
  mcpJson?: string
  /** Override template routes (HTTP JSON share / Studio modal). */
  routes?: GatewayConnectionInfo['routes']
  agentIndexUrl?: string
  agentIndexPinned?: boolean
}

export function isHttpBaseUrl(url: string): boolean {
  try {
    const parsed = new URL(url)
    return parsed.protocol === 'http:' || parsed.protocol === 'https:'
  } catch {
    return false
  }
}

export function resolveTemplateInstallFields(
  pack: CapabilityPackage,
  input: InstallTemplateInput,
): { baseUrl: string } {
  const baseUrl = (input.baseUrl || '').trim().replace(/\/$/, '')
  if (!isHttpBaseUrl(baseUrl)) {
    throw new Error(t('settings.gateway.packages.err.baseUrl'))
  }
  if (
    pack.needsCredential &&
    !input.credential?.token?.trim() &&
    !input.credential?.headers
  ) {
    throw new Error(t('settings.gateway.packages.err.credential'))
  }
  return { baseUrl }
}

function uniqueId(preferred: string, taken: Set<string>): string {
  const base = preferred.replace(/\s+/g, '-').replace(/[^a-zA-Z0-9._-]/g, '')
  if (!base) throw new Error('connectionId 非法')
  if (!taken.has(base)) return base
  let n = 2
  while (taken.has(`${base}-${n}`)) n += 1
  return `${base}-${n}`
}

export async function installCapabilityTemplate(
  input: InstallTemplateInput,
  existingIds: string[],
): Promise<{ connectionId: string; tools?: number }> {
  const pack = getCapabilityPackage(input.packageId)
  if (!pack) throw new Error(`未知能力包：${input.packageId}`)
  if (pack.kind === 'official') {
    throw new Error(t('settings.gateway.packages.err.official'))
  }

  if (pack.connectionType === 'mcp') {
    const text = input.mcpJson?.trim()
    if (!text) throw new Error('请粘贴手机端 MCP 安装 JSON')
    const { drafts, errors } = parseMcpServersJson(text)
    if (errors.length) throw new Error(errors.join('；'))
    if (!drafts.length) throw new Error('没有可安装的手机端 MCP 条目')
    const names: string[] = []
    let tools = 0
    for (const draft of drafts) {
      await upsertGatewayCredential(draft.credentialRef, {
        type: 'headers',
        headers: draft.credential.headers,
        value: draft.credential.value,
      })
      await upsertGatewayConnection(mcpDraftToConnection(draft))
      try {
        const refreshed = await refreshMcpTools(draft.id)
        tools += refreshed.tools?.length ?? 0
      } catch {
        /* connection saved; refresh later */
      }
      names.push(draft.id)
    }
    return { connectionId: names.join(','), tools }
  }

  const fields = resolveTemplateInstallFields(pack, input)
  const taken = new Set(existingIds)
  const id = uniqueId(
    input.connectionId?.trim() || pack.suggestedConnectionId,
    taken,
  )
  const credentialRef = `${id}-cred`
  if (input.credential?.type === 'bearer' && input.credential.token?.trim()) {
    await upsertGatewayCredential(credentialRef, {
      type: 'bearer',
      token: input.credential.token.trim(),
    })
  } else if (input.credential?.type === 'headers' && input.credential.headers) {
    await upsertGatewayCredential(credentialRef, {
      type: 'headers',
      headers: input.credential.headers,
      value: JSON.stringify(input.credential.headers),
    })
  }

  const customRoutes =
    input.routes?.length && pack.connectionType === 'http' ? input.routes : null
  const conn: Partial<GatewayConnectionInfo> & { id: string } = {
    id,
    type: pack.draft.type,
    provider: pack.draft.provider,
    enabled: true,
    label: input.label?.trim() || pack.draft.label,
    baseUrl: fields.baseUrl,
    credentialRef: input.credential ? credentialRef : '',
    routes: customRoutes
      ? customRoutes.map((r) => ({
          name: r.name,
          method: r.method,
          path: r.path,
          readOnly: r.readOnly,
          confirmRequired: r.confirmRequired,
          invokeStyle: r.invokeStyle,
          description: r.description,
          jsonMap: r.jsonMap,
          ...(r.inputSchema !== undefined ? { inputSchema: r.inputSchema } : {}),
        }))
      : pack.draft.routes.map((r) => ({
          name: r.name,
          method: r.method,
          path: r.path,
          readOnly: r.readOnly,
          confirmRequired: r.confirmRequired,
          invokeStyle: r.invokeStyle,
          description: r.description,
          jsonMap: r.jsonMap,
        })),
  }
  if (
    pack.connectionType === 'http' &&
    typeof input.agentIndexUrl === 'string' &&
    input.agentIndexUrl.trim()
  ) {
    conn.agentIndexUrl = input.agentIndexUrl.trim()
    conn.agentIndexPinned = input.agentIndexPinned === true
  }
  await upsertGatewayConnection(conn)
  return { connectionId: id }
}
