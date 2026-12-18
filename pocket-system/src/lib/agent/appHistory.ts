/** Current-app chat + archived harness sessions. Studio Agent on-demand only. */

import { flattenToText, type MessageContent } from '../llm/messageContent.ts'
import type { HarnessChatSession } from '../harness/types.ts'

export const APP_HISTORY_LIVE_ID = 'live'
export const APP_HISTORY_SEARCH_DEFAULT = 8
export const APP_HISTORY_READ_DEFAULT = 12
export const APP_HISTORY_SNIPPET_MAX = 160
export const APP_HISTORY_READ_CHAR_MAX = 2_000

export type AppHistoryRow = {
  role: string
  content: string
  kind?: string
}

export type AppHistoryHit = {
  source: 'live' | 'archived'
  sessionId: string
  title: string
  messageIndex: number
  role: string
  snippet: string
  updatedAt?: number
}

export type AppHistorySessionCard = {
  sessionId: string
  title: string
  source: 'live' | 'archived'
  messages: number
  updatedAt?: number
}

function clipSnippet(text: string, max = APP_HISTORY_SNIPPET_MAX): string {
  const one = text.replace(/\s+/g, ' ').trim()
  if (!one) return ''
  return one.length > max ? `${one.slice(0, max)}…` : one
}

function clipBody(text: string, max = APP_HISTORY_READ_CHAR_MAX): string {
  const body = String(text || '').trim()
  if (!body) return ''
  return body.length > max ? `${body.slice(0, max)}…` : body
}

function rowFromUnknown(raw: unknown): AppHistoryRow | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
  const rec = raw as { role?: unknown; content?: unknown; kind?: unknown }
  const role = typeof rec.role === 'string' ? rec.role : ''
  if (role !== 'user' && role !== 'assistant') return null
  const content = flattenToText(rec.content as MessageContent).trim()
  if (!content) return null
  const kind = typeof rec.kind === 'string' ? rec.kind : undefined
  if (kind && kind !== 'chat') return null
  return { role, content, kind }
}

export function searchableRows(rows: AppHistoryRow[]): AppHistoryRow[] {
  const out: AppHistoryRow[] = []
  for (const row of rows) {
    if (row.role !== 'user' && row.role !== 'assistant') continue
    if (row.kind && row.kind !== 'chat') continue
    const content = (row.content || '').trim()
    if (!content) continue
    out.push({ role: row.role, content, kind: row.kind })
  }
  return out
}

export function rowsFromLiveMessages(messages: unknown): AppHistoryRow[] {
  if (!Array.isArray(messages)) return []
  const out: AppHistoryRow[] = []
  for (const raw of messages) {
    const row = rowFromUnknown(raw)
    if (row) out.push(row)
  }
  return out
}

export function rowsFromSession(session: HarnessChatSession): AppHistoryRow[] {
  const transcript = Array.isArray(session.transcript) ? session.transcript : []
  if (transcript.length) {
    const fromTranscript = rowsFromLiveMessages(transcript)
    if (fromTranscript.length) return fromTranscript
  }
  return searchableRows(
    (session.messages || []).map((m) => ({
      role: m.role,
      content: m.content || '',
      kind: m.kind,
    })),
  )
}

export function filterSessionsForApp(
  sessions: HarnessChatSession[],
  appId: string,
): HarnessChatSession[] {
  const id = appId.trim()
  if (!id) return []
  return sessions.filter((s) => s.appId === id)
}

function sessionTitle(session: HarnessChatSession): string {
  const title = (session.title || '').trim()
  return title || session.id
}

function hitsInRows(
  rows: AppHistoryRow[],
  query: string,
  meta: {
    source: 'live' | 'archived'
    sessionId: string
    title: string
    updatedAt?: number
  },
): AppHistoryHit[] {
  const q = query.trim().toLowerCase()
  const hits: AppHistoryHit[] = []
  rows.forEach((row, messageIndex) => {
    if (q && !row.content.toLowerCase().includes(q)) return
    hits.push({
      source: meta.source,
      sessionId: meta.sessionId,
      title: meta.title,
      messageIndex,
      role: row.role,
      snippet: clipSnippet(row.content),
      updatedAt: meta.updatedAt,
    })
  })
  return hits
}

export function searchAppHistory(input: {
  appId: string
  query?: string
  live: AppHistoryRow[]
  sessions: HarnessChatSession[]
  limit?: number
}): {
  appId: string
  count: number
  hits: AppHistoryHit[]
  sessions: AppHistorySessionCard[]
  note: string
} {
  const appId = input.appId.trim()
  if (!appId) {
    throw new Error('缺少当前应用')
  }
  const limit =
    typeof input.limit === 'number' && input.limit > 0
      ? Math.min(20, Math.floor(input.limit))
      : APP_HISTORY_SEARCH_DEFAULT
  const query = (input.query || '').trim()
  const live = searchableRows(input.live)
  const mine = filterSessionsForApp(input.sessions, appId)
  const cards: AppHistorySessionCard[] = [
    {
      sessionId: APP_HISTORY_LIVE_ID,
      title: '当前对话',
      source: 'live',
      messages: live.length,
    },
    ...mine
      .slice()
      .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0))
      .map((s) => ({
        sessionId: s.id,
        title: sessionTitle(s),
        source: 'archived' as const,
        messages: rowsFromSession(s).length,
        updatedAt: s.updatedAt,
      })),
  ]

  const hits: AppHistoryHit[] = []
  if (!query) {
    for (let i = live.length - 1; i >= 0 && hits.length < limit; i--) {
      const row = live[i]
      if (row.role !== 'user') continue
      hits.push({
        source: 'live',
        sessionId: APP_HISTORY_LIVE_ID,
        title: '当前对话',
        messageIndex: i,
        role: row.role,
        snippet: clipSnippet(row.content),
      })
    }
    hits.reverse()
  } else {
    hits.push(
      ...hitsInRows(live, query, {
        source: 'live',
        sessionId: APP_HISTORY_LIVE_ID,
        title: '当前对话',
      }),
    )
    for (const session of mine) {
      hits.push(
        ...hitsInRows(rowsFromSession(session), query, {
          source: 'archived',
          sessionId: session.id,
          title: sessionTitle(session),
          updatedAt: session.updatedAt,
        }),
      )
    }
  }

  return {
    appId,
    count: hits.length,
    hits: hits.slice(0, limit),
    sessions: cards,
    note: query
      ? '摘要仅供检索。需要某段全文时 read_app_history(sessionId, offset)。只查当前应用。'
      : '未给 query：列出本应用会话 + 当前对话最近用户句。需要某段全文时 read_app_history。',
  }
}

export function readAppHistory(input: {
  appId: string
  sessionId?: string
  live: AppHistoryRow[]
  sessions: HarnessChatSession[]
  offset?: number
  limit?: number
}): {
  appId: string
  sessionId: string
  title: string
  source: 'live' | 'archived'
  total: number
  offset: number
  messages: Array<{ index: number; role: string; content: string }>
} {
  const appId = input.appId.trim()
  if (!appId) {
    throw new Error('缺少当前应用')
  }
  const sessionId = (input.sessionId || APP_HISTORY_LIVE_ID).trim() || APP_HISTORY_LIVE_ID
  const offset =
    typeof input.offset === 'number' && input.offset > 0
      ? Math.floor(input.offset)
      : 0
  const limit =
    typeof input.limit === 'number' && input.limit > 0
      ? Math.min(40, Math.floor(input.limit))
      : APP_HISTORY_READ_DEFAULT

  if (sessionId === APP_HISTORY_LIVE_ID) {
    const rows = searchableRows(input.live)
    const slice = rows.slice(offset, offset + limit)
    return {
      appId,
      sessionId: APP_HISTORY_LIVE_ID,
      title: '当前对话',
      source: 'live',
      total: rows.length,
      offset,
      messages: slice.map((row, i) => ({
        index: offset + i,
        role: row.role,
        content: clipBody(row.content),
      })),
    }
  }

  const session = filterSessionsForApp(input.sessions, appId).find(
    (s) => s.id === sessionId,
  )
  if (!session) {
    throw new Error(`会话不存在或不属于当前应用：${sessionId}`)
  }
  const rows = rowsFromSession(session)
  const slice = rows.slice(offset, offset + limit)
  return {
    appId,
    sessionId: session.id,
    title: sessionTitle(session),
    source: 'archived',
    total: rows.length,
    offset,
    messages: slice.map((row, i) => ({
      index: offset + i,
      role: row.role,
      content: clipBody(row.content),
    })),
  }
}
