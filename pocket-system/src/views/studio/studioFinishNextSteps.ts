import type { ChatMessage } from '../../types'

/**
 * Next steps belong to the latest finished reply. They stay until the user
 * answers (a later user turn), a question is asked, or a newer reply lands.
 * Host rows that follow the reply (hints, offers, usage) do not hide them.
 */
export function shouldShowFinishNextSteps(
  messages: ChatMessage[],
  message: ChatMessage,
  opts: {
    busy: boolean
    awaitingUser: boolean
    hasLiveAsk?: boolean
  },
): boolean {
  if (opts.busy || opts.awaitingUser || opts.hasLiveAsk) return false
  if (message.role !== 'assistant') return false
  const hasDirection = Boolean(message.directionOffer?.trim())
  if (!message.nextSteps?.length && !hasDirection) return false
  const index = messages.findIndex((row) => row.id === message.id)
  if (index < 0) return false
  return messages.slice(index + 1).every((row) => {
    if (row.role === 'user') return false
    if (row.kind === 'ask' || row.kind === 'choice') return false
    if (row.role === 'assistant' && (row.kind === 'chat' || !row.kind)) {
      return false
    }
    return true
  })
}
