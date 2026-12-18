import type { ChatMessage } from '../../types.ts'
import {
  ideaGoalFromCard,
  ideaTitleFromCard,
  isIdeaCardPlaceholder,
} from './createImIdeaCards.ts'
import {
  ideaCategoryIdsFromDraft,
  ideaTopicIdsFromDraft,
} from './createImScope.ts'

export const IDEA_HISTORY_CAP = 8
export const IDEA_HISTORY_NOTE_LEN = 80

const IDEA_HISTORY_SKIP_LABELS = new Set(
  [
    '出一个',
    '再出一个',
    '出多个',
    '再出一批',
    '出个点子',
    '再出个点子',
    '帮我想一个',
    '生成创意',
    '再想一个',
    '换个创意',
    '推荐创意',
    '再推荐一批',
    '换个角度',
    '再大胆一点',
    '推出几个点子',
    '推出点子',
    '再推一批',
    'suggest ideas',
    'suggest again',
    'one idea',
    'another',
    'several',
    'more',
    'suggest an idea',
    'another idea',
    'another angle',
    'something bolder',
    'get an idea',
    'getting an idea',
    '开始制作',
    'start making',
    '就用这个',
    '用这个点子做应用',
    'make this app',
    'use this idea',
    '选偏好',
    'preferences',
    '制作偏好',
    'making preferences',
  ].map((row) => row.toLowerCase()),
)

export function isIdeaHistorySkipLabel(content: string): boolean {
  return IDEA_HISTORY_SKIP_LABELS.has(content.trim().toLowerCase())
}

/** User-provided create-IM notes. Skips chip labels and assistant idea cards. */
export function collectIdeaUserNotes(
  messages: readonly Pick<ChatMessage, 'role' | 'kind' | 'content'>[],
): string[] {
  const notes: string[] = []
  for (const row of messages) {
    if (row.role !== 'user') continue
    const text = row.content.trim()
    if (!text || isIdeaHistorySkipLabel(text)) continue
    if (!row.kind || row.kind === 'chat') {
      notes.push(text.slice(0, IDEA_HISTORY_NOTE_LEN))
      continue
    }
    if (
      row.kind === 'category' ||
      row.kind === 'prefs' ||
      row.kind === 'choice'
    ) {
      notes.push(text.slice(0, IDEA_HISTORY_NOTE_LEN))
    }
  }
  return notes.slice(-IDEA_HISTORY_CAP)
}

export function collectPriorIdeaExclusions(
  messages: readonly Pick<
    ChatMessage,
    'role' | 'kind' | 'content' | 'createdAt'
  >[],
  sinceCreatedAt = 0,
): { titles: string[]; goals: string[] } {
  const titles: string[] = []
  const goals: string[] = []
  const since = Number.isFinite(sinceCreatedAt) ? sinceCreatedAt : 0
  for (const row of messages) {
    if (row.role !== 'assistant' || row.kind !== 'idea') continue
    if (isIdeaCardPlaceholder(row.content)) continue
    if (since > 0 && (row.createdAt ?? 0) < since) continue
    const title = ideaTitleFromCard(row.content)
    const goal = ideaGoalFromCard(row.content)
    if (title) titles.push(title)
    if (goal) goals.push(goal)
  }
  return { titles, goals }
}

/** Sorted category + topic ids — used to reset lucky freshness after a user pick. */
export function ideaLuckyScopeKey(input: {
  categoryIds?: readonly string[] | null
  topicIds?: readonly string[] | null
  categoryId?: string | null
  topicId?: string | null
}): string {
  const cats = ideaCategoryIdsFromDraft(input).slice().sort()
  const topics = ideaTopicIdsFromDraft(input).slice().sort()
  return `${cats.join(',')}\0${topics.join(',')}`
}

export function shouldResetIdeaLuckyFreshness(
  prevKey: string,
  nextKey: string,
): boolean {
  return prevKey !== nextKey
}
