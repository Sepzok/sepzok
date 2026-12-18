import { lastNonEmptyLine } from '../../lib/studio/imRows.ts'
import { planItemLiveBarText } from '../../lib/studio/planItemLive.ts'

export type ProcessTechnicalLogMessage = {
  role: string
  kind?: string
  content: string
}

/** Last assistant chat line for idle marquee (skips thinking / plan tail). */
export function latestAssistantMarqueeSource(
  messages: readonly ProcessTechnicalLogMessage[],
): string {
  for (let i = messages.length - 1; i >= 0; i -= 1) {
    const row = messages[i]
    if (row.role !== 'assistant') continue
    if (row.kind === 'thinking') continue
    if (row.kind === 'plan') continue
    const line = lastNonEmptyLine(row.content)
    if (line) return line
  }
  return ''
}

export function technicalLogMarqueeText({
  busy,
  liveLine,
  liveKind,
  waitText,
  stickyLast,
  idleLine,
  emptyLine,
}: {
  busy: boolean
  liveLine: string
  liveKind: string
  waitText: string
  stickyLast: string
  idleLine: string
  emptyLine: string
}): string {
  if (busy) {
    return planItemLiveBarText(liveLine, liveKind, waitText, stickyLast)
  }
  const idle = idleLine.trim()
  if (idle) {
    return idle
  }
  return emptyLine.trim()
}