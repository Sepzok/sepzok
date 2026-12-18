import type { ChatMessage, PocketApp } from '../../types'
import { newId } from '../id.ts'
import { buildStoredHarnessSession } from '../harness/sessionOps.ts'
import type { HarnessChatSession } from '../harness/types.ts'
import { joinRel } from '../durableStore/paths.ts'
import {
  decodeChatJsonl,
  writeChatJsonl,
} from '../durableStore/persistChat.ts'
import {
  readJson,
  readText,
  writeJsonAtomic,
  type Vfs,
} from '../durableStore/vfs.ts'
import { lastMessageTime } from './gap.ts'
import { segmentSeedFromApp } from './history.ts'
import type {
  ChatSegmentIndexRow,
  ChatSegmentRecord,
  PendingSegmentSeed,
} from './types.ts'

export function liveChatRel(appId: string): string {
  return joinRel('apps', appId, 'chat.jsonl')
}

export function chatSegmentRel(appId: string, startedAt: number): string {
  return joinRel('apps', appId, 'chat', `${startedAt}.jsonl`)
}

export function chatSegmentDir(appId: string): string {
  return joinRel('apps', appId, 'chat')
}

function clipLine(text: string): string {
  const one = text.replace(/\s+/g, ' ').trim()
  if (one.length <= 80) return one
  return `${one.slice(0, 79)}…`
}

export function firstLineOfMessages(messages: ChatMessage[]): string {
  const user = messages.find(
    (m) => m.role === 'user' && (m.content || '').trim(),
  )
  const any = messages.find((m) => (m.content || '').trim())
  return clipLine(user?.content || any?.content || '')
}

function startedAtOf(messages: ChatMessage[], now: number): number {
  for (const m of messages) {
    if (typeof m.createdAt === 'number' && m.createdAt > 0) return m.createdAt
  }
  return now
}

function mergeSegment(
  rows: ChatSegmentRecord[] | undefined,
  row: ChatSegmentRecord,
): ChatSegmentRecord[] {
  const rest = (rows || []).filter((item) => item.startedAt !== row.startedAt)
  rest.push(row)
  rest.sort((a, b) => a.startedAt - b.startedAt)
  return rest
}

function clearedApp(
  app: PocketApp,
  segments: ChatSegmentRecord[],
  seed: PendingSegmentSeed | null,
  now: number,
): PocketApp {
  return {
    ...app,
    messages: [],
    taskBrief: null,
    sessionUsage: undefined,
    sessionModel: undefined,
    sessionModels: undefined,
    sessionProviderId: undefined,
    harnessSession: undefined,
    pendingAsk: null,
    liveAsk: null,
    pendingContinue: null,
    sessionDiagnostics: null,
    conversation: undefined,
    chatSegments: segments,
    pendingSegmentSeed: seed,
    updatedAt: now,
  }
}

export type CutLiveChatResult = {
  app: PocketApp
  cut: boolean
  needsEvolve: boolean
  sessionId: string | null
}

/**
 * Move the live chat.jsonl aside and mark that stretch archived.
 * Rename is last: a crash before it leaves chat.jsonl in place, and the next
 * send repeats the same cut.
 */
export async function cutLiveChatSegmentOnVfs(
  vfs: Vfs,
  app: PocketApp,
  hooks: {
    now?: number
    readSession: (id: string) => Promise<HarnessChatSession | undefined>
    writeSession: (session: HarnessChatSession) => Promise<void>
  },
): Promise<CutLiveChatResult> {
  if (!app.messages.length) {
    return { app, cut: false, needsEvolve: false, sessionId: null }
  }
  const now = hooks.now ?? Date.now()
  const live = liveChatRel(app.id)
  let startedAt = startedAtOf(app.messages, now)
  while (
    (await vfs.exists(chatSegmentRel(app.id, startedAt))) &&
    (await vfs.exists(live))
  ) {
    startedAt += 1
  }
  const existing = (app.chatSegments || []).find(
    (row) => row.startedAt === startedAt,
  )
  const sessionId =
    existing?.harnessSessionId ||
    app.harnessSession?.id ||
    newId('hsess')
  const prev = await hooks.readSession(sessionId)
  const analyzedThrough =
    app.harnessSession?.id === sessionId
      ? Math.max(0, app.harnessSession.analyzedThrough || 0)
      : Math.max(0, prev?.analyzedThrough || 0)
  const session = buildStoredHarnessSession(
    {
      id: sessionId,
      source: 'studio',
      appId: app.id,
      appName: app.name,
      messages: app.messages,
      analyzedThrough,
      status: 'archived',
      usage: app.sessionUsage,
      model: app.sessionModel,
      models: app.sessionModels,
      providerId: app.sessionProviderId,
      diagnostics: app.sessionDiagnostics || undefined,
      now,
    },
    prev,
  )
  await hooks.writeSession(session)

  const segments = mergeSegment(app.chatSegments, {
    startedAt,
    endedAt: lastMessageTime(app.messages) ?? now,
    count: app.messages.length,
    firstLine: firstLineOfMessages(app.messages),
    harnessSessionId: sessionId,
  })
  const next = clearedApp(app, segments, segmentSeedFromApp(app), now)
  await writeCutMeta(vfs, next)

  const dest = chatSegmentRel(app.id, startedAt)
  if (await vfs.exists(live)) {
    await vfs.mkdir(chatSegmentDir(app.id))
    if (!(await vfs.exists(dest))) await vfs.rename(live, dest)
  }
  return {
    app: next,
    cut: true,
    needsEvolve: session.analyzedThrough < session.messages.length,
    sessionId,
  }
}

async function writeCutMeta(vfs: Vfs, app: PocketApp): Promise<void> {
  const metaPath = joinRel('apps', app.id, 'meta.json')
  const diskMeta =
    (await readJson<Record<string, unknown>>(vfs, metaPath)) || {}
  const {
    files: _files,
    messages: _messages,
    restorePoint: _point,
    ...rest
  } = app
  const metaOut: Record<string, unknown> = {
    ...diskMeta,
    ...rest,
    id: app.id,
  }
  delete metaOut.files
  delete metaOut.messages
  delete metaOut.restorePoint
  delete metaOut.conversation
  delete metaOut.harnessSession
  delete metaOut.sessionUsage
  delete metaOut.sessionModel
  delete metaOut.sessionModels
  delete metaOut.sessionProviderId
  delete metaOut.sessionDiagnostics
  metaOut.taskBrief = null
  metaOut.pendingAsk = null
  metaOut.liveAsk = null
  metaOut.pendingContinue = null
  metaOut.chatSegments = app.chatSegments
  metaOut.pendingSegmentSeed = app.pendingSegmentSeed
  await writeJsonAtomic(vfs, metaPath, metaOut)
}

async function patchChatSegments(
  vfs: Vfs,
  appId: string,
  segments: ChatSegmentRecord[],
): Promise<void> {
  const metaPath = joinRel('apps', appId, 'meta.json')
  const diskMeta = await readJson<Record<string, unknown>>(vfs, metaPath)
  if (!diskMeta) return
  await writeJsonAtomic(vfs, metaPath, {
    ...diskMeta,
    chatSegments: segments,
  })
}

export async function listChatSegmentIndex(
  vfs: Vfs,
  app: PocketApp,
): Promise<ChatSegmentIndexRow[]> {
  const names = await vfs.list(chatSegmentDir(app.id)).catch(() => [])
  const started = names
    .map((name) => /^(\d+)\.jsonl$/.exec(name)?.[1])
    .filter((value): value is string => Boolean(value))
    .map((value) => Number(value))
    .filter((value) => Number.isFinite(value))
    .sort((a, b) => a - b)
  const known = new Map(
    (app.chatSegments || []).map((row) => [row.startedAt, row.firstLine]),
  )
  const rows: ChatSegmentIndexRow[] = []
  let dirty = false
  const segments = [...(app.chatSegments || [])]
  for (const at of started) {
    let firstLine = known.get(at) || ''
    if (!firstLine) {
      const text = await readText(vfs, chatSegmentRel(app.id, at))
      const decoded = decodeChatJsonl(text)
      firstLine = firstLineOfMessages(decoded.messages)
      if (!segments.some((row) => row.startedAt === at)) {
        segments.push({
          startedAt: at,
          endedAt: lastMessageTime(decoded.messages) ?? at,
          count: decoded.messages.length,
          firstLine,
        })
        dirty = true
      }
    }
    rows.push({ startedAt: at, firstLine })
  }
  if (dirty) {
    await patchChatSegments(
      vfs,
      app.id,
      segments.sort((a, b) => a.startedAt - b.startedAt),
    )
  }
  return rows
}

export async function readChatSegmentMessages(
  vfs: Vfs,
  appId: string,
  startedAt: number,
): Promise<ChatMessage[]> {
  const text = await readText(vfs, chatSegmentRel(appId, startedAt))
  return decodeChatJsonl(text).messages
}

export async function writeChatSegmentMessages(
  vfs: Vfs,
  appId: string,
  startedAt: number,
  messages: ChatMessage[],
): Promise<void> {
  await vfs.mkdir(chatSegmentDir(appId))
  await writeChatJsonl(vfs, chatSegmentRel(appId, startedAt), messages)
}
