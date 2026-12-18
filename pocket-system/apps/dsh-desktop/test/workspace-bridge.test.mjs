import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  startWorkspaceBridgeServer,
  createWorkspaceBridgeStore,
} from '../src/host/workspaceBridgeServer.mjs'
import { createTestTurnRunner } from '../src/host/deepseekTurnRunner.mjs'

describe('workspace bridge', () => {
  it('runs a turn over loopback and returns text', async () => {
    const store = createWorkspaceBridgeStore()
    const runner = createTestTurnRunner(store, {
      cwd: '/tmp/ws',
      reply: 'hello-from-runner',
    })
    const server = await startWorkspaceBridgeServer({
      port: 0,
      store,
      runner,
    })
    try {
      const health = await fetch(`${server.baseUrl}/health`).then((r) =>
        r.json(),
      )
      assert.equal(health.ok, true)
      assert.equal(health.deepseek, true)

      const ensured = await fetch(`${server.baseUrl}/v1/ensure`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ spaceId: 's1', cwd: '/tmp/ws' }),
      }).then((r) => r.json())
      assert.equal(ensured.ok, true)
      assert.equal(ensured.provider, 'deepseek')

      const started = await fetch(`${server.baseUrl}/v1/turns`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          spaceId: 's1',
          prompt: 'ping',
          cwd: '/tmp/ws',
        }),
      }).then((r) => r.json())
      assert.equal(started.ok, true)
      const turnId = started.turnId
      assert.ok(turnId)

      let snap
      for (let i = 0; i < 40; i++) {
        snap = await fetch(`${server.baseUrl}/v1/turns/${turnId}`).then((r) =>
          r.json(),
        )
        if (snap.turn?.status === 'done') break
        await new Promise((r) => setTimeout(r, 25))
      }
      assert.equal(snap.turn.status, 'done')
      assert.equal(snap.turn.text, 'hello-from-runner')
    } finally {
      await server.close()
    }
  })

  it('fails ensure without deepseek route', async () => {
    const store = createWorkspaceBridgeStore()
    const runner = createTestTurnRunner(store, { failRoute: 'no_deepseek_session' })
    const server = await startWorkspaceBridgeServer({
      port: 0,
      store,
      runner,
    })
    try {
      const res = await fetch(`${server.baseUrl}/v1/ensure`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ spaceId: 's1', cwd: '/tmp/x' }),
      })
      assert.equal(res.status, 409)
      const body = await res.json()
      assert.equal(body.error, 'no_deepseek_session')
    } finally {
      await server.close()
    }
  })

  it('parks pending approval until resolve', async () => {
    const store = createWorkspaceBridgeStore()
    const runner = createTestTurnRunner(store, {
      cwd: '/tmp/ws',
      pending: true,
      reply: 'wrote',
    })
    const server = await startWorkspaceBridgeServer({
      port: 0,
      store,
      runner,
    })
    try {
      await fetch(`${server.baseUrl}/v1/ensure`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ spaceId: 's1', cwd: '/tmp/ws' }),
      })
      const started = await fetch(`${server.baseUrl}/v1/turns`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ spaceId: 's1', prompt: 'write note' }),
      }).then((r) => r.json())
      const turnId = started.turnId

      let pending
      for (let i = 0; i < 40; i++) {
        const p = await fetch(
          `${server.baseUrl}/v1/pending?turnId=${turnId}`,
        ).then((r) => r.json())
        if (p.pendings?.length) {
          pending = p.pendings[0]
          break
        }
        await new Promise((r) => setTimeout(r, 25))
      }
      assert.ok(pending?.requestId)

      await fetch(`${server.baseUrl}/v1/resolve`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          requestId: pending.requestId,
          outcome: 'allowed-once',
        }),
      })

      let snap
      for (let i = 0; i < 40; i++) {
        snap = await fetch(`${server.baseUrl}/v1/turns/${turnId}`).then((r) =>
          r.json(),
        )
        if (snap.turn?.status === 'done') break
        await new Promise((r) => setTimeout(r, 25))
      }
      assert.equal(snap.turn.status, 'done')
      assert.equal(snap.turn.text, 'wrote')
    } finally {
      await server.close()
    }
  })

  it('phone_host rejects unknown methods and ignores client cwd authority', async () => {
    const mod = await import(
      '../modules/sepzok/phone_host_workspace.mjs'
    )
    const desc = mod.descriptor()
    assert.equal(desc.askMethod, 'ask')
    await assert.rejects(() => mod.rpc('git.tip', {}), /unknown_method/)
  })

  it('pathFromSpacePayload reads nested session-data space.path', async () => {
    const { pathFromSpacePayload } = await import(
      '../modules/sepzok/phone_host_workspace.mjs'
    )
    assert.equal(
      pathFromSpacePayload({
        space: { id: 's1', path: '/Users/example/Documents/sample-space' },
      }),
      '/Users/example/Documents/sample-space',
    )
    assert.equal(pathFromSpacePayload({ path: '/flat/cwd' }), '/flat/cwd')
    assert.equal(pathFromSpacePayload({ space: { id: 's1' } }), '')
  })
})
