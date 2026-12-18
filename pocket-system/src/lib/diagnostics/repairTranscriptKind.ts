/** Shared repair-transcript markers. Keep this file free of db / presets. */

export const REPAIR_DETAIL_PREFIX = 'repair:'

export function isRepairTranscriptMessage(m: { detail?: string }): boolean {
  return String(m.detail || '').startsWith(REPAIR_DETAIL_PREFIX)
}

export function repairSentDetail(cloudId?: string, sentAt?: number): string {
  const id = String(cloudId || '').trim()
  if (id) return `${REPAIR_DETAIL_PREFIX}sent:${id}`
  const at = Number.isFinite(sentAt) ? Math.floor(sentAt as number) : Date.now()
  return `${REPAIR_DETAIL_PREFIX}sent:local:${at}`
}

export function repairFollowUpDetail(threadId: string): string {
  return `${REPAIR_DETAIL_PREFIX}followup:${threadId}`
}

export function repairReplyDetail(threadId: string): string {
  return `${REPAIR_DETAIL_PREFIX}reply:${threadId}`
}

export function repairInstallDetail(diagnosticId?: string, at?: number): string {
  const id = String(diagnosticId || '').trim() || 'pkg'
  const stamp = Number.isFinite(at) ? Math.floor(at as number) : Date.now()
  return `${REPAIR_DETAIL_PREFIX}install:${id}:${stamp}`
}

export function hasRepairDetail(
  messages: readonly { detail?: string }[],
  detail: string,
): boolean {
  const key = String(detail || '').trim()
  if (!key) return false
  return messages.some((m) => m.detail === key)
}
