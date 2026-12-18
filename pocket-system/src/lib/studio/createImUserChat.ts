import type { ChatMessage } from '../../types.ts'
import { formatUseIdeaWithBodyTranscript } from './createImIdeaCards.ts'
import {
  createChoiceMessage,
  lastVisibleTranscriptMessage,
  turn,
} from './createImMessages.ts'
import { isChoiceSourceMessage } from './createImSnapshots.ts'

/** Last typed create brief in this tab. Survives a Studio remount that drops the draft. */
let typedCreateBrief: { appId: string; text: string; at: number } | null = null

type TypedCreateBrief = { appId: string; text: string; at: number }

function windowTypedCreateBrief(): TypedCreateBrief | null {
  if (typeof window === 'undefined') return null
  return (
    (window as unknown as { __sepzokTypedCreateBrief?: TypedCreateBrief })
      .__sepzokTypedCreateBrief ?? null
  )
}

/** Newer stamp wins so a second module copy cannot hide the brief the page stored. */
function briefSlot(): TypedCreateBrief | null {
  const local = typedCreateBrief
  const remote = windowTypedCreateBrief()
  if (local && remote) return remote.at > local.at ? remote : local
  return local ?? remote
}

export function rememberTypedCreateBrief(appId: string, text: string): void {
  const next = text.trim()
  if (!next) return
  typedCreateBrief = { appId: appId || '', text: next, at: Date.now() }
  if (typeof window !== 'undefined') {
    ;(window as unknown as { __sepzokTypedCreateBrief?: TypedCreateBrief }).__sepzokTypedCreateBrief =
      typedCreateBrief
  }
}

export function retargetTypedCreateBrief(fromId: string, toId: string): void {
  const slot = briefSlot()
  if (!slot || !toId) return
  if (slot.appId !== fromId && slot.appId !== '') return
  typedCreateBrief = { ...slot, appId: toId }
  if (typeof window !== 'undefined') {
    ;(window as unknown as { __sepzokTypedCreateBrief?: TypedCreateBrief }).__sepzokTypedCreateBrief =
      typedCreateBrief
  }
}

/** Same app, or the only recent brief when this app has not stored its own yet. */
export function recallTypedCreateBrief(
  appId: string,
  opts?: { allowRecent?: boolean },
): string {
  const slot = briefSlot()
  if (!slot) return ''
  if (slot.appId === appId) return slot.text
  if (opts?.allowRecent && Date.now() - slot.at < 180_000) return slot.text
  return ''
}

/** Choice rows are not a different brief. A plain user chat that omits it is. */
export function shouldKeepTypedCreateBrief(
  messages: readonly Pick<ChatMessage, 'role' | 'kind' | 'content'>[],
  brief: string,
): boolean {
  const text = brief.trim()
  if (!text) return false
  for (const message of messages) {
    if (!isPlainUserChatMessage(message)) continue
    const content = message.content?.trim() || ''
    if (!content) continue
    if (!content.includes(text)) return false
  }
  return true
}

export function adoptMakeChoiceContent(input: {
  label: string
  ideaContent: string
  locale: 'zh-CN' | 'en'
  notes?: string
}): string {
  const choiceBody = formatUseIdeaWithBodyTranscript(
    input.label,
    input.ideaContent,
    input.locale,
  )
  const notes = input.notes?.trim() || ''
  if (notes && !choiceBody.includes(notes)) return `${choiceBody}\n${notes}`
  return choiceBody
}

function isPlainUserChatMessage(
  message: Pick<ChatMessage, 'role' | 'kind'>,
): boolean {
  return message.role === 'user' && (!message.kind || message.kind === 'chat')
}

export function lastUserChatContent(
  messages: readonly Pick<ChatMessage, 'role' | 'kind' | 'content'>[],
): string {
  for (let i = messages.length - 1; i >= 0; i -= 1) {
    const row = messages[i]
    if (row.role === 'user' && (!row.kind || row.kind === 'chat')) {
      return row.content.trim()
    }
  }
  return ''
}

export function shouldAppendUserChat(
  messages: readonly Pick<ChatMessage, 'role' | 'kind' | 'content'>[],
  text: string,
): boolean {
  const next = text.trim()
  if (!next) return false
  return lastUserChatContent(messages) !== next
}

/** Append a user chat row, or return `app` unchanged when the last user chat matches. */
export function paintStudioUserChat<
  T extends { messages: ChatMessage[]; updatedAt?: number },
>(
  app: T,
  text: string,
  attachments?: ChatMessage['attachments'],
): T {
  if (!shouldAppendUserChat(app.messages, text)) return app
  const row = turn('user', text, 'chat')
  const msg =
    attachments && attachments.length ? { ...row, attachments } : row
  const next = { ...app, messages: [...app.messages, msg] }
  if (typeof app.updatedAt === 'number') {
    return { ...next, updatedAt: Date.now() }
  }
  return next
}

/** Composer send paints a user chat immediately. Idea / ask / skipped turns do not. */
export function shouldPaintStudioSendUserChat(opts: {
  skipUserMessage?: boolean
  asIdea?: boolean
  kind: 'empty' | 'ask' | 'agent'
}): boolean {
  return !opts.skipUserMessage && !opts.asIdea && opts.kind === 'agent'
}

/** Undo an optimistic user chat when a later gate cancels the send. */
export function dropLastMatchingUserChat<T extends { messages: ChatMessage[] }>(
  app: T,
  text: string,
): T {
  const next = text.trim()
  if (!next) return app
  for (let i = app.messages.length - 1; i >= 0; i -= 1) {
    const row = app.messages[i]
    if (row.role === 'user' && (!row.kind || row.kind === 'chat')) {
      if (row.content.trim() !== next) return app
      return {
        ...app,
        messages: [
          ...app.messages.slice(0, i),
          ...app.messages.slice(i + 1),
        ],
      }
    }
  }
  return app
}

/** Plan-page edits land as a user choice, upserting the last plan choice. */
export function paintStudioPlanChoice<T extends { messages: ChatMessage[] }>(
  app: T,
  content: string,
): T {
  const text = content.trim()
  if (!text) return app
  const last = lastVisibleTranscriptMessage(app.messages)
  if (last && isChoiceSourceMessage(last, 'plan') && last.content === text) {
    return app
  }
  if (last && isChoiceSourceMessage(last, 'plan')) {
    const next = app.messages.slice()
    const idx = next.findIndex((row) => row.id === last.id)
    if (idx >= 0) {
      next[idx] = {
        ...createChoiceMessage({ source: 'plan', content: text }),
        id: last.id,
        createdAt: last.createdAt,
      }
      return { ...app, messages: next }
    }
  }
  return {
    ...app,
    messages: [
      ...app.messages,
      createChoiceMessage({ source: 'plan', content: text }),
    ],
  }
}
