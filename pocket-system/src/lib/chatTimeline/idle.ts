import type { ChatMessage } from '../../types'
import { joinRel } from '../durableStore/paths.ts'
import { readJson, writeJsonAtomic, type Vfs } from '../durableStore/vfs.ts'
import type { HarnessChatSession } from '../harness/types.ts'
import { evolveSessionDelta } from '../harness/evolve.ts'
import { reportSessionAfterEvolve } from '../harness/sessionOps.ts'
import { reportProcessError } from '../diagnostics/reportProcessError.ts'
import {
  chatSegmentRel,
  firstLineOfMessages,
  writeChatSegmentMessages,
} from './cut.ts'
import { lastMessageTime } from './gap.ts'
import type { ChatSegmentRecord } from './types.ts'

const MARKER = 'harness/chat-segment-migrate.json'

type MarkerFile = {
  done: string[]
  evolve: string[]
}

type SessionHooks = {
  getSession: (id: string) => Promise<HarnessChatSession | undefined>
  putSession: (session: HarnessChatSession) => Promise<void>
}

async function readMarker(vfs: Vfs): Promise<MarkerFile> {
  const row = await readJson<MarkerFile>(vfs, MARKER)
  return {
    done: Array.isArray(row?.done) ? row.done.filter((id) => typeof id === 'string') : [],
    evolve: Array.isArray(row?.evolve)
      ? row.evolve.filter((id) => typeof id === 'string')
      : [],
  }
}

async function writeMarker(vfs: Vfs, marker: MarkerFile): Promise<void> {
  await vfs.mkdir('harness')
  await writeJsonAtomic(vfs, MARKER, marker)
}

export async function noteSegmentEvolve(
  vfs: Vfs,
  sessionId: string,
): Promise<void> {
  const marker = await readMarker(vfs)
  if (!marker.evolve.includes(sessionId)) marker.evolve.push(sessionId)
  await writeMarker(vfs, marker)
}

function transcriptMessages(session: HarnessChatSession): ChatMessage[] {
  if (Array.isArray(session.transcript) && session.transcript.length) {
    return session.transcript.filter(
      (row): row is ChatMessage =>
        Boolean(row) &&
        typeof row === 'object' &&
        typeof (row as ChatMessage).role === 'string' &&
        typeof (row as ChatMessage).content === 'string',
    )
  }
  return session.messages.map((row, index) => ({
    id: `${session.id}-${index}`,
    role: row.role === 'assistant' || row.role === 'system' ? row.role : 'user',
    content: row.content,
    createdAt: session.createdAt + index,
  }))
}

async function migrateOne(vfs: Vfs, marker: MarkerFile): Promise<boolean> {
  const names = await vfs.list('harness/sessions').catch(() => [])
  const pending = names.filter(
    (name) =>
      name.endsWith('.json') &&
      !marker.done.includes(name.slice(0, -'.json'.length)),
  )
  const nextName = pending[0]
  if (!nextName) return false
  const id = nextName.slice(0, -'.json'.length)
  const session = await readJson<HarnessChatSession>(
    vfs,
    joinRel('harness', 'sessions', nextName),
  )
  marker.done.push(id)
  if (
    session &&
    session.status === 'archived' &&
    session.source === 'studio' &&
    session.appId
  ) {
    const messages = transcriptMessages(session)
    const metaPath = joinRel('apps', session.appId, 'meta.json')
    const meta = await readJson<Record<string, unknown>>(vfs, metaPath)
    if (messages.length && meta) {
      const startedAt =
        messages.find((row) => row.createdAt > 0)?.createdAt || session.createdAt
      const dest = chatSegmentRel(session.appId, startedAt)
      if (!(await vfs.exists(dest))) {
        await writeChatSegmentMessages(vfs, session.appId, startedAt, messages)
      }
      if (meta) {
        const rows = Array.isArray(meta.chatSegments)
          ? (meta.chatSegments as ChatSegmentRecord[])
          : []
        if (!rows.some((row) => row.startedAt === startedAt)) {
          rows.push({
            startedAt,
            endedAt: lastMessageTime(messages) ?? session.updatedAt,
            count: messages.length,
            firstLine: firstLineOfMessages(messages),
            harnessSessionId: session.id,
          })
          rows.sort((a, b) => a.startedAt - b.startedAt)
          await writeJsonAtomic(vfs, metaPath, { ...meta, chatSegments: rows })
        }
      }
      if (
        session.analyzedThrough < session.messages.length &&
        !marker.evolve.includes(session.id)
      ) {
        marker.evolve.push(session.id)
      }
    }
  }
  await writeMarker(vfs, marker)
  return pending.length > 1 || marker.evolve.length > 0
}

async function evolveOne(
  vfs: Vfs,
  hooks: SessionHooks,
  marker: MarkerFile,
): Promise<boolean> {
  const sessionId = marker.evolve.shift()
  if (!sessionId) return false
  await writeMarker(vfs, marker)
  const session = await hooks.getSession(sessionId)
  if (session && session.analyzedThrough < session.messages.length) {
    try {
      const evolved = await evolveSessionDelta(session)
      await hooks.putSession(evolved.session)
      await reportSessionAfterEvolve(evolved.session)
    } catch (err) {
      reportProcessError(err, {
        kind: 'harness',
        appId: session.appId,
        tags: ['harness', 'segment-distill'],
        skipAutoUpload: true,
      })
    }
  }
  return marker.evolve.length > 0 || (await moreToMigrate(vfs, marker))
}

async function moreToMigrate(vfs: Vfs, marker: MarkerFile): Promise<boolean> {
  const names = await vfs.list('harness/sessions').catch(() => [])
  return names.some(
    (name) =>
      name.endsWith('.json') &&
      !marker.done.includes(name.slice(0, -'.json'.length)),
  )
}

/** One archived file, or one queued distillation. True when more work remains. */
export async function runChatSegmentIdleStep(
  vfs: Vfs,
  hooks: SessionHooks,
): Promise<boolean> {
  const marker = await readMarker(vfs)
  if (marker.evolve.length) return evolveOne(vfs, hooks, marker)
  return migrateOne(vfs, marker)
}
