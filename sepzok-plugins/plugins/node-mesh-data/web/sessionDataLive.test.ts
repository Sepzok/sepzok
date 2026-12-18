/**
 * Live smoke against loopback dsh-session-data (127.0.0.1:4531).
 * Skips when the service is down so offline unit runs stay green.
 */
import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  executeSessionDataHttp,
  planSessionDataHttp,
  probeSessionDataHealth,
  SESSION_DATA_BASE,
} from './sessionDataVerb.ts'

const ACCEPT_SPACE_TITLE = '会话数据验收'
const CALLER_ID = 'live-session-data-test'
const CALLER_NAME = '会话数据验收应用'

async function findOrCreateAcceptSpace(): Promise<{ id: string; name: string }> {
  const list = await executeSessionDataHttp(
    planSessionDataHttp(
      'listSpaces',
      {},
      {
        spaceId: '',
        callerId: CALLER_ID,
        callerName: CALLER_NAME,
        allowWrite: false,
      },
    ),
  )
  assert.equal(list.ok, true, `listSpaces failed: ${JSON.stringify(list.body)}`)
  const spaces = Array.isArray(list.body.spaces) ? list.body.spaces : []
  for (const row of spaces) {
    if (!row || typeof row !== 'object') continue
    const r = row as Record<string, unknown>
    const title = String(r.title || r.name || '').trim()
    if (title === ACCEPT_SPACE_TITLE) {
      return { id: String(r.id), name: title }
    }
  }
  const created = await fetch(`${SESSION_DATA_BASE}/v1/spaces`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-user-id': 'admin',
      'x-user-name': 'admin',
    },
    body: JSON.stringify({ title: ACCEPT_SPACE_TITLE }),
  })
  const body = (await created.json()) as {
    space?: { id?: string; title?: string }
  }
  assert.ok(created.ok, `create space failed: ${JSON.stringify(body)}`)
  const id = String(body.space?.id || '').trim()
  assert.ok(id, 'created space missing id')
  return { id, name: ACCEPT_SPACE_TITLE }
}

async function ensureNoteModule(spaceId: string): Promise<void> {
  const res = await fetch(
    `${SESSION_DATA_BASE}/v1/modules/note/install`,
    {
      method: 'POST',
      headers: {
        'x-space-id': spaceId,
        'x-user-id': 'admin',
        'x-user-name': 'admin',
      },
    },
  )
  const body = (await res.json().catch(() => ({}))) as Record<string, unknown>
  assert.ok(res.ok, `install note failed: ${JSON.stringify(body)}`)
}

describe('sessionData live loopback', () => {
  it('open path: ensure identity, search, create note.note', async (t) => {
    const healthy = await probeSessionDataHealth()
    if (!healthy) {
      t.skip('dsh-session-data not healthy on 127.0.0.1:4531')
      return
    }
    const space = await findOrCreateAcceptSpace()
    await ensureNoteModule(space.id)

    const ensured = await executeSessionDataHttp(
      planSessionDataHttp(
        'ensureIdentity',
        {},
        {
          spaceId: space.id,
          callerId: CALLER_ID,
          callerName: CALLER_NAME,
          allowWrite: true,
        },
      ),
    )
    assert.equal(
      ensured.ok,
      true,
      `ensureIdentity failed: ${JSON.stringify(ensured.body)}`,
    )

    const noteName = `live-${Date.now().toString(36)}`
    const created = await executeSessionDataHttp(
      planSessionDataHttp(
        'create',
        { model: 'note.note', values: { name: noteName } },
        {
          spaceId: space.id,
          callerId: CALLER_ID,
          callerName: CALLER_NAME,
          allowWrite: true,
        },
      ),
    )
    assert.equal(
      created.ok,
      true,
      `create failed: ${JSON.stringify(created.body)}`,
    )
    assert.equal(created.status, 201)

    const searched = await executeSessionDataHttp(
      planSessionDataHttp(
        'search',
        {
          model: 'note.note',
          domain: [['name', '=', noteName]],
          limit: 20,
        },
        {
          spaceId: space.id,
          callerId: CALLER_ID,
          callerName: CALLER_NAME,
          allowWrite: true,
        },
      ),
    )
    assert.equal(
      searched.ok,
      true,
      `search failed: ${JSON.stringify(searched.body)}`,
    )
    const records = Array.isArray(searched.body.records)
      ? searched.body.records
      : []
    const hit = records.some((row) => {
      if (!row || typeof row !== 'object') return false
      const r = row as Record<string, unknown>
      return String(r.name || '') === noteName
    })
    assert.ok(hit, `created note ${noteName} missing from search`)
  })
})
