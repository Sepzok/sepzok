import type { ChatMessage } from '../../types.ts'

export function alreadyHasSoftError(
  messages: readonly Pick<ChatMessage, 'role' | 'kind' | 'content'>[],
  soft: string,
): boolean {
  const next = soft.trim()
  if (!next) return true
  return messages.some(
    (row) =>
      row.role === 'assistant' &&
      (row.kind === 'chat' || row.kind === 'hint') &&
      row.content.trim() === next,
  )
}

export function formatStudioErrorCopy(soft: string, detail: string): string {
  const a = soft.trim()
  const b = detail.trim()
  if (!b || b === a) return a
  return `${a}\n\n${b}`
}
