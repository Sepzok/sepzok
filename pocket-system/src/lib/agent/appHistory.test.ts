import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import type { HarnessChatSession } from '../harness/types.ts'
import {
  APP_HISTORY_LIVE_ID,
  filterSessionsForApp,
  readAppHistory,
  searchAppHistory,
} from './appHistory.ts'

function session(
  partial: Pick<HarnessChatSession, 'id' | 'appId'> &
    Partial<HarnessChatSession>,
): HarnessChatSession {
  return {
    source: 'studio',
    title: partial.title || partial.id,
    messages: partial.messages || [],
    status: 'archived',
    createdAt: 1,
    updatedAt: partial.updatedAt || 1,
    analyzedThrough: 0,
    ...partial,
  }
}

describe('searchAppHistory', () => {
  const live = [
    { role: 'user', content: '给笔记打色标再一键重排', kind: 'chat' },
    { role: 'assistant', content: '先列文件', kind: 'chat' },
    { role: 'user', content: '色标用红黄绿', kind: 'chat' },
  ]
  const mine = session({
    id: 'sess-a',
    appId: 'app-1',
    title: '第一轮',
    messages: [
      { role: 'user', content: '先做浅色笔记首页' },
      { role: 'assistant', content: '已搭骨架' },
    ],
  })
  const other = session({
    id: 'sess-b',
    appId: 'app-other',
    title: '别人的应用',
    messages: [{ role: 'user', content: '给笔记打色标再一键重排' }],
  })

  it('finds live and archived rows for the current app only', () => {
    const out = searchAppHistory({
      appId: 'app-1',
      query: '笔记',
      live,
      sessions: [mine, other],
    })
    assert.equal(out.appId, 'app-1')
    assert.ok(out.hits.some((h) => h.sessionId === APP_HISTORY_LIVE_ID))
    assert.ok(out.hits.some((h) => h.sessionId === 'sess-a'))
    assert.equal(
      out.hits.some((h) => h.sessionId === 'sess-b'),
      false,
    )
    assert.ok(out.hits.some((h) => h.snippet.includes('给笔记打色标再一键重排')))
    assert.ok(out.hits.some((h) => h.snippet.includes('浅色笔记')))
    assert.equal(
      filterSessionsForApp([mine, other], 'app-1').map((s) => s.id).join(),
      'sess-a',
    )
  })

  it('lists recent live user lines when query is empty', () => {
    const out = searchAppHistory({
      appId: 'app-1',
      live,
      sessions: [mine],
    })
    assert.ok(out.sessions.some((s) => s.sessionId === APP_HISTORY_LIVE_ID))
    assert.ok(out.sessions.some((s) => s.sessionId === 'sess-a'))
    assert.ok(out.hits.every((h) => h.role === 'user' && h.source === 'live'))
    assert.ok(out.hits.some((h) => h.snippet.includes('色标用红黄绿')))
  })

  it('throws without a current app id', () => {
    assert.throws(
      () => searchAppHistory({ appId: '  ', live, sessions: [] }),
      /缺少当前应用/,
    )
  })
})

describe('readAppHistory', () => {
  it('reads a slice of the live transcript', () => {
    const out = readAppHistory({
      appId: 'app-1',
      live: [
        { role: 'user', content: '第一句' },
        { role: 'assistant', content: '答' },
        { role: 'user', content: '第二句' },
      ],
      sessions: [],
      offset: 1,
      limit: 2,
    })
    assert.equal(out.source, 'live')
    assert.equal(out.total, 3)
    assert.deepEqual(
      out.messages.map((m) => m.content),
      ['答', '第二句'],
    )
  })

  it('reads an archived session and rejects another app', () => {
    const mine = session({
      id: 'sess-a',
      appId: 'app-1',
      messages: [
        { role: 'user', content: '归档需求：色标笔记' },
        { role: 'assistant', content: '已记下' },
      ],
    })
    const other = session({
      id: 'sess-secret',
      appId: 'app-other',
      messages: [{ role: 'user', content: '不该被读到' }],
    })
    const ok = readAppHistory({
      appId: 'app-1',
      sessionId: 'sess-a',
      live: [],
      sessions: [mine, other],
    })
    assert.equal(ok.source, 'archived')
    assert.match(ok.messages[0]?.content || '', /归档需求：色标笔记/)
    assert.throws(
      () =>
        readAppHistory({
          appId: 'app-1',
          sessionId: 'sess-secret',
          live: [],
          sessions: [mine, other],
        }),
      /不属于当前应用/,
    )
  })

  it('prefers transcript over compact messages', () => {
    const sess = session({
      id: 'sess-t',
      appId: 'app-1',
      messages: [{ role: 'user', content: '压缩过的短句' }],
      transcript: [
        { role: 'user', content: '完整归档：给笔记打色标再一键重排', kind: 'chat' },
        { role: 'system', content: '状态', kind: 'status' },
      ],
    })
    const out = readAppHistory({
      appId: 'app-1',
      sessionId: 'sess-t',
      live: [],
      sessions: [sess],
    })
    assert.equal(out.total, 1)
    assert.match(out.messages[0]?.content || '', /完整归档：给笔记打色标/)
    assert.doesNotMatch(out.messages[0]?.content || '', /压缩过的短句/)
  })
})
