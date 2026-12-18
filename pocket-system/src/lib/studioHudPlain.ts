/** Plain-language Studio status HUD copy — no paths, tool ids, or tech jargon. */

import { ONDEVICE_PROVIDER_ID } from './llm/ondevice/ids.ts'
import { withResolvedModel } from './llm/resolveEffortModel.ts'
import type { ApiSettings, ChatMessage, EffortModelTier } from '../types.ts'

export type HudPlainPhase =
  | 'thinking'
  | 'looking'
  | 'editing'
  | 'card'
  | 'checking'
  | 'almostDone'

export type HudPlainIdle = 'idle'

export type HudPlainState = HudPlainPhase | HudPlainIdle

export type HudJobLane = 'style' | 'content'

export type HudWorkerKind = 'ondevice' | 'byok' | 'cloud'

const TOOL_PHASE: Record<string, HudPlainPhase> = {
  list_files: 'looking',
  read_file: 'looking',
  grep_file: 'looking',
  list_platform_examples: 'looking',
  read_platform_example: 'looking',
  list_installed_apps: 'looking',
  summarize_installed_app: 'looking',
  list_capabilities: 'looking',
  read_provider_docs: 'looking',
  write_file: 'editing',
  edit_file: 'editing',
  delete_file: 'editing',
  call_capability: 'editing',
  register_http_routes: 'editing',
  request_http_gateway: 'editing',
  set_meta: 'card',
  set_icon: 'card',
  list_icons: 'card',
  search_icons: 'card',
  check_preview: 'checking',
  run_tests: 'checking',
  ask_user: 'almostDone',
  suggest_idea: 'card',
  update_idea: 'card',
  adopt_idea: 'card',
  update_create_plan: 'card',
  finish: 'almostDone',
}

/** Map Agent tool name to a non-technical HUD phase. */
export function toolNameToHudPhase(toolName: string | undefined): HudPlainPhase {
  return TOOL_PHASE[toolName || ''] ?? 'editing'
}

/** i18n key for the HUD primary line. */
export function hudPlainMainKey(phase: HudPlainPhase): `studio.hud.plain.${HudPlainPhase}` {
  return `studio.hud.plain.${phase}`
}

/** i18n key for the HUD companion line. */
export function hudPlainCompanionKey(
  phase: HudPlainPhase,
): `studio.hud.plain.companion.${HudPlainPhase}` {
  return `studio.hud.plain.companion.${phase}`
}

export function hudBusyMainKey(
  phase: HudPlainPhase,
  lane: HudJobLane | null,
):
  | `studio.hud.plain.${HudPlainPhase}`
  | 'studio.hud.plain.editingStyle'
  | 'studio.hud.plain.editingContent' {
  if (phase === 'editing' && lane === 'style') return 'studio.hud.plain.editingStyle'
  if (phase === 'editing' && lane === 'content') return 'studio.hud.plain.editingContent'
  return hudPlainMainKey(phase)
}

export function hudWorkerKey(
  kind: HudWorkerKind,
):
  | 'studio.hud.worker.ondevice'
  | 'studio.hud.worker.byok'
  | 'studio.hud.worker.cloud' {
  if (kind === 'ondevice') return 'studio.hud.worker.ondevice'
  if (kind === 'byok') return 'studio.hud.worker.byok'
  return 'studio.hud.worker.cloud'
}

const STYLE_PATHS = new Set(['page.theme.json', 'styles.css'])
const CONTENT_PATHS = new Set(['page.data.json', 'index.md'])

export function normalizeHudToolPath(path: string | undefined): string {
  return (path || '').trim().replace(/^\.\//, '').replace(/\\/g, '/')
}

export function pathToHudJobLane(path: string | undefined): HudJobLane | null {
  const p = normalizeHudToolPath(path).toLowerCase()
  if (!p) return null
  const base = p.split('/').pop() || p
  if (STYLE_PATHS.has(base) || base.endsWith('.css')) return 'style'
  if (CONTENT_PATHS.has(base)) return 'content'
  return null
}

export function resolveHudJobLane(input: {
  phase: HudPlainState
  path?: string
}): HudJobLane | null {
  if (input.phase !== 'editing') return null
  return pathToHudJobLane(input.path)
}

export function resolveHudWorkerKind(input: {
  aiTransport?: string
  providerId?: string
}): HudWorkerKind {
  if (input.aiTransport === 'ondevice') return 'ondevice'
  if (input.providerId === ONDEVICE_PROVIDER_ID) return 'ondevice'
  if (input.aiTransport === 'byok') return 'byok'
  return 'cloud'
}

/** Busy-bar worker: live write-tier binding, not the stale standard-tier snapshot. */
export function hudWorkerKindFromSettings(opts: {
  settings: ApiSettings
  writeTier: EffortModelTier
}): HudWorkerKind {
  const resolved = withResolvedModel(opts.settings, opts.writeTier)
  return resolveHudWorkerKind({
    aiTransport: resolved.aiTransport,
    providerId: resolved.effortBindings?.[opts.writeTier]?.providerId,
  })
}

const TOOL_DETAIL_RE = /^(?:工具|Tool)\s+(\w+)/m
const TOOL_PATH_RE = /"path"\s*:\s*"([^"]+)"/

/** Extract tool name from a tool message detail block (fallback when no live ref). */
export function toolNameFromMessageDetail(detail: string | undefined): string | undefined {
  const text = (detail || '').trim()
  if (!text) return undefined
  const match = text.match(TOOL_DETAIL_RE)
  return match?.[1]
}

/** Extract write/read path from a tool message detail block. */
export function toolPathFromMessageDetail(detail: string | undefined): string | undefined {
  const text = (detail || '').trim()
  if (!text) return undefined
  const match = text.match(TOOL_PATH_RE)
  return match?.[1]
}

const WRITE_TOOLS = new Set(['write_file', 'edit_file', 'delete_file'])

export function lastWritePathFromMessages(messages: ChatMessage[]): string | undefined {
  for (let i = messages.length - 1; i >= 0; i--) {
    const m = messages[i]
    if (m.role === 'user') break
    if (m.kind !== 'tool') continue
    const name = toolNameFromMessageDetail(m.detail)
    if (!name || !WRITE_TOOLS.has(name)) continue
    const path = toolPathFromMessageDetail(m.detail)
    if (path) return path
  }
  return undefined
}

/**
 * Resolve HUD phase from busy flag, optional live phase, and recent transcript.
 * Walks backward through the current turn only (stops at last user message).
 */
export function resolveHudPlainState(
  busy: boolean,
  messages: ChatMessage[],
  livePhase?: HudPlainPhase | null,
): HudPlainState {
  if (!busy) return 'idle'
  if (livePhase) return livePhase

  for (let i = messages.length - 1; i >= 0; i--) {
    const m = messages[i]
    if (m.role === 'user') break
    if (m.kind === 'thinking') return 'thinking'
    if (m.kind === 'tool') {
      const name = toolNameFromMessageDetail(m.detail)
      if (name) return toolNameToHudPhase(name)
    }
  }
  return 'thinking'
}

/** Patterns that must not appear in HUD plain copy (technical leakage guard). */
export const HUD_PLAIN_FORBIDDEN_RE =
  /(?:\.html|\.js|\.css|\.ts\b|\/|\\|write_file|read_file|schema|token|HTML|JavaScript|CSS)/i
