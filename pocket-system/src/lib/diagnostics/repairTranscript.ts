/**
 * Official repair turns live in the Studio transcript so the next Agent run
 * sees what was sent, replied, and installed.
 * kind remains `chat` (historyToLlm / native rows). `detail` starts with
 * `repair:` so continue/last-task skips these turns. No screenshot bytes.
 */

import type { ChatMessage, PocketApp } from '../../types.ts'
import { newId } from '../id.ts'
import { t } from '../i18n/runtime.ts'
import { appendMessageToApp, isLiveStudioApp } from '../studioPersist.ts'
import {
  hasRepairDetail,
  repairFollowUpDetail,
  repairInstallDetail,
  repairReplyDetail,
  repairSentDetail,
} from './repairTranscriptKind.ts'

export {
  hasRepairDetail,
  isRepairTranscriptMessage,
  repairFollowUpDetail,
  repairInstallDetail,
  repairReplyDetail,
  repairSentDetail,
  REPAIR_DETAIL_PREFIX,
} from './repairTranscriptKind.ts'

export const REPAIR_TRANSCRIPT_EVENT = 'sepzap-repair-transcript'
const FILE_CHANGE_CAP = 8

export type RepairTranscriptEventDetail = {
  appId: string
  messages: ChatMessage[]
}

export type RepairThreadEntry = {
  id?: string
  role?: string
  kind?: string
  message?: string
}

export function summarizeRepairFileChanges(
  previous: Record<string, string> | undefined,
  next: Record<string, string> | undefined,
): { added: string[]; removed: string[]; changed: string[] } {
  const prev = previous || {}
  const cur = next || {}
  const added: string[] = []
  const removed: string[] = []
  const changed: string[] = []
  for (const path of Object.keys(cur).sort()) {
    if (!(path in prev)) added.push(path)
    else if (prev[path] !== cur[path]) changed.push(path)
  }
  for (const path of Object.keys(prev).sort()) {
    if (!(path in cur)) removed.push(path)
  }
  return { added, removed, changed }
}

function repairChatMessage(
  role: 'user' | 'assistant',
  content: string,
  detail: string,
): ChatMessage {
  return {
    id: newId('msg'),
    role,
    content,
    createdAt: Date.now(),
    kind: 'chat',
    detail,
  }
}

export function appendRepairMessages(
  app: PocketApp,
  messages: ChatMessage[],
): { app: PocketApp; added: ChatMessage[] } {
  const added: ChatMessage[] = []
  let next = app
  for (const msg of messages) {
    const text = String(msg.content || '').trim()
    if (!text) continue
    if (msg.detail && hasRepairDetail(next.messages, msg.detail)) continue
    next = appendMessageToApp(next, msg)
    added.push(msg)
  }
  if (!added.length) return { app, added }
  return { app: { ...next, updatedAt: Date.now() }, added }
}

export function buildRepairSentMessages(opts: {
  message: string
  imageCount?: number
  cloudId?: string
  sentAt?: number
}): ChatMessage[] {
  const message = String(opts.message || '').trim()
  if (!message) return []
  const detail = repairSentDetail(opts.cloudId, opts.sentAt)
  const images = Math.max(0, Math.floor(opts.imageCount || 0))
  const ack =
    images > 0
      ? t('studio.repair.transcript.sentAckImages', { count: images })
      : t('studio.repair.transcript.sentAck')
  return [
    repairChatMessage(
      'user',
      t('studio.repair.transcript.sentUser', { message }),
      detail,
    ),
    repairChatMessage('assistant', ack, `${detail}:ack`),
  ]
}

export function buildRepairFollowUpMessage(opts: {
  message: string
  threadId: string
}): ChatMessage | null {
  const message = String(opts.message || '').trim()
  const threadId = String(opts.threadId || '').trim()
  if (!message || !threadId) return null
  return repairChatMessage(
    'user',
    t('studio.repair.transcript.followUp', { message }),
    repairFollowUpDetail(threadId),
  )
}

export function buildRepairReplyMessage(opts: {
  message: string
  threadId: string
}): ChatMessage | null {
  const message = String(opts.message || '').trim()
  const threadId = String(opts.threadId || '').trim()
  if (!message || !threadId) return null
  return repairChatMessage(
    'assistant',
    t('studio.repair.transcript.reply', { message }),
    repairReplyDetail(threadId),
  )
}

function formatChangedFiles(names: string[]): string {
  const shown = names.slice(0, FILE_CHANGE_CAP)
  const extra = names.length - shown.length
  const list = shown.join(t('studio.repair.transcript.fileSep'))
  if (extra <= 0) return list
  return t('studio.repair.transcript.filesMore', { files: list, count: extra })
}

export function buildRepairInstalledMessages(opts: {
  previousFiles?: Record<string, string>
  nextFiles?: Record<string, string>
  diagnosticId?: string
  at?: number
}): ChatMessage[] {
  const detail = repairInstallDetail(opts.diagnosticId, opts.at)
  const changes = summarizeRepairFileChanges(opts.previousFiles, opts.nextFiles)
  const names = [...changes.changed, ...changes.added, ...changes.removed]
  const content = names.length
    ? t('studio.repair.transcript.installedFiles', {
        files: formatChangedFiles(names),
      })
    : t('studio.repair.transcript.installed')
  return [repairChatMessage('assistant', content, detail)]
}

export function buildRepairThreadMessages(
  thread: RepairThreadEntry[] | undefined,
): ChatMessage[] {
  const out: ChatMessage[] = []
  for (const row of thread || []) {
    const id = String(row.id || '').trim()
    const text = String(row.message || '').trim()
    if (!id || !text) continue
    if (row.role === 'ops' && row.kind === 'reply') {
      const msg = buildRepairReplyMessage({ message: text, threadId: id })
      if (msg) out.push(msg)
      continue
    }
    if (row.role === 'user' && row.kind === 'followup') {
      const msg = buildRepairFollowUpMessage({ message: text, threadId: id })
      if (msg) out.push(msg)
    }
  }
  return out
}

export function notifyRepairTranscript(
  appId: string,
  messages: ChatMessage[],
): void {
  const id = String(appId || '').trim()
  if (!id || !messages.length || typeof window === 'undefined') return
  window.dispatchEvent(
    new CustomEvent<RepairTranscriptEventDetail>(REPAIR_TRANSCRIPT_EVENT, {
      detail: { appId: id, messages },
    }),
  )
}

export function subscribeRepairTranscript(
  fn: (detail: RepairTranscriptEventDetail) => void,
): () => void {
  if (typeof window === 'undefined') return () => {}
  const handler = (ev: Event) => {
    const detail = (ev as CustomEvent<RepairTranscriptEventDetail>).detail
    if (!detail?.appId || !Array.isArray(detail.messages)) return
    fn(detail)
  }
  window.addEventListener(REPAIR_TRANSCRIPT_EVENT, handler)
  return () => window.removeEventListener(REPAIR_TRANSCRIPT_EVENT, handler)
}

export async function persistRepairTranscriptToApp(
  appId: string,
  messages: ChatMessage[],
): Promise<PocketApp | null> {
  const id = String(appId || '').trim()
  if (!id || !messages.length) return null
  if (isLiveStudioApp(id)) {
    notifyRepairTranscript(id, messages)
    return null
  }
  const { getApp, putApp } = await import('../db.ts')
  const full = await getApp(id)
  if (!full) return null
  const { app: next, added } = appendRepairMessages(full, messages)
  if (!added.length) return full
  await putApp(next)
  notifyRepairTranscript(id, added)
  return next
}

export async function persistRepairThreadToApp(
  appId: string,
  thread: RepairThreadEntry[] | undefined,
): Promise<PocketApp | null> {
  return persistRepairTranscriptToApp(appId, buildRepairThreadMessages(thread))
}
