import assert from 'node:assert/strict'
import { mkdtemp, readFile, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { describe, it } from 'node:test'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import {
  startWorkspaceBridgeServer,
  createWorkspaceBridgeStore,
} from '../src/host/workspaceBridgeServer.mjs'
import { createTestTurnRunner } from '../src/host/deepseekTurnRunner.mjs'

const here = path.dirname(fileURLToPath(import.meta.url))

describe('workspace files and material', () => {
  it('writes a phone photo into the node directory and lists it', async () => {
    const cwd = await mkdtemp(path.join(tmpdir(), 'sepzok-ws-'))
    const store = createWorkspaceBridgeStore()
    const runner = createTestTurnRunner(store, {
      cwd,
      material: { purpose: '拍照' },
      reply: 'saved',
    })
    const server = await startWorkspaceBridgeServer({ port: 0, store, runner })
    try {
      await fetch(`${server.baseUrl}/v1/ensure`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ spaceId: 's1', cwd }),
      })
      const started = await fetch(`${server.baseUrl}/v1/turns`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ spaceId: 's1', prompt: '拍一张', cwd }),
      }).then((r) => r.json())
      const turnId = started.turnId
      let pending
      for (let i = 0; i < 40; i++) {
        pending = await fetch(
          `${server.baseUrl}/v1/pending?turnId=${encodeURIComponent(turnId)}`,
        ).then((r) => r.json())
        if (pending.pendings?.length) break
        await new Promise((r) => setTimeout(r, 20))
      }
      assert.equal(pending.pendings[0].kind, 'material')
      const requestId = pending.pendings[0].requestId
      const assigned = pending.pendings[0].pathname
      assert.match(assigned, /^material\/.+\.jpg$/)
      const posted = await fetch(`${server.baseUrl}/v1/material`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          spaceId: 's1',
          turnId,
          requestId,
          pathname: 'package.json',
          base64: Buffer.from('hello-node', 'utf8').toString('base64'),
        }),
      })
      assert.equal(posted.status, 200)
      const onDisk = await readFile(path.join(cwd, assigned), 'utf8')
      assert.equal(onDisk, 'hello-node')
      await assert.rejects(() => readFile(path.join(cwd, 'package.json'), 'utf8'))
      let files = []
      for (let i = 0; i < 40; i++) {
        const snap = await fetch(`${server.baseUrl}/v1/turns/${turnId}`).then((r) =>
          r.json(),
        )
        files = snap.files || []
        if (snap.turn?.status === 'done' && files.length) break
        await new Promise((r) => setTimeout(r, 20))
      }
      assert.deepEqual(files, [assigned])
      const asset = await fetch(
        `${server.baseUrl}/v1/asset?spaceId=s1&pathname=${encodeURIComponent(assigned)}`,
      ).then((r) => r.json())
      assert.equal(Buffer.from(asset.base64, 'base64').toString('utf8'), 'hello-node')
    } finally {
      await server.close()
    }
  })

  it('rejects a missing todo, a non-material approval, and a phone-chosen path', async () => {
    const cwd = await mkdtemp(path.join(tmpdir(), 'sepzok-ws-'))
    const store = createWorkspaceBridgeStore()
    const runner = createTestTurnRunner(store, {
      cwd,
      pending: true,
      pendingReason: 'write package.json',
    })
    const server = await startWorkspaceBridgeServer({ port: 0, store, runner })
    try {
      await fetch(`${server.baseUrl}/v1/ensure`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ spaceId: 's1', cwd }),
      })
      const started = await fetch(`${server.baseUrl}/v1/turns`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ spaceId: 's1', prompt: '改文件', cwd }),
      }).then((r) => r.json())
      let pending
      for (let i = 0; i < 40; i++) {
        pending = await fetch(
          `${server.baseUrl}/v1/pending?turnId=${encodeURIComponent(started.turnId)}`,
        ).then((r) => r.json())
        if (pending.pendings?.length) break
        await new Promise((r) => setTimeout(r, 20))
      }
      assert.equal(pending.pendings[0].kind, 'approval')
      const missing = await fetch(`${server.baseUrl}/v1/material`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          spaceId: 's1',
          base64: Buffer.from('x').toString('base64'),
        }),
      })
      assert.equal(missing.status, 400)
      const hijack = await fetch(`${server.baseUrl}/v1/material`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          spaceId: 's1',
          requestId: pending.pendings[0].requestId,
          pathname: 'package.json',
          base64: Buffer.from('overwrite').toString('base64'),
        }),
      })
      assert.equal(hijack.status, 409)
      const body = await hijack.json()
      assert.equal(body.error, 'not_material')
      await assert.rejects(() => readFile(path.join(cwd, 'package.json'), 'utf8'))
      const still = await fetch(
        `${server.baseUrl}/v1/pending?turnId=${encodeURIComponent(started.turnId)}`,
      ).then((r) => r.json())
      assert.equal(still.pendings.length, 1)
    } finally {
      await server.close()
    }
  })

  it('does not let an approval resolve stand in for a material file', async () => {
    const cwd = await mkdtemp(path.join(tmpdir(), 'sepzok-ws-'))
    const store = createWorkspaceBridgeStore()
    const runner = createTestTurnRunner(store, {
      cwd,
      material: { purpose: '拍照' },
      reply: 'saved',
    })
    const server = await startWorkspaceBridgeServer({ port: 0, store, runner })
    try {
      await fetch(`${server.baseUrl}/v1/ensure`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ spaceId: 's1', cwd }),
      })
      const started = await fetch(`${server.baseUrl}/v1/turns`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ spaceId: 's1', prompt: '拍一张', cwd }),
      }).then((r) => r.json())
      let pending
      for (let i = 0; i < 40; i++) {
        pending = await fetch(
          `${server.baseUrl}/v1/pending?turnId=${encodeURIComponent(started.turnId)}`,
        ).then((r) => r.json())
        if (pending.pendings?.length) break
        await new Promise((r) => setTimeout(r, 20))
      }
      const requestId = pending.pendings[0].requestId
      const forged = await fetch(`${server.baseUrl}/v1/resolve`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ requestId, outcome: 'allowed-once' }),
      })
      assert.equal(forged.status, 409)
      const body = await forged.json()
      assert.equal(body.error, 'material_file_required')
      const still = await fetch(
        `${server.baseUrl}/v1/pending?turnId=${encodeURIComponent(started.turnId)}`,
      ).then((r) => r.json())
      assert.equal(still.pendings.length, 1)
      const refused = await fetch(`${server.baseUrl}/v1/resolve`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ requestId, outcome: 'rejected' }),
      })
      assert.equal(refused.status, 200)
    } finally {
      await server.close()
    }
  })

  it('rejects a symlink that leaves the workspace and an unnoted file', async () => {
    const cwd = await mkdtemp(path.join(tmpdir(), 'sepzok-ws-'))
    const outside = await mkdtemp(path.join(tmpdir(), 'sepzok-out-'))
    await writeFile(path.join(outside, 'secret.txt'), 'hidden')
    await symlink(outside, path.join(cwd, 'leak'))
    await writeFile(path.join(cwd, 'local.txt'), 'inside')
    const store = createWorkspaceBridgeStore()
    const runner = createTestTurnRunner(store, { cwd, reply: 'ok' })
    const server = await startWorkspaceBridgeServer({ port: 0, store, runner })
    try {
      await fetch(`${server.baseUrl}/v1/ensure`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ spaceId: 's1', cwd }),
      })
      const leaked = await fetch(
        `${server.baseUrl}/v1/asset?spaceId=s1&pathname=${encodeURIComponent('leak/secret.txt')}`,
      )
      assert.equal(leaked.status, 403)
      const plain = await fetch(
        `${server.baseUrl}/v1/asset?spaceId=s1&pathname=${encodeURIComponent('local.txt')}`,
      )
      assert.equal(plain.status, 404)
      const body = await plain.json()
      assert.equal(body.error, 'file_not_noted')
    } finally {
      await server.close()
    }
  })

  it('rejects a path that leaves the workspace', async () => {
    const cwd = await mkdtemp(path.join(tmpdir(), 'sepzok-ws-'))
    const store = createWorkspaceBridgeStore()
    const runner = createTestTurnRunner(store, { cwd, reply: 'ok' })
    const server = await startWorkspaceBridgeServer({ port: 0, store, runner })
    try {
      await fetch(`${server.baseUrl}/v1/ensure`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ spaceId: 's1', cwd }),
      })
      const res = await fetch(
        `${server.baseUrl}/v1/asset?spaceId=s1&pathname=${encodeURIComponent('../secret.txt')}`,
      )
      assert.equal(res.status, 403)
      const body = await res.json()
      assert.equal(body.error, 'path_escapes_workspace')
    } finally {
      await server.close()
    }
  })

  it('node sources do not dial the phone', () => {
    const runner = readFileSync(
      path.join(here, '../src/host/deepseekTurnRunner.mjs'),
      'utf8',
    )
    const phone = readFileSync(
      path.join(here, '../modules/sepzok/phone_host_workspace.mjs'),
      'utf8',
    )
    assert.equal(/host-session|hostSession|nativeHostCapabilityRpc/.test(runner), false)
    assert.equal(/host-session|hostSession|nativeHostCapabilityRpc/.test(phone), false)
  })
})
