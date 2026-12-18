import type { ChatMessage, PocketApp } from '../../types'
import {
  findLastUserTaskPrompt,
  lastUsefulAssistantText,
} from '../agent/continueResume.ts'
import {
  FOLLOW_UP_HISTORY_SEED_ID,
  seedFollowUpHistory,
  type FollowUpHistorySeed,
} from '../agent/history.ts'
import type { PendingSegmentSeed } from './types.ts'

export function segmentSeedFromMessages(
  messages: ChatMessage[],
  taskBrief?: string | null,
): PendingSegmentSeed | null {
  const rows = messages.map((m) => ({
    role: m.role,
    content: m.content || '',
    kind: m.kind,
    choiceSource: m.choiceSource,
    detail: m.detail,
  }))
  const lastUser = findLastUserTaskPrompt(rows)
  const lastAssistant = lastUsefulAssistantText(rows)
  const brief = (taskBrief || '').trim()
  if (!lastUser && !lastAssistant && !brief) return null
  return {
    lastUser,
    lastAssistant,
    taskBrief: brief || null,
  }
}

export function segmentSeedFromApp(app: PocketApp): PendingSegmentSeed | null {
  return segmentSeedFromMessages(app.messages, app.taskBrief)
}

/**
 * Model history after a cut: the existing follow-up summary, then the new
 * segment. The summary is not persisted onto the transcript.
 */
export function historyForStudioRun(
  input: FollowUpHistorySeed & {
    pendingSegmentSeed?: PendingSegmentSeed | null
  },
): ChatMessage[] {
  const current = seedFollowUpHistory(input)
  const pending = input.pendingSegmentSeed
  if (!pending) return current
  const prior = seedFollowUpHistory({
    messages: [],
    leaseLastUserPrompt: pending.lastUser,
    taskBrief: pending.taskBrief,
    lastAssistant: pending.lastAssistant,
    files: input.files,
    entry: input.entry,
    emptyStarter: false,
  })
  if (!prior.length) return current
  const rest = current.filter((m) => m.id !== FOLLOW_UP_HISTORY_SEED_ID)
  return [...prior, ...rest]
}
