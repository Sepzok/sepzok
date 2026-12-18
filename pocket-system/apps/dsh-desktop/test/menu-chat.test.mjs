import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  compactMenuGapIfDue,
  lastChatEventTime,
  MENU_IDLE_GAP_MS,
} from '../src/host/menuChatGap.mjs'
import { latestSessionId, pageChatEvents, HISTORY_PAGE_SIZE } from '../src/host/chatHistoryPage.mjs'
import {
  createMenuChatOwner,
  menuIdFromBindKey,
} from '../src/host/menuChatOwner.mjs'
import {
  startWorkspaceBridgeServer,
  createWorkspaceBridgeStore,
} from '../src/host/workspaceBridgeServer.mjs'
import { createTestTurnRunner } from '../src/host/deepseekTurnRunner.mjs'

describe('menu chat gap', () => {
  it('compacts only after the gap while idle, and keeps the original messages', async () => {
    const now = 1_700_000_000_000
    const events = [
      { message: { role: 'user', content: '旧的一句' }, at: now - MENU_IDLE_GAP_MS - 2000 },
      { message: { role: 'assistant', content: '旧的回答' }, at: now - MENU_IDLE_GAP_MS - 1 },
    ]
    const agent = { status: 'idle', session: { events: () => events } }
    const order = []
    const compacted = await compactMenuGapIfDue(agent, {
      now,
      compactNow: async () => {
        order.push('compact')
        events.push({ type: 'compaction/end', at: now })
      },
    })
    assert.equal(compacted, true)
    assert.deepEqual(order, ['compact'])
    assert.equal(events.filter((ev) => ev.message?.role === 'user').length, 1)
    assert.equal(lastChatEventTime(agent), now - MENU_IDLE_GAP_MS - 1)
    const running = await compactMenuGapIfDue(
      { status: 'running', session: { events: () => events } },
      { now, compactNow: async () => order.push('running') },
    )
    assert.equal(running, false)

    const recent = [
      { message: { role: 'user', content: '刚说的' }, at: now - 1000 },
    ]
    const skipped = await compactMenuGapIfDue(
      { status: 'idle', session: { events: () => recent } },
      { now, compactNow: async () => order.push('again') },
    )
    assert.equal(skipped, false)
    assert.deepEqual(order, ['compact'])

    await assert.rejects(
      compactMenuGapIfDue(agent, { now }),
      /menu_compact_unavailable/,
    )
  })
})

describe('menu chat history page', () => {
  it('keeps every original message and marks the gap and a session change', () => {
    const t0 = 1_700_000_000_000
    const events = [
      { sessionId: 'a', message: { role: 'user', content: '第一句' }, at: t0 },
      { sessionId: 'a', type: 'compaction/end', at: t0 + 10 },
      { sessionId: 'a', message: { role: 'assistant', content: '回答' }, at: t0 + 20 },
      {
        sessionId: 'a',
        message: { role: 'user', content: '隔了很久' },
        at: t0 + MENU_IDLE_GAP_MS + 50,
      },
      { sessionId: 'b', message: { role: 'user', content: '另一条' }, at: t0 + MENU_IDLE_GAP_MS + 80 },
    ]
    const page = pageChatEvents(events)
    assert.equal(page.messages.length, 4)
    assert.equal(page.messages[2].segmentStart, true)
    assert.equal(page.messages[3].segmentStart, true)
    assert.equal(page.nextBefore, null)
  })

  it('returns at most one page', () => {
    const events = []
    for (let i = 1; i <= HISTORY_PAGE_SIZE + 5; i++) {
      events.push({
        sessionId: 'a',
        message: { role: 'user', content: `第${i}句` },
        at: i * 1000,
      })
    }
    const page = pageChatEvents(events)
    assert.equal(page.messages.length, HISTORY_PAGE_SIZE)
    assert.equal(page.nextBefore, page.messages[0].createdAt)
    const older = pageChatEvents(events, { before: page.nextBefore })
    assert.equal(older.messages.length, 5)
    assert.equal(older.nextBefore, null)
  })
})

describe('menu chat owner', () => {
  it('two menus in one space resolve to different sessions', async () => {
    const calls = []
    const owner = createMenuChatOwner({
      dataBase: 'http://data.test',
      fetchImpl: async (url, init) => {
        calls.push({ url: String(url), method: init?.method || 'GET', body: init?.body })
        const path = new URL(String(url)).pathname
        if (path === '/v1/menus') {
          return json({
            menus: [
              { id: 'menu-docs', actionId: 'act.docs' },
              { id: 'menu-crm', actionId: 'act.crm' },
            ],
          })
        }
        if (path === '/v1/entry-placements' && (init?.method || 'GET') === 'GET') {
          return json({
            placements: [
              { kind: 'chat', ref: 'sess-docs', menuId: 'menu-docs' },
              { kind: 'chat', ref: 'sess-crm', menuId: 'menu-crm' },
            ],
          })
        }
        return json({ placement: {} })
      },
    })
    const docs = await owner.listSessionIds('space-1', 'sv:menu:act.docs')
    const crm = await owner.listSessionIds('space-1', 'sv:menu:act.crm')
    assert.deepEqual(docs, ['sess-docs'])
    assert.deepEqual(crm, ['sess-crm'])
    assert.equal(menuIdFromBindKey('sv:group:space-1:folder-9'), 'folder-9')
    assert.equal(calls.some((row) => String(row.body || '').includes('bindKey')), false)
  })
})

describe('phone workspace host', () => {
  it('posts the real space id and does not store the transcript', async () => {
    const prevBridge = process.env.SEPZOK_WORKSPACE_BRIDGE_URL
    const prevData = process.env.RECORD_STORE_URL
    process.env.SEPZOK_WORKSPACE_BRIDGE_URL = 'http://bridge.test'
    process.env.RECORD_STORE_URL = 'http://data.test'
    const calls = []
    const original = globalThis.fetch
    globalThis.fetch = async (url, init) => {
      const href = String(url)
      calls.push({ href, method: init?.method || 'GET', body: init?.body })
      if (href.includes('/v1/spaces/')) {
        return {
          ok: true,
          json: async () => ({ space: { path: '/data/space-1' } }),
          text: async () => '',
        }
      }
      return {
        ok: true,
        text: async () =>
          JSON.stringify({
            ok: true,
            sessionId: 'menu-sess-1',
            messages: [{ id: 'm1', role: 'user', content: '早先', createdAt: 10 }],
            nextBefore: null,
          }),
      }
    }
    try {
      const { rpc } = await import('../modules/sepzok/phone_host_workspace.mjs')
      const ensured = await rpc('ensure', {
        spaceId: 'space-1',
        bindKey: 'sv:menu:act.docs',
        cwd: '/forged',
      })
      assert.equal(ensured.spaceId, 'space-1')
      assert.equal(ensured.bindKey, 'sv:menu:act.docs')
      const ensureCall = calls.find((row) => row.href.endsWith('/v1/ensure'))
      const posted = JSON.parse(String(ensureCall.body))
      assert.equal(posted.spaceId, 'space-1')
      assert.equal(posted.bindKey, 'sv:menu:act.docs')
      assert.equal(posted.cwd, '/data/space-1')
      const page = await rpc('history', {
        spaceId: 'space-1',
        bindKey: 'sv:menu:act.docs',
      })
      assert.equal(page.messages.length, 1)
      assert.equal(
        calls.some((row) => String(row.body || '').includes('早先') && row.method !== 'GET'),
        false,
      )
    } finally {
      globalThis.fetch = original
      if (prevBridge == null) delete process.env.SEPZOK_WORKSPACE_BRIDGE_URL
      else process.env.SEPZOK_WORKSPACE_BRIDGE_URL = prevBridge
      if (prevData == null) delete process.env.RECORD_STORE_URL
      else process.env.RECORD_STORE_URL = prevData
    }
  })
})

describe('workspace bridge menu sessions', () => {
  it('two menus get different session ids and a gap send keeps the id', async () => {
    const store = createWorkspaceBridgeStore()
    const registered = []
    const events = {
      'menu-sess-1': [
        {
          message: { role: 'user', content: '早先' },
          at: Date.now() - MENU_IDLE_GAP_MS - 1000,
        },
      ],
    }
    const runner = createTestTurnRunner(store, {
      cwd: '/data/space',
      reply: '好',
      readSessionEvents: async (sessionId) =>
        (events[sessionId] || []).map((ev) => ({ ...ev, sessionId })),
    })
    const placements = {}
    const owner = {
      async listSessionIds(_spaceId, bindKey) {
        return placements[bindKey] ? [placements[bindKey]] : []
      },
      async register(_spaceId, bindKey, sessionId) {
        placements[bindKey] = sessionId
        registered.push(sessionId)
      },
    }
    const server = await startWorkspaceBridgeServer({
      port: 0,
      store,
      runner,
      owner,
    })
    try {
      const docs = await post(server.baseUrl, '/v1/ensure', {
        spaceId: 'space-1',
        bindKey: 'sv:menu:act.docs',
        cwd: '/data/space',
      })
      const crm = await post(server.baseUrl, '/v1/ensure', {
        spaceId: 'space-1',
        bindKey: 'sv:menu:act.crm',
        cwd: '/data/space',
      })
      assert.equal(docs.ok, true)
      assert.equal(crm.ok, true)
      assert.notEqual(docs.sessionId, crm.sessionId)
      assert.deepEqual(registered, [])

      const again = await post(server.baseUrl, '/v1/ensure', {
        spaceId: 'space-1',
        bindKey: 'sv:menu:act.docs',
        cwd: '/data/space',
      })
      assert.equal(again.sessionId, docs.sessionId)

      const started = await post(server.baseUrl, '/v1/turns', {
        spaceId: 'space-1',
        bindKey: 'sv:menu:act.docs',
        cwd: '/data/space',
        prompt: '继续',
      })
      assert.equal(started.sessionId, docs.sessionId)
      assert.deepEqual(registered, [docs.sessionId])

      const history = await fetch(
        `${server.baseUrl}/v1/history?spaceId=space-1&bindKey=${encodeURIComponent('sv:menu:act.docs')}`,
      ).then((res) => res.json())
      assert.equal(history.ok, true)
      assert.equal(history.messages.length, 1)
      assert.equal(history.messages[0].content, '早先')
      assert.ok(history.messages.length <= HISTORY_PAGE_SIZE)
    } finally {
      await server.close()
    }
  })

  it('uses the session whose last message is newest, including an earlier placement', async () => {
    const store = createWorkspaceBridgeStore()
    const now = Date.now()
    const events = {
      quiet: [{ message: { role: 'user', content: '较新' }, at: now - 1000 }],
      busy: [
        { message: { role: 'user', content: '较旧' }, at: now - MENU_IDLE_GAP_MS - 5000 },
      ],
    }
    const runner = createTestTurnRunner(store, {
      cwd: '/data/space',
      reply: '好',
      readSessionEvents: async (sessionId) =>
        (events[sessionId] || []).map((ev) => ({ ...ev, sessionId })),
    })
    const owner = {
      async listSessionIds() {
        return ['quiet', 'busy']
      },
      async register() {},
    }
    const server = await startWorkspaceBridgeServer({ port: 0, store, runner, owner })
    try {
      const ensured = await post(server.baseUrl, '/v1/ensure', {
        spaceId: 'space-1',
        bindKey: 'sv:menu:act.docs',
        cwd: '/data/space',
      })
      assert.equal(ensured.sessionId, 'quiet')
      assert.equal(
        latestSessionId(['quiet', 'busy'], events),
        'quiet',
      )
      const history = await fetch(
        `${server.baseUrl}/v1/history?spaceId=space-1&bindKey=${encodeURIComponent('sv:menu:act.docs')}`,
      ).then((res) => res.json())
      assert.equal(history.sessionId, 'quiet')
      assert.deepEqual(
        history.messages.map((row) => row.content),
        ['较旧', '较新'],
      )
      assert.ok(history.messages.length <= HISTORY_PAGE_SIZE)
    } finally {
      await server.close()
    }
  })
})

/**
 * @param {unknown} body
 */
function json(body) {
  return {
    ok: true,
    text: async () => JSON.stringify(body),
  }
}

/**
 * @param {string} base
 * @param {string} path
 * @param {Record<string, unknown>} body
 */
async function post(base, path, body) {
  const res = await fetch(`${base}${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  })
  return res.json()
}
