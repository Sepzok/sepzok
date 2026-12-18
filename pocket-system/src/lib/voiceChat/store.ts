import type { ChatMessage } from '../../types.ts'
import {
  hostChatActionsFromUnknown,
  type HostChatActionRecord,
} from '../hostAssistant/history.ts'
import { newId } from '../id.ts'
import { hostStorageGet, hostStorageRemove, hostStorageSet } from '../hostStorage.ts'
import { t } from '../i18n/runtime.ts'
import { conversationFromMessages } from '../library/conversationMeta.ts'
import type { ConversationOrigin } from '../../types.ts'
import type { PendingSegmentSeed } from '../chatTimeline/types.ts'
import {
  carryOverFromMessages,
  firstThreadMessageAt,
  pendingSeedFromCarryOver,
  threadMessagesInRange,
  type VoiceChatArchivedSegment,
  type VoiceChatCarryOver,
} from './thread.ts'

import {
  VOICE_CHAT_ROW_ID,
  VOICE_CHAT_ROW_ID_LEFTOVER,
} from './voiceChatRowIds.ts'

export { VOICE_CHAT_ROW_ID, VOICE_CHAT_ROW_ID_LEFTOVER }
export const VOICE_CHAT_STORAGE_KEY = 'sepzok.voice.chat'
export const VOICE_CHAT_ARCHIVE_STORAGE_KEY = 'sepzok.voice.chat.archive'
export const VOICE_CHAT_CARRY_STORAGE_KEY = 'sepzok.voice.chat.carry'
export const VOICE_CHAT_EVENT = 'sepzok-voice-chat'
export const VOICE_CHAT_MAX_MESSAGES = 200
/** 归档段上限：超出的最早一段直接丢弃；创作里引用它的时间区间会显示「已清理」。 */
export const VOICE_CHAT_ARCHIVE_MAX_SEGMENTS = 10

const EMPTY_VOICE_CHAT_MESSAGES: ChatMessage[] = []
const EMPTY_VOICE_CHAT_ARCHIVE: VoiceChatArchivedSegment[] = []
const VOICE_CHAT_EVENT_LEFTOVER = 'sepzap-voice-chat'

/** Unread sentinel. `null` means storage is empty and already read. */
let cachedRaw: string | null | undefined
let cachedMessages: ChatMessage[] = EMPTY_VOICE_CHAT_MESSAGES
let cachedPreviewSource: ChatMessage[] | null = null
let cachedPreview: { preview: string; at: number } | null = null
let archiveRaw: string | null | undefined
let archiveCache: VoiceChatArchivedSegment[] = EMPTY_VOICE_CHAT_ARCHIVE
let carryRaw: string | null | undefined
let carryCache: VoiceChatCarryOver | null = null

export function isVoiceChatRowId(id: string | null | undefined): boolean {
  return id === VOICE_CHAT_ROW_ID || id === VOICE_CHAT_ROW_ID_LEFTOVER
}

function isStoredAttachment(value: unknown): boolean {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false
  const row = value as { id?: unknown; mime?: unknown; dataUrl?: unknown }
  return (
    typeof row.id === 'string' &&
    typeof row.mime === 'string' &&
    typeof row.dataUrl === 'string'
  )
}

function isStoredMessage(value: unknown): value is ChatMessage {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false
  const rec = value as ChatMessage
  if (
    typeof rec.id !== 'string' ||
    typeof rec.role !== 'string' ||
    typeof rec.content !== 'string' ||
    typeof rec.createdAt !== 'number'
  ) {
    return false
  }
  if (rec.attachments != null) {
    if (!Array.isArray(rec.attachments)) return false
    if (!rec.attachments.every(isStoredAttachment)) return false
  }
  return true
}

function emitChange(): void {
  if (typeof window === 'undefined') return
  window.dispatchEvent(new Event(VOICE_CHAT_EVENT))
  window.dispatchEvent(new Event(VOICE_CHAT_EVENT_LEFTOVER))
}

function rememberMessages(
  raw: string | null,
  messages: ChatMessage[],
): ChatMessage[] {
  cachedRaw = raw
  cachedMessages = messages
  cachedPreviewSource = null
  cachedPreview = null
  return messages
}

function clearVoiceChatSnapshot(): void {
  cachedRaw = undefined
  cachedMessages = EMPTY_VOICE_CHAT_MESSAGES
  cachedPreviewSource = null
  cachedPreview = null
  archiveRaw = undefined
  archiveCache = EMPTY_VOICE_CHAT_ARCHIVE
  carryRaw = undefined
  carryCache = null
}

/**
 * Must be referentially stable across calls when storage has not changed.
 * VoiceChatPage / the chats list pass this to useSyncExternalStore; a fresh
 * `[]` or preview object every read throws in render (infinite snapshot loop).
 */
export function loadVoiceChatMessages(): ChatMessage[] {
  let raw: string | null = null
  try {
    raw = hostStorageGet(VOICE_CHAT_STORAGE_KEY)
    if (raw === cachedRaw) return cachedMessages
    if (!raw) return rememberMessages(null, EMPTY_VOICE_CHAT_MESSAGES)
    const parsed = JSON.parse(raw) as unknown
    if (!Array.isArray(parsed)) {
      return rememberMessages(raw, EMPTY_VOICE_CHAT_MESSAGES)
    }
    const rows = parsed.filter(isStoredMessage)
    return rememberMessages(
      raw,
      rows.length === 0 ? EMPTY_VOICE_CHAT_MESSAGES : rows,
    )
  } catch {
    if (raw) return rememberMessages(raw, EMPTY_VOICE_CHAT_MESSAGES)
    return EMPTY_VOICE_CHAT_MESSAGES
  }
}

function writeVoiceChatMessages(messages: ChatMessage[]): void {
  const clipped = messages.slice(-VOICE_CHAT_MAX_MESSAGES)
  const raw = JSON.stringify(clipped)
  hostStorageSet(VOICE_CHAT_STORAGE_KEY, raw)
  rememberMessages(
    raw,
    clipped.length === 0 ? EMPTY_VOICE_CHAT_MESSAGES : clipped,
  )
  emitChange()
}

function parseArchive(raw: string | null): VoiceChatArchivedSegment[] {
  if (!raw) return EMPTY_VOICE_CHAT_ARCHIVE
  const parsed = JSON.parse(raw) as unknown
  if (!Array.isArray(parsed)) return EMPTY_VOICE_CHAT_ARCHIVE
  const rows: VoiceChatArchivedSegment[] = []
  for (const row of parsed) {
    if (!row || typeof row !== 'object') continue
    const seg = row as { startedAt?: unknown; messages?: unknown }
    if (typeof seg.startedAt !== 'number' || !Array.isArray(seg.messages)) continue
    rows.push({
      startedAt: seg.startedAt,
      messages: seg.messages.filter(isStoredMessage),
    })
  }
  return rows.length === 0 ? EMPTY_VOICE_CHAT_ARCHIVE : rows
}

/** 已归档的段，按时间升序。引用稳定：存储未变时返回同一数组。 */
export function readVoiceChatArchive(): VoiceChatArchivedSegment[] {
  let raw: string | null = null
  try {
    raw = hostStorageGet(VOICE_CHAT_ARCHIVE_STORAGE_KEY)
    if (raw === archiveRaw) return archiveCache
    archiveRaw = raw
    archiveCache = parseArchive(raw)
    return archiveCache
  } catch {
    archiveRaw = raw
    archiveCache = EMPTY_VOICE_CHAT_ARCHIVE
    return archiveCache
  }
}

function writeVoiceChatArchive(segments: VoiceChatArchivedSegment[]): void {
  const kept = segments.slice(-VOICE_CHAT_ARCHIVE_MAX_SEGMENTS)
  const raw = JSON.stringify(kept)
  hostStorageSet(VOICE_CHAT_ARCHIVE_STORAGE_KEY, raw)
  archiveRaw = raw
  archiveCache = kept.length === 0 ? EMPTY_VOICE_CHAT_ARCHIVE : kept
  emitChange()
}

/** 上一段留下的要点（开新对话时写入，下一次再开时覆盖）。 */
export function readVoiceChatCarryOver(): VoiceChatCarryOver | null {
  let raw: string | null = null
  try {
    raw = hostStorageGet(VOICE_CHAT_CARRY_STORAGE_KEY)
    if (raw === carryRaw) return carryCache
    carryRaw = raw
    carryCache = parseCarryOver(raw)
    return carryCache
  } catch {
    carryRaw = raw
    carryCache = null
    return null
  }
}

function parseCarryOver(raw: string | null): VoiceChatCarryOver | null {
  if (!raw) return null
  const parsed = JSON.parse(raw) as unknown
  if (!parsed || typeof parsed !== 'object') return null
  const row = parsed as { lastUser?: unknown; lastAssistant?: unknown }
  const lastUser = typeof row.lastUser === 'string' ? row.lastUser : ''
  const lastAssistant = typeof row.lastAssistant === 'string' ? row.lastAssistant : ''
  if (!lastUser && !lastAssistant) return null
  return { lastUser, lastAssistant }
}

function writeVoiceChatCarryOver(carry: VoiceChatCarryOver): void {
  const raw = JSON.stringify(carry)
  hostStorageSet(VOICE_CHAT_CARRY_STORAGE_KEY, raw)
  carryRaw = raw
  carryCache = carry
}

export function appendVoiceChatMessage(
  role: 'user' | 'assistant',
  content: string,
  now = Date.now(),
  attachments?: ChatMessage['attachments'],
  nextSteps?: string[],
  hostActions?: HostChatActionRecord[],
  ask?: { options: string[] },
): ChatMessage | null {
  const text = content.trim()
  const images = attachments?.filter((a) => a?.dataUrl?.trim()) ?? []
  if (!text && !images.length) return null
  const remembered =
    role === 'assistant' ? hostChatActionsFromUnknown(hostActions) : undefined
  const askOptions =
    role === 'assistant' && ask?.options?.length ? ask.options : undefined
  const row: ChatMessage = {
    id: newId('voice'),
    role,
    content: text,
    createdAt: now,
    kind: askOptions ? 'ask' : 'chat',
    ...(images.length ? { attachments: images } : {}),
    ...(askOptions ? { askPurpose: 'choice' as const, askOptions } : {}),
    ...(role === 'assistant' && !askOptions && nextSteps?.length
      ? { nextSteps }
      : {}),
    ...(remembered ? { hostActions: remembered } : {}),
  }
  writeVoiceChatMessages([...loadVoiceChatMessages(), row])
  return row
}

export function appendVoiceChatUser(
  content: string,
  attachments?: ChatMessage['attachments'],
): ChatMessage | null {
  return appendVoiceChatMessage('user', content, Date.now(), attachments)
}

export function appendVoiceChatAssistant(
  content: string,
  nextSteps?: string[],
  hostActions?: HostChatActionRecord[],
  ask?: { options: string[] },
): ChatMessage | null {
  return appendVoiceChatMessage(
    'assistant',
    content,
    Date.now(),
    undefined,
    nextSteps,
    hostActions,
    ask,
  )
}

/**
 * 在首页对话里记一行「已开始创作」。同一个应用只记一次（归档里也查）。
 * 由创作第一次落盘时调用，不在点「去创建」时调用，避免指向一个还没存下来的应用。
 */
export function appendVoiceChatHandoff(
  appId: string,
  now = Date.now(),
): ChatMessage | null {
  const seen = (rows: readonly ChatMessage[]) =>
    rows.some((row) => row.kind === 'handoff' && row.handoffAppId === appId)
  if (seen(loadVoiceChatMessages())) return null
  if (readVoiceChatArchive().some((seg) => seen(seg.messages))) return null
  const row: ChatMessage = {
    id: newId('voice'),
    role: 'assistant',
    content: '',
    createdAt: now,
    kind: 'handoff',
    handoffAppId: appId,
  }
  writeVoiceChatMessages([...loadVoiceChatMessages(), row])
  return row
}

/**
 * 「新对话」：当前段归档（不删除），要点留给之后的回复，当前段清空。
 * 当前段完全为空才不切段；只剩「已开始创作」留痕的段同样归档，
 * 否则点了新对话界面毫无变化。
 */
export function startNewVoiceChatSegment(): boolean {
  const current = loadVoiceChatMessages()
  if (current.length === 0) return false
  const startedAt =
    firstThreadMessageAt(current) ??
    current.find((row) => typeof row.createdAt === 'number' && row.createdAt > 0)
      ?.createdAt
  if (startedAt == null) return false
  const carry = carryOverFromMessages(current)
  writeVoiceChatArchive([...readVoiceChatArchive(), { startedAt, messages: current }])
  if (carry) writeVoiceChatCarryOver(carry)
  writeVoiceChatMessages([])
  return true
}

/**
 * 创作开始时的续接：首页当前段的时间区间（origin，总有 source 与交接时间），
 * 加上这段的续接种子。首页没有文字时 origin 不带 fromAt，创作界面不显示首页段落。
 */
export function homeHandoffSeed(now = Date.now()): {
  origin: ConversationOrigin
  seed: PendingSegmentSeed | null
} {
  const current = loadVoiceChatMessages()
  const fromAt = firstThreadMessageAt(current)
  const carry = carryOverFromMessages(current) ?? readVoiceChatCarryOver()
  return {
    origin: {
      source: 'home',
      handoffAt: now,
      ...(fromAt != null ? { fromAt } : {}),
    },
    seed: pendingSeedFromCarryOver(carry),
  }
}

/**
 * 创作界面读首页对话：时间区间内的文字消息。
 * `null` 表示存储里已找不到这段（归档上限或被清理），调用方要显示出来，不静默空着。
 */
export function readVoiceChatRange(
  fromAt: number,
  toAt: number,
): ChatMessage[] | null {
  const messages = threadMessagesInRange(
    readVoiceChatArchive(),
    loadVoiceChatMessages(),
    fromAt,
    toAt,
  )
  return messages.length > 0 ? messages : null
}

export function voiceChatListPreview(): { preview: string; at: number } | null {
  const messages = loadVoiceChatMessages()
  if (cachedPreviewSource === messages) return cachedPreview
  cachedPreviewSource = messages
  const conv = conversationFromMessages(messages)
  if (conv) {
    cachedPreview = { preview: conv.preview, at: conv.at }
    return cachedPreview
  }
  for (let i = messages.length - 1; i >= 0; i -= 1) {
    const row = messages[i]
    if (!row?.attachments?.length) continue
    cachedPreview = {
      preview: t('library.assistant.attach'),
      at: row.createdAt,
    }
    return cachedPreview
  }
  cachedPreview = null
  return cachedPreview
}

export function subscribeVoiceChat(onChange: () => void): () => void {
  if (typeof window === 'undefined') return () => {}
  window.addEventListener(VOICE_CHAT_EVENT, onChange)
  window.addEventListener(VOICE_CHAT_EVENT_LEFTOVER, onChange)
  return () => {
    window.removeEventListener(VOICE_CHAT_EVENT, onChange)
    window.removeEventListener(VOICE_CHAT_EVENT_LEFTOVER, onChange)
  }
}

/** Drop in-memory cache and notify subscribers to re-read live storage. */
export function invalidateVoiceChatStore(): void {
  clearVoiceChatSnapshot()
  emitChange()
}

/**
 * Clear live home-chat storage + memory and notify UI.
 * Call after parking the previous workspace's voice chat, before restore.
 */
export function blankVoiceChatLive(): void {
  hostStorageRemove(VOICE_CHAT_STORAGE_KEY)
  hostStorageRemove(VOICE_CHAT_ARCHIVE_STORAGE_KEY)
  hostStorageRemove(VOICE_CHAT_CARRY_STORAGE_KEY)
  clearVoiceChatSnapshot()
  emitChange()
}

export function resetVoiceChatForTests(): void {
  blankVoiceChatLive()
}
