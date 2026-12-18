import type { PocketApp } from '../../types.ts'
import type { HarnessChatSession } from '../harness/types.ts'
import { type InspectorMessage } from './sessionDiagnostics.ts'

/** Keep raw tool dumps so old sessions can still rebuild files/. */
function recoverRowsFromMessages(
  messages: Array<{
    role: string
    content: string
    kind?: string
    detail?: string
    createdAt?: number
  }>,
): InspectorMessage[] {
  return messages.map((message) => ({
    role: message.role,
    content: message.content,
    ...(message.kind ? { kind: message.kind } : {}),
    ...(message.detail ? { detail: message.detail } : {}),
    ...(typeof message.createdAt === 'number'
      ? { createdAt: message.createdAt }
      : {}),
  }))
}

const TOOL_NAME_RE = /^(?:工具|Tool)\s+(\w+)\s*$/m
const ARGS_RE = /^(?:参数|Args)\s+([\s\S]+?)$/m
const RESULT_RE = /^(?:结果|Result)\s*$/m
const ERROR_RE = /^(?:错误|Error)\s*$/m

export function inspectorDetailLooksClipped(detail: string): boolean {
  return detail.trimEnd().endsWith('…')
}

function cleanRecoverPath(path: string): string | null {
  const trimmed = path.trim().replace(/^\.\//, '')
  if (!trimmed || trimmed.includes('..') || trimmed.startsWith('/')) return null
  return trimmed
}

function parseJsonObject(raw: string): Record<string, unknown> | null {
  try {
    const value = JSON.parse(raw) as unknown
    if (!value || typeof value !== 'object' || Array.isArray(value)) return null
    return value as Record<string, unknown>
  } catch {
    return null
  }
}

export function parseInspectorToolDetail(detail: string): {
  name: string
  args: Record<string, unknown>
  result: string
  isError: boolean
  clipped: boolean
} | null {
  const text = detail.trim()
  if (!text) return null
  const name = text.match(TOOL_NAME_RE)?.[1]
  if (!name) return null
  const clipped = inspectorDetailLooksClipped(text)
  const lines = text.split('\n')
  let argsRaw = ''
  let resultStart = -1
  let isError = false
  for (let i = 1; i < lines.length; i++) {
    const line = lines[i]
    if (ERROR_RE.test(line)) {
      isError = true
      resultStart = i + 1
      break
    }
    if (RESULT_RE.test(line)) {
      resultStart = i + 1
      break
    }
    if (!argsRaw) {
      const argsMatch = line.match(ARGS_RE)
      if (argsMatch) argsRaw = argsMatch[1]
    }
  }
  const args = argsRaw ? parseJsonObject(argsRaw) : {}
  if (argsRaw && !args) return null
  return {
    name,
    args: args || {},
    result: resultStart >= 0 ? lines.slice(resultStart).join('\n') : '',
    isError,
    clipped,
  }
}

function stringArg(args: Record<string, unknown>, key: string): string {
  const value = args[key]
  return typeof value === 'string' ? value : ''
}

/** Replay write/edit/delete tool details; last successful write wins. */
export function extractFilesFromInspectorMessages(
  messages: readonly InspectorMessage[],
): Record<string, string> {
  const files: Record<string, string> = {}
  for (const message of messages) {
    if (message.error) continue
    const detail = message.detail?.trim()
    if (!detail) continue
    const parsed = parseInspectorToolDetail(detail)
    if (!parsed || parsed.isError || parsed.clipped) continue
    const path = cleanRecoverPath(stringArg(parsed.args, 'path'))
    if (!path) continue
    if (parsed.name === 'write_file') {
      const content = parsed.args.content
      if (typeof content !== 'string') continue
      files[path] =
        parsed.args.append === true && files[path] != null
          ? files[path] + content
          : content
      continue
    }
    if (parsed.name === 'edit_file') {
      const src = files[path]
      const oldText = stringArg(parsed.args, 'old_text')
      if (!src || !oldText || !src.includes(oldText)) continue
      const next = stringArg(parsed.args, 'new_text')
      files[path] =
        parsed.args.replace_all === true
          ? src.split(oldText).join(next)
          : src.replace(oldText, next)
      continue
    }
    if (parsed.name === 'delete_file') delete files[path]
  }
  return files
}

export function extractFilesFromSessionSources(input: {
  appId: string
  live?: PocketApp | null
  sessions?: readonly HarnessChatSession[]
}): Record<string, string> {
  const rows: InspectorMessage[] = []
  for (const session of input.sessions || []) {
    if (session.appId !== input.appId) continue
    const raw = session.inspectorMessages?.length
      ? session.inspectorMessages
      : recoverRowsFromMessages(session.messages)
    rows.push(...raw)
  }
  if (input.live?.id === input.appId && input.live.messages?.length) {
    rows.push(...recoverRowsFromMessages(input.live.messages))
  }
  rows.sort((a, b) => (a.createdAt ?? 0) - (b.createdAt ?? 0))
  return extractFilesFromInspectorMessages(rows)
}
