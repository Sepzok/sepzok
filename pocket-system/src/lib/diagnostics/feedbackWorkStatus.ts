export const FEEDBACK_WORK_STATUSES = ['queued', 'in_progress', 'done'] as const

export type FeedbackWorkStatus = (typeof FEEDBACK_WORK_STATUSES)[number]
export type FeedbackDisplayStatus = FeedbackWorkStatus | 'closed'

function explicitWorkStatus(
  value: string | undefined,
): FeedbackWorkStatus | null {
  if (value === 'queued' || value === 'in_progress' || value === 'done') return value
  return null
}

export function feedbackDisplayStatus(
  remote:
    | {
        threadLocked?: boolean
        workStatus?: string
        receivedAt?: number
        thread?: Array<{ role?: string; at?: number }>
      }
    | null
    | undefined,
): FeedbackDisplayStatus | null {
  if (!remote) return null
  if (remote.threadLocked) return 'closed'
  const thread = Array.isArray(remote.thread) ? remote.thread : []
  let lastUser = Number(remote.receivedAt) || 0
  let lastOps = 0
  for (const entry of thread) {
    const at = Number(entry.at) || 0
    if (entry.role === 'user' && at > lastUser) lastUser = at
    if (entry.role === 'ops' && at > lastOps) lastOps = at
  }
  const unansweredFollowUp = thread.some(
    (entry) => entry.role === 'user' && (Number(entry.at) || 0) > lastOps,
  )
  const explicit = explicitWorkStatus(remote.workStatus)
  // A follow-up after 已处理 must leave the stale done chip, even if the API
  // still echoes the previous workStatus.
  if (unansweredFollowUp) {
    return explicit === 'in_progress' ? 'in_progress' : 'queued'
  }
  if (explicit) return explicit
  if (lastOps > 0 && lastOps >= lastUser) return 'done'
  return 'queued'
}
