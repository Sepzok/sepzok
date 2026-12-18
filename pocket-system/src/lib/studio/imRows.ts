import type { ChatMessage, ChatMessageKind } from '../../types.ts'
import { isFileWriteTool } from '../agent/tools/fileToolShape.ts'
import { toolNameFromMessageDetail } from '../studioHudPlain.ts'
import type { LightAppPageAction } from './lightAppPages.ts'
import { isCreateImKind } from './createImScope.ts'
import { isIdeaCardPlaceholder } from './createImIdeaCards.ts'
import {
  hintErrorDetail,
  isSupersededErrorHint,
  messageErrorDetail,
} from './imTranscriptHints.ts'
import { isOffLocaleUserSpeak } from '../chat/userSpeakDisplay.ts'
import {
  parseToolFailureDetail,
  toolFailureDetail,
} from './studioToolFailures.ts'

export const IM_ROW_STATUSES = [
  'running',
  'waiting',
  'done',
  'stopped',
  'failed',
] as const

export type ImRowStatus = (typeof IM_ROW_STATUSES)[number]

export type ImRowSide = 'user' | 'assistant'

export type ImAttachedProcess = {
  id: string
  messages: ChatMessage[]
  status: ImRowStatus
  lastLine: string
  errorDetail?: string
}

export type ImExpandRow = {
  type: 'expand'
  id: string
  side: ImRowSide
  message: ChatMessage
  selectable: boolean
  status?: ImRowStatus
  errorDetail?: string
  process?: ImAttachedProcess
}

export type ImProcessRow = {
  type: 'process'
  id: string
  side: 'assistant'
  messages: ChatMessage[]
  status: ImRowStatus
  lastLine: string
  errorDetail?: string
}

export type ImRow = ImExpandRow | ImProcessRow

export type BuildImRowsOpts = {
  busy: boolean
  awaitingUser: boolean
  stopped?: boolean
  failed?: boolean
}

export const PENDING_PROCESS_ID = 'process:pending'

export function createImListBusy(flags: {
  agentBusy: boolean
  ideaBusy: boolean
  briefLoading?: boolean
  sendPending?: boolean
}): boolean {
  return (
    flags.agentBusy ||
    flags.ideaBusy ||
    Boolean(flags.briefLoading) ||
    Boolean(flags.sendPending)
  )
}

const PROCESS_KINDS = new Set<ChatMessageKind>([
  'thinking',
  'assistant',
  'tool',
  'usage',
  'status',
])

export function lastNonEmptyLine(text: string): string {
  const lines = String(text || '')
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
  return lines[lines.length - 1] ?? ''
}

/** Tool detail block for update_create_plan (args + receipt). */
/**
 * Pages a finished burst of work leaves behind: a written plan opens the plan
 * page, written app files open the preview. Shown next to the bubble that
 * folds the burst.
 */
export interface ImPageAction {
  action: LightAppPageAction
  edition: number
}

export function processPageActions(
  messages: readonly ChatMessage[],
): LightAppPageAction[] {
  let plan = false
  let preview = false
  for (const message of messages) {
    if (message.kind !== 'tool') continue
    const name = toolNameFromMessageDetail(message.detail?.trim() ?? '')
    if (name === 'update_create_plan') plan = true
    else if (name && isFileWriteTool(name)) preview = true
  }
  const out: LightAppPageAction[] = []
  if (plan) out.push('plan')
  if (preview) out.push('preview')
  return out
}

function processSealsEdition(messages: readonly ChatMessage[]): boolean {
  let wroteFile = false
  let finished = false
  for (const message of messages) {
    if (message.kind !== 'tool') continue
    const name = toolNameFromMessageDetail(message.detail?.trim() ?? '')
    if (name && isFileWriteTool(name)) wroteFile = true
    else if (name === 'finish') finished = true
  }
  return wroteFile && finished
}

/**
 * Numbered plan/preview page links per row across the transcript.
 * Editions advance only after a write-delivery finish seals the current edition
 * (matching `sealCreatePlanEdition` / `openNextCreatePlanEdition`), and never
 * exceed `currentEdition` from `createPlanEdition(app.createPlan)`.
 */
export function imRowPageActions(
  rows: readonly ImRow[],
  opts?: { currentEdition?: number },
): Map<string, ImPageAction[]> {
  const out = new Map<string, ImPageAction[]>()
  const cap =
    typeof opts?.currentEdition === 'number' &&
    Number.isFinite(opts.currentEdition) &&
    opts.currentEdition >= 1
      ? Math.floor(opts.currentEdition)
      : null
  let edition = 1
  let sealed = false
  for (const row of rows) {
    const messages =
      row.type === 'process' && row.status === 'done'
        ? row.messages
        : row.type === 'expand' && row.process?.status === 'done'
          ? row.process.messages
          : null
    if (!messages) continue
    const actions = processPageActions(messages)
    if (actions.length === 0) continue
    if (sealed) {
      edition += 1
      sealed = false
    }
    const shownEdition = cap != null ? Math.min(edition, cap) : edition
    const items: ImPageAction[] = actions.map((action) => ({
      action,
      edition: shownEdition,
    }))
    out.set(row.id, items)
    if (processSealsEdition(messages)) sealed = true
  }
  return out
}

export function createPlanToolDetail(
  message: Pick<ChatMessage, 'kind' | 'detail'>,
): string | undefined {
  if (message.kind !== 'tool') return undefined
  const detail = message.detail?.trim()
  if (!detail) return undefined
  if (toolNameFromMessageDetail(detail) !== 'update_create_plan') return undefined
  return detail
}

/** In-flight idea card already is the wait — do not add a second process row. */
export function coversInFlightWait(
  message: Pick<ChatMessage, 'role' | 'kind' | 'content'>,
): boolean {
  return (
    message.role === 'assistant' &&
    message.kind === 'idea' &&
    isIdeaCardPlaceholder(message.content)
  )
}

/** Hold the previous row on a pending process until the stall wait copy. */
export function carryProcessLastLine(row: ImRow | undefined): string {
  if (!row) return ''
  const line =
    row.type === 'process'
      ? lastNonEmptyLine(row.lastLine)
      : lastNonEmptyLine(row.message.content)
  if (!line || isIdeaCardPlaceholder(line)) return ''
  return line
}

export function isAssistantChatFace(
  message: Pick<ChatMessage, 'role' | 'kind' | 'content'>,
): boolean {
  if (message.role !== 'assistant') return false
  const kind = message.kind
  if (kind && kind !== 'chat') return false
  return Boolean(String(message.content || '').trim())
}

/** Last assistant wrap-up (`kind` empty or `chat`); older faces may fold in create. */
export function latestAssistantChatFaceId(
  messages: ReadonlyArray<Pick<ChatMessage, 'id' | 'role' | 'kind' | 'content'>>,
): string | null {
  for (let i = messages.length - 1; i >= 0; i--) {
    const m = messages[i]
    if (m && isAssistantChatFace(m)) return m.id
  }
  return null
}

/** Process burst immediately before a wrap-up chat: attach onto that bubble. */
export function shouldAttachProcessToChatFace(opts: {
  last: boolean
  next: Pick<ChatMessage, 'role' | 'kind' | 'content'> | undefined
  runFailed: boolean
  errorDetail?: string
}): boolean {
  if (opts.last) return false
  if (opts.runFailed) return false
  if (opts.errorDetail) return false
  if (!opts.next || !isAssistantChatFace(opts.next)) return false
  return true
}

export function findImProcess(
  rows: readonly ImRow[],
  id: string | null | undefined,
): ImProcessRow | undefined {
  if (!id) return undefined
  for (const row of rows) {
    if (row.type === 'process' && row.id === id) return row
    if (row.type === 'expand' && row.process?.id === id) {
      const attached = row.process
      return {
        type: 'process',
        side: 'assistant',
        id: attached.id,
        messages: attached.messages,
        status: attached.status,
        lastLine: attached.lastLine,
        ...(attached.errorDetail ? { errorDetail: attached.errorDetail } : {}),
      }
    }
  }
  return undefined
}

export function runningImProcess(
  rows: readonly ImRow[],
): ImProcessRow | undefined {
  for (let i = rows.length - 1; i >= 0; i -= 1) {
    const row = rows[i]
    if (row.type === 'process' && row.status === 'running') return row
    if (row.type === 'expand' && row.process?.status === 'running') {
      return findImProcess(rows, row.process.id)
    }
  }
  return undefined
}

export function isImExpandMessage(
  message: Pick<ChatMessage, 'role' | 'kind'> &
    Partial<Pick<ChatMessage, 'content'>>,
): boolean {
  if (message.role === 'user') return true
  if (isAssistantChatFace({ ...message, content: message.content ?? '' })) {
    return true
  }
  const kind = message.kind
  if (!kind || kind === 'chat') return false
  if (isCreateImKind(kind)) return true
  return (
    kind === 'ask' ||
    kind === 'hint' ||
    kind === 'prompt'
  )
}

export {
  hintErrorDetail,
  isSupersededErrorHint,
  messageErrorDetail,
} from './imTranscriptHints.ts'

export function isImProcessMessage(
  message: Pick<ChatMessage, 'role' | 'kind'> &
    Partial<Pick<ChatMessage, 'content' | 'detail'>>,
  ctx?: {
    messages?: readonly Pick<ChatMessage, 'kind' | 'content' | 'detail'>[]
    index?: number
  },
): boolean {
  if (message.kind === 'hint' && hintErrorDetail(message)) {
    if (ctx?.messages && ctx.index != null) {
      return isSupersededErrorHint(ctx.messages, ctx.index)
    }
    return false
  }
  if (isImExpandMessage(message)) return false
  if (message.role === 'user') return false
  const kind = message.kind || 'chat'
  return PROCESS_KINDS.has(kind)
}

function rowSide(message: Pick<ChatMessage, 'role'>): ImRowSide {
  return message.role === 'user' ? 'user' : 'assistant'
}

const TOOL_NAME_HEAD = /^(?:Tool|工具)\s+(\S+)/m

function fileWriteToolName(
  message: Pick<ChatMessage, 'kind' | 'content' | 'detail'>,
): string | null {
  if (message.kind !== 'tool') return null
  const fail = toolFailureDetail(message)
  if (fail) {
    const parsed = parseToolFailureDetail(fail)
    if (parsed && isFileWriteTool(parsed.tool)) return parsed.tool
  }
  const named = TOOL_NAME_HEAD.exec((message.detail || '').trim())?.[1]
  return named && isFileWriteTool(named) ? named : null
}

/** Last write/edit in the group; null when that write later succeeded. */
function unresolvedFileWriteFailure(
  group: readonly ChatMessage[],
): { detail: string; line: string } | null {
  for (let i = group.length - 1; i >= 0; i -= 1) {
    const message = group[i]
    if (!fileWriteToolName(message)) continue
    const detail = toolFailureDetail(message)
    if (!detail) return null
    const parsed = parseToolFailureDetail(detail)
    if (!parsed || !isFileWriteTool(parsed.tool)) return null
    return { detail, line: lastNonEmptyLine(message.content) }
  }
  return null
}

function isProcessWrapKind(kind: ChatMessageKind | undefined): boolean {
  return (
    kind === 'tool' ||
    kind === 'usage' ||
    kind === 'status' ||
    kind === 'thinking' ||
    kind === 'hint'
  )
}

function lastLineOfKind(
  group: readonly ChatMessage[],
  match: (kind: ChatMessageKind | undefined) => boolean,
): string {
  for (let i = group.length - 1; i >= 0; i -= 1) {
    if (!match(group[i].kind || 'chat')) continue
    const line = lastNonEmptyLine(group[i].content)
    if (line) return line
  }
  return ''
}

function processProseLine(group: readonly ChatMessage[]): string {
  return lastLineOfKind(group, (kind) => !isProcessWrapKind(kind))
}

/** Collapse card must not pin off-locale model asides. */
export function isEnglishProcessProse(line: string): boolean {
  return isOffLocaleUserSpeak(line)
}

type ProcessPinCtx = {
  lastProcess: boolean
  runFailed: boolean
  laterExpand: boolean
  expandBlob: string
}

/** Pin a write/edit fail on the last process card; later ask/chat hides it unless the run failed. */
function surfaceFileWriteFailure(
  group: readonly ChatMessage[],
  pin: ProcessPinCtx,
): { detail: string; line: string } | null {
  if (!pin.lastProcess) return null
  const fail = unresolvedFileWriteFailure(group)
  if (!fail) return null
  if (pin.runFailed) return fail
  if (pin.laterExpand || processProseLine(group)) return null
  return fail
}

function foldProcessLine(text: string): string {
  return String(text || '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase()
}

/** Process collapse must not repeat a nearby idea / chat bubble. */
export function processLineCoveredByExpand(
  line: string,
  expandBlob: string,
): boolean {
  const tail = lastNonEmptyLine(line).replace(/\s+/g, ' ').toLowerCase()
  if (tail.length < 8) return false
  const blob = foldProcessLine(expandBlob)
  return Boolean(blob) && blob.includes(tail)
}

function processLastLine(
  group: readonly ChatMessage[],
  pin: ProcessPinCtx,
): string {
  const fail = surfaceFileWriteFailure(group, pin)
  if (fail?.line) return fail.line
  const prose = processProseLine(group)
  if (
    prose &&
    !isEnglishProcessProse(prose) &&
    !processLineCoveredByExpand(prose, pin.expandBlob)
  ) {
    return prose
  }
  const statusLine = lastLineOfKind(group, (kind) => kind === 'status')
  if (
    statusLine &&
    !isEnglishProcessProse(statusLine) &&
    !processLineCoveredByExpand(statusLine, pin.expandBlob)
  ) {
    return statusLine
  }
  const thinking = lastLineOfKind(group, (kind) => kind === 'thinking')
  if (
    thinking &&
    !isEnglishProcessProse(thinking) &&
    !processLineCoveredByExpand(thinking, pin.expandBlob)
  ) {
    return thinking
  }
  for (let i = group.length - 1; i >= 0; i -= 1) {
    const message = group[i]
    if (message.kind === 'hint') continue
    if (fileWriteToolName(message) && toolFailureDetail(message)) continue
    const line = lastNonEmptyLine(message.content)
    if (
      line &&
      !isEnglishProcessProse(line) &&
      !processLineCoveredByExpand(line, pin.expandBlob)
    ) {
      return line
    }
  }
  return ''
}

function processErrorDetail(
  group: readonly ChatMessage[],
  pin: ProcessPinCtx,
): string | undefined {
  return surfaceFileWriteFailure(group, pin)?.detail
}

function isWrapStatusGroup(group: readonly ChatMessage[]): boolean {
  return (
    group.length > 0 &&
    group.every((row) => row.kind === 'status' || row.kind === 'usage')
  )
}

function hasLaterProcessMessage(
  messages: readonly ChatMessage[],
  fromIndex: number,
): boolean {
  for (let i = fromIndex + 1; i < messages.length; i += 1) {
    if (isImProcessMessage(messages[i], { messages, index: i })) return true
  }
  return false
}

function hasLaterAssistantChat(
  messages: readonly ChatMessage[],
  fromIndex: number,
): boolean {
  for (let i = fromIndex; i < messages.length; i += 1) {
    if (isAssistantChatFace(messages[i])) return true
  }
  return false
}

function hasLaterExpandFace(
  messages: readonly ChatMessage[],
  fromIndex: number,
): boolean {
  for (let i = fromIndex; i < messages.length; i += 1) {
    if (isImExpandMessage(messages[i])) return true
  }
  return false
}

function laterExpandBlob(
  messages: readonly ChatMessage[],
  fromIndex: number,
): string {
  const parts: string[] = []
  for (let i = fromIndex; i < messages.length; i += 1) {
    if (isImExpandMessage(messages[i])) {
      parts.push(String(messages[i].content || ''))
    }
  }
  return parts.join('\n')
}

function flushedExpandBlob(rows: readonly ImRow[]): string {
  return rows
    .filter((row): row is ImExpandRow => row.type === 'expand')
    .map((row) => String(row.message.content || ''))
    .join('\n')
}

function lastGroupStatus(opts: BuildImRowsOpts): ImRowStatus {
  if (opts.failed) return 'failed'
  if (opts.busy) return 'running'
  if (opts.awaitingUser) return 'waiting'
  if (opts.stopped) return 'stopped'
  return 'done'
}

export function buildImRows(
  messages: readonly ChatMessage[],
  opts: BuildImRowsOpts,
): ImRow[] {
  const rows: ImRow[] = []
  let processBuf: ChatMessage[] = []
  let attachProcess: ImAttachedProcess | undefined

  const flushProcess = (
    last: boolean,
    pin: ProcessPinCtx,
    next: ChatMessage | undefined,
    chatFaceAfter: boolean,
  ) => {
    if (!processBuf.length) return
    const group = processBuf
    processBuf = []
    const haveChatFace = rows.some(
      (row) => row.type === 'expand' && isAssistantChatFace(row.message),
    )
    if (isWrapStatusGroup(group) && (haveChatFace || chatFaceAfter)) return
    if (!last && group.every((row) => row.kind === 'hint')) return
    const status = last ? lastGroupStatus(opts) : 'done'
    const lastLine = processLastLine(group, pin)
    const errorDetail = processErrorDetail(group, pin)
    const keepTools =
      group.some(
        (row) =>
          row.kind === 'tool' ||
          row.kind === 'thinking' ||
          row.kind === 'assistant',
      )
    if (!last && !lastLine && !errorDetail && !keepTools) return
    const attached: ImAttachedProcess = {
      id: `process:${group[0].id}`,
      messages: group,
      status,
      lastLine,
      ...(errorDetail ? { errorDetail } : {}),
    }
    if (
      shouldAttachProcessToChatFace({
        last,
        next,
        runFailed: pin.runFailed,
        errorDetail,
      })
    ) {
      attachProcess = attached
      return
    }
    rows.push({
      type: 'process',
      side: 'assistant',
      ...attached,
    })
  }

  for (let index = 0; index < messages.length; index += 1) {
    const message = messages[index]
    if (isImProcessMessage(message, { messages, index })) {
      processBuf.push(message)
      continue
    }
    flushProcess(
      false,
      {
        lastProcess: !hasLaterProcessMessage(messages, index),
        runFailed: Boolean(opts.failed || opts.stopped),
        laterExpand: hasLaterExpandFace(messages, index),
        expandBlob: `${flushedExpandBlob(rows)}\n${laterExpandBlob(messages, index)}`,
      },
      message,
      hasLaterAssistantChat(messages, index),
    )
    if (!isImExpandMessage(message)) continue
    const process = attachProcess
    attachProcess = undefined
    rows.push({
      type: 'expand',
      id: message.id,
      side: rowSide(message),
      message,
      selectable:
        message.role === 'assistant' && isCreateImKind(message.kind),
      status:
        message.kind === 'ask' && opts.awaitingUser ? 'waiting' : undefined,
      errorDetail: messageErrorDetail(message),
      ...(process ? { process } : {}),
    })
  }
  flushProcess(
    true,
    {
      lastProcess: true,
      runFailed: Boolean(opts.failed || opts.stopped),
      laterExpand: false,
      expandBlob: flushedExpandBlob(rows),
    },
    undefined,
    false,
  )
  if (opts.busy) {
    const last = rows[rows.length - 1]
    const runningProcess = last?.type === 'process' && last.status === 'running'
    const ideaWait =
      last?.type === 'expand' && coversInFlightWait(last.message)
    if (!runningProcess && !ideaWait) {
      rows.push({
        type: 'process',
        id: PENDING_PROCESS_ID,
        side: 'assistant',
        messages: [],
        status: 'running',
        lastLine: carryProcessLastLine(last),
      })
    }
  }
  return rows
}
