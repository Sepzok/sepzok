import type { ChatMessage } from '../../types.ts'

export type StudioToolFailureDump = {
  tool: string
  args: string
  error: string
  narrative: string
}

/** Write-file gate while the create plan is still a placeholder. */
export const EMPTY_APP_WRITE_GATE_RE =
  /Empty app: write plans\/1\.md|空应用先写 plans\/1\.md/

export function isEmptyAppWriteGateFailure(row: {
  error?: string
}): boolean {
  return EMPTY_APP_WRITE_GATE_RE.test(String(row.error || ''))
}

const TOOL_HEAD = /^(?:Tool|工具)\s+(\S+)/
const ERROR_MARK = /\n(?:Error|错误)\s*\n/
const ARGS_HEAD = /(?:Args|参数)\s+/

/** Detail already stored on tool bubbles; the process list used to hide it. */
export function toolFailureDetail(
  message: Pick<ChatMessage, 'kind' | 'content' | 'detail'>,
): string | undefined {
  if (message.kind !== 'tool') return undefined
  const detail = message.detail?.trim()
  if (!detail || detail === message.content.trim()) return undefined
  if (!ERROR_MARK.test(`\n${detail}`)) return undefined
  return detail
}

export function parseToolFailureDetail(
  detail: string,
): Omit<StudioToolFailureDump, 'narrative'> | null {
  const text = detail.trim()
  if (!text) return null
  const split = text.search(ERROR_MARK)
  if (split < 0) return null
  const head = text.slice(0, split)
  const error = text.slice(split).replace(/^\n(?:Error|错误)\s*\n/, '').trim()
  if (!error) return null
  const tool = TOOL_HEAD.exec(head)?.[1] || ''
  const argsAt = head.search(ARGS_HEAD)
  const args =
    argsAt >= 0 ? head.slice(argsAt).replace(ARGS_HEAD, '').trim() : ''
  return { tool, args, error }
}

export function collectStudioToolFailures(
  messages: readonly ChatMessage[],
  limit = 20,
): StudioToolFailureDump[] {
  const out: StudioToolFailureDump[] = []
  for (let i = messages.length - 1; i >= 0 && out.length < limit; i -= 1) {
    const message = messages[i]
    const detail = toolFailureDetail(message)
    if (!detail) continue
    const parsed = parseToolFailureDetail(detail)
    if (!parsed) continue
    out.push({
      ...parsed,
      narrative: message.content.trim(),
    })
  }
  return out.reverse()
}
