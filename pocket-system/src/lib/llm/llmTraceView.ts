/**
 * Session-details view of LLM call traces: headlines + folded bodies.
 * Never use JSON.stringify of request messages as the default visible text.
 */
import {
  formatFileToolWireFold,
  type FileToolHttpArgPiece,
} from '../agent/tools/fileToolShape.ts'
import type { LlmCallProjection } from './agentEventLog.ts'

export const LLM_TRACE_MESSAGE_CLIP = 160
export const LLM_TRACE_FILE_CHARS = 400

export type LlmTraceFold = {
  id: string
  labelKey:
    | 'settings.sessions.llmTrace.fold.messages'
    | 'settings.sessions.llmTrace.fold.payload'
    | 'settings.sessions.llmTrace.fold.prefix'
    | 'settings.sessions.llmTrace.fold.wire'
  text: string
  defaultOpen: false
}

export type LlmTraceCallView = {
  seq: number
  at: number
  kind: LlmCallProjection['kind']
  turn?: number
  messageCount?: number
  reusedPrefix?: boolean
  finishReason?: string
  toolCount?: number
  toolName?: string
  errorText?: string
  folds: LlmTraceFold[]
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null
}

function clipLine(text: string, max: number): string {
  const flat = String(text || '')
    .replace(/\s+/g, ' ')
    .trim()
  if (flat.length <= max) return flat
  return `${flat.slice(0, Math.max(0, max - 1))}…`
}

function messageContent(raw: unknown): string {
  if (typeof raw === 'string') return raw
  if (raw == null) return ''
  try {
    return JSON.stringify(raw)
  } catch {
    return String(raw)
  }
}

function isBulkyMessage(content: string, role: string): boolean {
  if (role === 'system') return true
  if (content.length >= LLM_TRACE_FILE_CHARS) return true
  if (/^\/\/ 文件\s+\S+/.test(content.trim())) return true
  if (/^<!doctype html/i.test(content.trim())) return true
  return false
}

export function formatLlmTraceMessages(raw: unknown): string {
  if (!Array.isArray(raw) || raw.length === 0) return ''
  return raw
    .map((item, index) => {
      const row = asRecord(item)
      const role = String(row?.role || 'message')
      const content = messageContent(row?.content)
      if (isBulkyMessage(content, role)) {
        return `${index + 1}. ${role} · ${content.length}`
      }
      const line = clipLine(content, LLM_TRACE_MESSAGE_CLIP)
      return line ? `${index + 1}. ${role} · ${line}` : `${index + 1}. ${role}`
    })
    .join('\n')
}

export function formatLlmTracePrefix(prefix: unknown): string {
  if (Array.isArray(prefix)) return formatLlmTraceMessages(prefix)
  if (prefix && typeof prefix === 'object') {
    const row = asRecord(prefix)
    if (row && ('role' in row || 'content' in row)) {
      return formatLlmTraceMessages([prefix])
    }
  }
  if (typeof prefix === 'string') {
    return isBulkyMessage(prefix, 'system')
      ? `system · ${prefix.length}`
      : clipLine(prefix, LLM_TRACE_MESSAGE_CLIP)
  }
  return ''
}

function optionalFinite(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined
}

const SLIM_PAYLOAD_SKIP = new Set([
  'messages',
  'prefix',
  'wireArguments',
  'httpArgPieces',
])

function slimPayload(payload: Record<string, unknown>): Record<string, unknown> {
  const next: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(payload)) {
    if (SLIM_PAYLOAD_SKIP.has(key)) continue
    next[key] = value
  }
  return next
}

export function formatLlmTraceCall(call: LlmCallProjection): LlmTraceCallView {
  const payload = asRecord(call.payload) || {}
  const folds: LlmTraceFold[] = []
  const messages = payload.messages
  if (Array.isArray(messages) && messages.length) {
    folds.push({
      id: `${call.seq}-messages`,
      labelKey: 'settings.sessions.llmTrace.fold.messages',
      text: formatLlmTraceMessages(messages),
      defaultOpen: false,
    })
  }
  const wire =
    typeof payload.wireArguments === 'string' ? payload.wireArguments : ''
  const httpArgPieces = Array.isArray(payload.httpArgPieces)
    ? (payload.httpArgPieces as FileToolHttpArgPiece[])
    : []
  const wireText = formatFileToolWireFold({
    wireArguments: wire,
    httpArgPieces,
  })
  if (wireText) {
    folds.push({
      id: `${call.seq}-wire`,
      labelKey: 'settings.sessions.llmTrace.fold.wire',
      text: wireText,
      defaultOpen: false,
    })
  }
  const rest = slimPayload(payload)
  if (Object.keys(rest).length) {
    folds.push({
      id: `${call.seq}-payload`,
      labelKey: 'settings.sessions.llmTrace.fold.payload',
      text: JSON.stringify(rest, null, 2),
      defaultOpen: false,
    })
  }
  const errorRaw = payload.error ?? payload.message
  const errorText =
    typeof errorRaw === 'string' && errorRaw.trim()
      ? clipLine(errorRaw, LLM_TRACE_MESSAGE_CLIP)
      : undefined
  return {
    seq: call.seq,
    at: call.at,
    kind: call.kind,
    turn: optionalFinite(payload.turn),
    messageCount: Array.isArray(messages) ? messages.length : undefined,
    reusedPrefix: payload.reusedPrefix === true,
    finishReason:
      typeof payload.finishReason === 'string' && payload.finishReason.trim()
        ? payload.finishReason.trim()
        : undefined,
    toolCount: optionalFinite(payload.toolCount),
    toolName:
      typeof payload.name === 'string' && payload.name.trim()
        ? payload.name.trim()
        : undefined,
    errorText,
    folds,
  }
}

/** Headline fields only — no request bodies, no system prompt. */
export function llmTraceVisibleLine(view: LlmTraceCallView): string {
  return [
    view.kind,
    view.turn != null ? `turn ${view.turn}` : '',
    view.messageCount != null ? `messages ${view.messageCount}` : '',
    view.reusedPrefix ? 'reusedPrefix' : '',
    view.finishReason || '',
    view.toolCount != null ? `tools ${view.toolCount}` : '',
    view.toolName || '',
    view.errorText || '',
  ]
    .filter(Boolean)
    .join(' · ')
}
