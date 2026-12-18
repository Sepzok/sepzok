import { isBridgeSource } from './bridgeChannel.ts'
import { sanitizeInvokePayload } from './invokePayloadSanitize.ts'
import type { AppQuickAction } from '../types.ts'

export const QUICK_ACTIONS_MAX = 6
export const QUICK_ACTION_LABEL_MAX = 16
export const QUICK_ACTION_DESCRIPTION_MAX = 80
export const QUICK_ACTION_ID_RE = /^[a-z][a-z0-9-]{0,31}$/

export type QuickActionBridgeMethod = 'getPending' | 'consume'

export interface QuickActionBridgeRequest {
  source: 'sepzap-quick-action'
  type: 'request'
  id: number
  method: QuickActionBridgeMethod
  params?: Record<string, unknown>
}

export interface PendingQuickAction {
  id: string
  arguments?: Record<string, unknown>
}

let pending: { appId: string; action: PendingQuickAction } | null = null

function stripMarkup(raw: string): string {
  return raw.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim()
}

export function normalizeQuickActionId(raw: unknown): string {
  const id = typeof raw === 'string' ? raw.trim().toLowerCase() : ''
  if (!QUICK_ACTION_ID_RE.test(id)) {
    throw new Error(
      'quickActions[].id 须为小写字母开头的短 slug（如 new-note）',
    )
  }
  return id
}

export function normalizeQuickActionLabel(raw: unknown): string {
  const label = stripMarkup(typeof raw === 'string' ? raw : '')
  if (!label) {
    throw new Error('quickActions[].label 须为非空纯文本')
  }
  return label.length > QUICK_ACTION_LABEL_MAX
    ? label.slice(0, QUICK_ACTION_LABEL_MAX)
    : label
}

export function normalizeQuickActionDescription(raw: unknown): string | undefined {
  if (raw == null) return undefined
  const description = stripMarkup(typeof raw === 'string' ? raw : '')
  if (!description) return undefined
  return description.length > QUICK_ACTION_DESCRIPTION_MAX
    ? description.slice(0, QUICK_ACTION_DESCRIPTION_MAX)
    : description
}

/**
 * Studio / set_meta path: reject malformed rows.
 * null / [] clears. Duplicate ids keep the first.
 */
export function normalizeQuickActionsArg(raw: unknown): AppQuickAction[] {
  if (!Array.isArray(raw)) {
    throw new Error('quickActions 须为数组，或传 null 清除')
  }
  if (raw.length === 0) return []
  if (raw.length > QUICK_ACTIONS_MAX) {
    throw new Error(`quickActions 最多 ${QUICK_ACTIONS_MAX} 项`)
  }
  const seen = new Set<string>()
  const out: AppQuickAction[] = []
  for (let i = 0; i < raw.length; i++) {
    const row = raw[i]
    if (!row || typeof row !== 'object' || Array.isArray(row)) {
      throw new Error(`quickActions[${i}] 须为 { id, label }`)
    }
    const rec = row as Record<string, unknown>
    const id = normalizeQuickActionId(rec.id)
    if (seen.has(id)) continue
    seen.add(id)
    const description = normalizeQuickActionDescription(rec.description)
    out.push({
      id,
      label: normalizeQuickActionLabel(rec.label),
      ...(description ? { description } : {}),
    })
  }
  return out
}

/** Import / package path: keep valid rows only. */
export function normalizeQuickActions(
  raw: unknown,
): AppQuickAction[] | undefined {
  if (!Array.isArray(raw) || raw.length === 0) return undefined
  const out: AppQuickAction[] = []
  const seen = new Set<string>()
  for (const row of raw.slice(0, QUICK_ACTIONS_MAX)) {
    if (!row || typeof row !== 'object' || Array.isArray(row)) continue
    const rec = row as Record<string, unknown>
    const idRaw = typeof rec.id === 'string' ? rec.id.trim().toLowerCase() : ''
    if (!QUICK_ACTION_ID_RE.test(idRaw) || seen.has(idRaw)) continue
    const label = stripMarkup(typeof rec.label === 'string' ? rec.label : '')
    if (!label) continue
    seen.add(idRaw)
    const description = normalizeQuickActionDescription(rec.description)
    out.push({
      id: idRaw,
      label:
        label.length > QUICK_ACTION_LABEL_MAX
          ? label.slice(0, QUICK_ACTION_LABEL_MAX)
          : label,
      ...(description ? { description } : {}),
    })
  }
  return out.length ? out : undefined
}

function normalizePendingArguments(
  raw: unknown,
): Record<string, unknown> | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined
  const rec = sanitizeInvokePayload(raw)
  return Object.keys(rec).length ? rec : undefined
}

export function setPendingQuickAction(
  appId: string,
  action: string | { id: string; arguments?: Record<string, unknown> },
): void {
  const id = appId.trim()
  if (!id) return
  const parsed =
    typeof action === 'string'
      ? { id: action.trim() }
      : {
          id: action.id.trim(),
          arguments: normalizePendingArguments(action.arguments),
        }
  if (!parsed.id) return
  pending = {
    appId: id,
    action: parsed.arguments
      ? { id: parsed.id, arguments: parsed.arguments }
      : { id: parsed.id },
  }
}

export function peekPendingQuickAction(
  appId: string,
): PendingQuickAction | null {
  if (!pending || pending.appId !== appId) return null
  return pending.action
}

export function consumePendingQuickAction(
  appId: string,
): PendingQuickAction | null {
  if (!pending || pending.appId !== appId) return null
  const action = pending.action
  pending = null
  return action
}

export function clearPendingQuickAction(): void {
  pending = null
}

export function isQuickActionBridgeRequest(
  data: unknown,
): data is QuickActionBridgeRequest {
  if (!data || typeof data !== 'object') return false
  const d = data as QuickActionBridgeRequest
  return (
    isBridgeSource(d.source, 'sepzap-quick-action') &&
    d.type === 'request' &&
    typeof d.id === 'number' &&
    typeof d.method === 'string'
  )
}

export function handleQuickActionBridgeRequest(
  appId: string,
  req: QuickActionBridgeRequest,
): PendingQuickAction | null {
  switch (req.method) {
    case 'getPending':
      return peekPendingQuickAction(appId)
    case 'consume':
      return consumePendingQuickAction(appId)
    default:
      throw new Error(
        `未知快捷操作方法：${String((req as QuickActionBridgeRequest).method)}`,
      )
  }
}
