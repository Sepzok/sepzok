/**
 * Generic session attachment stack for the standard harness.
 * Does not know the word「轻应用」— callers push typed attachments.
 */
import type { AgentToolName } from './tools/types.ts'

export type AgentAttachment = {
  id: string
  /** Workspace kind label for hosts (e.g. light-app, project). */
  workspaceKind: string
  /** Optional absolute/label root for project FS. Empty keeps prior. */
  workspaceRootLabel?: string
  /** Tools to add while this attachment is active. */
  tools: readonly AgentToolName[]
  /** On-demand rule / workflow ids to prefer. */
  ruleIds?: readonly string[]
  /** Loop knobs overlay (preview/tests). Omitted keys leave prior. */
  loop?: {
    requirePreview?: boolean
    requireTests?: 'never' | 'if_present' | 'always' | 'after_usable'
  }
  /** Stage id for agent-companion.enter when present. */
  companionStageId?: string
}

export type AttachmentSnapshot = {
  stack: readonly AgentAttachment[]
  toolNames: readonly AgentToolName[]
  workspaceKind: string
  workspaceRootLabel: string
  requirePreview: boolean
  requireTests: 'never' | 'if_present' | 'always' | 'after_usable'
  ruleIds: readonly string[]
  companionStageId: string | null
}

type Listener = () => void

const DEFAULT_CODING_TOOLS: AgentToolName[] = [
  'list_files',
  'read_file',
  'grep_file',
  'write_file',
  'edit_file',
  'delete_file',
  'rename_file',
  'run_command',
  'show_diff',
  'fetch_web_page',
  'search_harness_rules',
  'read_harness_rule',
  'ask_user',
  'finish',
]

let baseTools: AgentToolName[] = [...DEFAULT_CODING_TOOLS]
let stack: AgentAttachment[] = []
const listeners = new Set<Listener>()

function notify(): void {
  for (const fn of listeners) fn()
}

export function subscribeAttachmentStack(fn: Listener): () => void {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

export function setAttachmentBaseTools(tools: readonly AgentToolName[]): void {
  baseTools = [...tools]
  notify()
}

export function getAttachmentBaseTools(): readonly AgentToolName[] {
  return baseTools
}

export function clearAttachmentStack(): void {
  stack = []
  notify()
}

export function activateAttachment(att: AgentAttachment): void {
  stack = [...stack.filter((a) => a.id !== att.id), att]
  notify()
}

export function deactivateAttachment(id: string): boolean {
  const next = stack.filter((a) => a.id !== id)
  if (next.length === stack.length) return false
  stack = next
  notify()
  return true
}

export function readAttachmentSnapshot(): AttachmentSnapshot {
  const toolSet = new Set<AgentToolName>(baseTools)
  let workspaceKind = 'project'
  let workspaceRootLabel = ''
  let requirePreview = false
  let requireTests: AttachmentSnapshot['requireTests'] = 'never'
  const ruleIds: string[] = []
  let companionStageId: string | null = null

  for (const att of stack) {
    workspaceKind = att.workspaceKind
    if (att.workspaceRootLabel) workspaceRootLabel = att.workspaceRootLabel
    for (const t of att.tools) toolSet.add(t)
    if (att.ruleIds) ruleIds.push(...att.ruleIds)
    if (att.loop?.requirePreview != null) requirePreview = att.loop.requirePreview
    if (att.loop?.requireTests != null) requireTests = att.loop.requireTests
    if (att.companionStageId) companionStageId = att.companionStageId
  }

  return {
    stack: [...stack],
    toolNames: [...toolSet],
    workspaceKind,
    workspaceRootLabel,
    requirePreview,
    requireTests,
    ruleIds,
    companionStageId,
  }
}

export function hasAttachment(id: string): boolean {
  return stack.some((a) => a.id === id)
}

export const OFFICIAL_APP_GATEWAY_TOOL_NAMES = [
  'list_capabilities',
  'call_capability',
  'read_provider_docs',
  'register_http_routes',
  'request_http_gateway',
] as const

/** Gateway tools belong to the official.app attachment, not a runner flag. */
export function officialAppRequestsGatewayTools(pack: { id: string }): boolean {
  if (pack.id === 'official.app') return true
  return stack.some(
    (row) => row.id === 'official.app' || row.id === 'attach.light-app',
  )
}

/** Light-app attachment factory — id stable for activate/deactivate. */
export function lightAppAttachment(opts: {
  tools: readonly AgentToolName[]
  companionStageId?: string
}): AgentAttachment {
  return {
    id: 'official.app',
    workspaceKind: 'light-app',
    tools: opts.tools,
    companionStageId: opts.companionStageId,
    loop: {
      requirePreview: true,
      requireTests: 'after_usable',
    },
  }
}
