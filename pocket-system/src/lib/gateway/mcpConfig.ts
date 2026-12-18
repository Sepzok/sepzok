import type { GatewayRouteInfo } from './types'
import { t } from '../i18n/runtime.ts'

export interface McpInstallDraft {
  id: string
  label: string
  type: 'mcp'
  provider: 'mcp'
  enabled: boolean
  baseUrl: string
  credentialRef: string
  routes: GatewayRouteInfo[]
  /** Credential payload for upsertGatewayCredential */
  credential: {
    type: 'headers'
    headers: Record<string, string>
    /** Android-friendly JSON string mirror */
    value: string
  }
}

export interface ParseMcpServersResult {
  drafts: McpInstallDraft[]
  errors: string[]
}

const ID_RE = /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,63}$/

function isHttpUrl(url: string): boolean {
  try {
    const u = new URL(url)
    return u.protocol === 'http:' || u.protocol === 'https:'
  } catch {
    return false
  }
}

function asStringRecord(value: unknown): Record<string, string> | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null
  const out: Record<string, string> = {}
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    if (!k.trim()) continue
    if (v == null) continue
    out[k] = String(v)
  }
  return out
}

/**
 * Parse mobile MCP install JSON (`mcpServers` with url + headers only).
 * Rejects local-process / stdio style entries (command/args/env without url).
 */
export function parseMcpServersJson(text: string): ParseMcpServersResult {
  const errors: string[] = []
  const drafts: McpInstallDraft[] = []

  let root: unknown
  try {
    root = JSON.parse(text)
  } catch {
    return { drafts: [], errors: [t('errors.gateway.mcpInvalidJson')] }
  }

  if (!root || typeof root !== 'object' || Array.isArray(root)) {
    return { drafts: [], errors: [t('errors.gateway.mcpNotObject')] }
  }

  const servers =
    (root as { mcpServers?: unknown }).mcpServers ??
    (root as { servers?: unknown }).servers

  if (!servers || typeof servers !== 'object' || Array.isArray(servers)) {
    return {
      drafts: [],
      errors: [t('errors.gateway.mcpMissingServers')],
    }
  }

  for (const [key, raw] of Object.entries(servers as Record<string, unknown>)) {
    const id = key.trim()
    if (!ID_RE.test(id)) {
      errors.push(t('errors.gateway.mcpInvalidId', { id: key }))
      continue
    }
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      errors.push(t('errors.gateway.mcpEntryNotObject', { id }))
      continue
    }
    const entry = raw as Record<string, unknown>
    const hasCommand =
      typeof entry.command === 'string' && entry.command.trim().length > 0
    const hasArgs = Array.isArray(entry.args)
    const hasEnv =
      entry.env && typeof entry.env === 'object' && !Array.isArray(entry.env)
    const urlRaw =
      (typeof entry.url === 'string' && entry.url.trim()) ||
      (typeof entry.baseUrl === 'string' && entry.baseUrl.trim()) ||
      ''

    if (!urlRaw) {
      if (hasCommand || hasArgs || hasEnv) {
        errors.push(
          t('errors.gateway.mcpStdioUnsupported', { id }),
        )
      } else {
        errors.push(t('errors.gateway.mcpMissingUrl', { id }))
      }
      continue
    }

    if (!isHttpUrl(urlRaw)) {
      errors.push(t('errors.gateway.mcpUrlMustHttp', { id, url: urlRaw }))
      continue
    }

    if (hasCommand && !entry.url && !entry.baseUrl) {
      errors.push(t('errors.gateway.mcpLocalProcessUnsupported', { id }))
      continue
    }

    const headers = asStringRecord(entry.headers) || {}
    const label =
      (typeof entry.label === 'string' && entry.label.trim()) || id
    const credentialRef = `${id}-headers`
    const headersJson = JSON.stringify(headers)

    drafts.push({
      id,
      label,
      type: 'mcp',
      provider: 'mcp',
      enabled: true,
      baseUrl: urlRaw.replace(/\/$/, ''),
      credentialRef,
      routes: [],
      credential: {
        type: 'headers',
        headers,
        value: headersJson,
      },
    })
  }

  if (!drafts.length && !errors.length) {
    errors.push(t('errors.gateway.mcpServersEmpty'))
  }

  return { drafts, errors }
}

export function mcpDraftToConnection(draft: McpInstallDraft) {
  return {
    id: draft.id,
    type: 'mcp' as const,
    provider: 'mcp' as const,
    enabled: draft.enabled,
    label: draft.label,
    baseUrl: draft.baseUrl,
    credentialRef: draft.credentialRef,
    routes: draft.routes,
  }
}
