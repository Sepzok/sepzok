import {
  isSentFeedbackCategory,
  isUserFeedbackSource,
  type SentFeedbackCategory,
  type UserFeedbackSource,
} from './userFeedback.ts'
import type { SentFeedbackRecord } from './sentFeedback.ts'

export type CloudFeedbackMatch = {
  id: string
  receivedAt: number
  message: string
  category: string
  source: string
}

export function matchRemoteFeedback<T extends CloudFeedbackMatch>(
  row: SentFeedbackRecord,
  remotes: T[],
): T | null {
  if (row.cloudId) {
    return remotes.find((item) => item.id === row.cloudId) || null
  }
  return (
    remotes.find(
      (item) =>
        item.message === row.message &&
        Math.abs(item.receivedAt - row.sentAt) < 120_000,
    ) || null
  )
}

function remoteAsLocalRow<T extends CloudFeedbackMatch>(remote: T): SentFeedbackRecord {
  const category: SentFeedbackCategory = isSentFeedbackCategory(remote.category)
    ? remote.category
    : 'other'
  const source: UserFeedbackSource = isUserFeedbackSource(remote.source)
    ? remote.source
    : 'settings'
  return {
    id: `cloud:${remote.id}`,
    sentAt: remote.receivedAt,
    category,
    message: remote.message || remote.id,
    source,
    path: 'official',
    imageCount: 0,
    cloudId: remote.id,
  }
}

/**
 * Keep a just-sent follow-up when a later list pull is still on an older snapshot.
 */
export function preferFresherCloudRows<
  T extends { id: string; threadUpdatedAt?: number },
>(prev: T[], incoming: T[]): T[] {
  if (!prev.length) return incoming
  const prevById = new Map(prev.map((row) => [row.id, row]))
  return incoming.map((row) => {
    const had = prevById.get(row.id)
    if (!had) return row
    return (Number(had.threadUpdatedAt) || 0) > (Number(row.threadUpdatedAt) || 0)
      ? had
      : row
  })
}

/**
 * Local sent notes plus official rows that this device never recorded.
 */
export function mergeSentAndCloud<T extends CloudFeedbackMatch>(
  sent: SentFeedbackRecord[],
  remotes: T[],
): Array<{ row: SentFeedbackRecord; remote: T | null }> {
  const used = new Set<string>()
  const items: Array<{ row: SentFeedbackRecord; remote: T | null }> = []
  for (const row of sent) {
    const remote = matchRemoteFeedback(row, remotes)
    if (remote) used.add(remote.id)
    items.push({ row, remote })
  }
  for (const remote of remotes) {
    if (used.has(remote.id)) continue
    items.push({ row: remoteAsLocalRow(remote), remote })
  }
  items.sort((a, b) => b.row.sentAt - a.row.sentAt)
  return items
}
