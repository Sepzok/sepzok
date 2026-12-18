/**
 * Headless hosted worker: auto-accept mine-claims + durable storage sync.
 */
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { mkdtempSync, rmSync, readFileSync, existsSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { describe, it } from 'node:test'

const workerPath = join(
  fileURLToPath(new URL('.', import.meta.url)),
  '../lib/worker.mjs',
)

async function startWorker(env) {
  const data = mkdtempSync(join(tmpdir(), 'saas-share-'))
  const child = spawn(process.execPath, [workerPath], {
    env: {
      ...process.env,
      SEPZOK_SAAS_DATA: data,
      SEPZOK_SAAS_HTTPS_ORIGIN: 'https://node.example.test',
      SEPZOK_SAAS_NAME: 'share',
      ...env,
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  let ready
  await new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('ready timeout')), 15_000)
    child.stdout.on('data', (chunk) => {
      const line = String(chunk)
      if (line.includes('READY ')) {
        ready = JSON.parse(line.split('READY ')[1])
        clearTimeout(t)
        resolve()
      }
    })
    child.stderr.on('data', () => {})
    child.on('exit', (code) => {
      if (!ready) reject(new Error(`worker exit ${code}`))
    })
  })
  return {
    port: ready.replica_port,
    controlPort: ready.control_port,
    ownerToken: ready.owner_token,
    data,
    stop() {
      child.kill('SIGTERM')
      rmSync(data, { recursive: true, force: true })
    },
  }
}

describe('worker mine share (auto-accept + storage)', () => {
  it('advertise loopback uses reachable wire_origin', async () => {
    const worker = await startWorker({ SEPZOK_SAAS_ADVERTISE_LOOPBACK: '1' })
    try {
      const status = await (
        await fetch(`http://127.0.0.1:${worker.controlPort}/control/status`)
      ).json()
      assert.equal(status.wire_origin, `http://127.0.0.1:${worker.port}`)
      assert.match(String(status.https_origin || ''), /^https:\/\//)
    } finally {
      worker.stop()
    }
  })

  it('auto-accepts mine-claim back to initiator', async () => {
    /** @type {import('node:http').IncomingMessage[]} */
    const accepts = []
    const initiator = createServer(async (req, res) => {
      const url = new URL(req.url || '/', 'http://127.0.0.1')
      if (
        req.method === 'POST' &&
        /^\/v1\/replica\/mine-claims\/[^/]+\/accept$/.test(url.pathname)
      ) {
        accepts.push(req)
        const chunks = []
        for await (const c of req) chunks.push(c)
        const body = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}')
        assert.equal(body.from_origin, 'https://node.example.test')
        res.writeHead(200, { 'content-type': 'application/json' })
        res.end(JSON.stringify({ ok: true }))
        return
      }
      res.writeHead(404)
      res.end('{}')
    })
    await new Promise((r) => initiator.listen(0, '127.0.0.1', r))
    const initPort = /** @type {import('node:net').AddressInfo} */ (
      initiator.address()
    ).port
    const worker = await startWorker({})
    try {
      const claimId = 'c-auto-1'
      const res = await fetch(
        `http://127.0.0.1:${worker.port}/v1/replica/mine-claims`,
        {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            claim_id: claimId,
            from_origin: `http://127.0.0.1:${initPort}`,
            from_device_id: 'phone-1',
            from_display_name: '手机',
            from_anonymous_id: 'anon-phone',
            name_for_target: '托管',
          }),
        },
      )
      assert.equal(res.status, 201)
      const body = await res.json()
      assert.equal(body.auto_accept, true)
      assert.equal(accepts.length, 1)
      const status = await (
        await fetch(`http://127.0.0.1:${worker.controlPort}/control/status`)
      ).json()
      assert.equal(
        (status.incoming_mine_claims || []).some((c) => c.claim_id === claimId),
        false,
      )
    } finally {
      worker.stop()
      initiator.close()
    }
  })

  it('import + changes round-trip linked storage', async () => {
    const worker = await startWorker({})
    try {
      const pairRes = await fetch(
        `http://127.0.0.1:${worker.port}/v1/replica/pairs`,
        {
          method: 'POST',
          headers: {
            authorization: `Bearer ${worker.ownerToken}`,
            'content-type': 'application/json',
          },
          body: JSON.stringify({ peer_origin: 'http://127.0.0.1:9' }),
        },
      )
      assert.equal(pairRes.status, 201)
      const pair = await pairRes.json()
      const token = pair.token
      const updatedAt = new Date().toISOString()
      const imp = await fetch(
        `http://127.0.0.1:${worker.port}/v1/replica/import`,
        {
          method: 'POST',
          headers: {
            authorization: `Bearer ${token}`,
            'content-type': 'application/json',
          },
          body: JSON.stringify({
            storage: [
              {
                package_key: 'e2e.share.app',
                key: 'shareProbe',
                value: 'from-phone',
                updated_at: updatedAt,
                deleted_at: null,
                sync: 'linked',
              },
            ],
          }),
        },
      )
      assert.equal(imp.status, 200)
      const applied = await imp.json()
      assert.equal(applied.applied, 1)
      const disk = join(worker.data, 'replica-storage.json')
      assert.equal(existsSync(disk), true)
      const saved = JSON.parse(readFileSync(disk, 'utf8'))
      assert.equal(
        saved.rows.some(
          (r) =>
            r.package_key === 'e2e.share.app' &&
            r.key === 'shareProbe' &&
            r.value === 'from-phone',
        ),
        true,
      )
      const changes = await (
        await fetch(`http://127.0.0.1:${worker.port}/v1/replica/changes`, {
          headers: { authorization: `Bearer ${token}` },
        })
      ).json()
      const hit = (changes.data || []).find(
        (item) =>
          item.collection === 'storage' &&
          item.resource?.package_key === 'e2e.share.app' &&
          item.resource?.key === 'shareProbe',
      )
      assert.ok(hit)
      assert.equal(hit.resource.value, 'from-phone')
    } finally {
      worker.stop()
    }
  })
  async function pairToken(worker) {
    const pairRes = await fetch(
      `http://127.0.0.1:${worker.port}/v1/replica/pairs`,
      {
        method: 'POST',
        headers: {
          authorization: `Bearer ${worker.ownerToken}`,
          'content-type': 'application/json',
        },
        body: JSON.stringify({ peer_origin: 'http://127.0.0.1:9' }),
      },
    )
    assert.equal(pairRes.status, 201)
    return (await pairRes.json()).token
  }

  it('imports packages, lists them in catalog, exports them back', async () => {
    const worker = await startWorker({})
    try {
      const token = await pairToken(worker)
      const auth = { authorization: `Bearer ${token}` }
      const pack = {
        protocol: 'open-app',
        version: 1,
        package_key: 'e2e.share.pack',
        name: '分享测试',
        entry: 'index.html',
        files: { 'index.html': '<html>pack</html>' },
        updated_at: new Date().toISOString(),
      }
      const imp = await fetch(
        `http://127.0.0.1:${worker.port}/v1/replica/import`,
        {
          method: 'POST',
          headers: { ...auth, 'content-type': 'application/json' },
          body: JSON.stringify({ packages: [pack] }),
        },
      )
      assert.equal(imp.status, 200)
      assert.equal((await imp.json()).packages_applied, 1)

      const cat = await (
        await fetch(`http://127.0.0.1:${worker.port}/v1/replica/catalog`, {
          headers: auth,
        })
      ).json()
      assert.deepEqual(
        cat.data.map((r) => [r.package_key, r.name]),
        [['e2e.share.pack', '分享测试']],
      )
      const out = await fetch(
        `http://127.0.0.1:${worker.port}/v1/replica/packages/e2e.share.pack/export`,
        { headers: auth },
      )
      assert.equal(out.status, 200)
      assert.equal((await out.json()).files['index.html'], '<html>pack</html>')
      const disk = JSON.parse(
        readFileSync(join(worker.data, 'replica-packages.json'), 'utf8'),
      )
      assert.equal(disk.rows[0].package_key, 'e2e.share.pack')

      // A newer tombstone removes it from the catalog.
      await fetch(`http://127.0.0.1:${worker.port}/v1/replica/import`, {
        method: 'POST',
        headers: { ...auth, 'content-type': 'application/json' },
        body: JSON.stringify({
          packages: [
            {
              package_key: 'e2e.share.pack',
              updated_at: new Date(Date.now() + 1000).toISOString(),
              deleted_at: new Date(Date.now() + 1000).toISOString(),
            },
          ],
        }),
      })
      const after = await (
        await fetch(`http://127.0.0.1:${worker.port}/v1/replica/catalog`, {
          headers: auth,
        })
      ).json()
      assert.equal(after.data.length, 0)
    } finally {
      worker.stop()
    }
  })

  it('reports per-package import errors instead of silent success', async () => {
    const worker = await startWorker({})
    try {
      const token = await pairToken(worker)
      const res = await fetch(
        `http://127.0.0.1:${worker.port}/v1/replica/import`,
        {
          method: 'POST',
          headers: {
            authorization: `Bearer ${token}`,
            'content-type': 'application/json',
          },
          body: JSON.stringify({ packages: [{ name: 'no key' }] }),
        },
      )
      assert.equal(res.status, 400)
      const body = await res.json()
      assert.equal(body.errors[0].error, 'package_key required')
    } finally {
      worker.stop()
    }
  })

  it('mine-claim stays completable when the node cannot dial the phone', async () => {
    const worker = await startWorker({})
    try {
      const claimId = 'c-defer-1'
      const res = await fetch(
        `http://127.0.0.1:${worker.port}/v1/replica/mine-claims`,
        {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            claim_id: claimId,
            from_origin: 'http://127.0.0.1:1',
            from_device_id: 'phone-1',
            from_display_name: '手机',
            from_anonymous_id: 'anon-phone',
            name_for_target: '托管',
          }),
        },
      )
      assert.equal(res.status, 201)
      const body = await res.json()
      assert.equal(body.deferred, true)
      const decision = await (
        await fetch(
          `http://127.0.0.1:${worker.port}/v1/replica/mine-claims/${claimId}/decision`,
        )
      ).json()
      assert.equal(decision.status, 'accepted')
      assert.ok(decision.from_device_id)
      assert.ok(decision.from_origin)
      const unknown = await fetch(
        `http://127.0.0.1:${worker.port}/v1/replica/mine-claims/nope/decision`,
      )
      assert.equal(unknown.status, 404)
    } finally {
      worker.stop()
    }
  })

  it('a non-network accept failure is a visible error, not a silent 201', async () => {
    const initiator = createServer((req, res) => {
      res.writeHead(404, { 'content-type': 'application/json' })
      res.end(JSON.stringify({ error: 'mine claim expired or unknown' }))
    })
    await new Promise((r) => initiator.listen(0, '127.0.0.1', r))
    const initPort = /** @type {import('node:net').AddressInfo} */ (
      initiator.address()
    ).port
    const worker = await startWorker({})
    try {
      const res = await fetch(
        `http://127.0.0.1:${worker.port}/v1/replica/mine-claims`,
        {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            claim_id: 'c-bad-1',
            from_origin: `http://127.0.0.1:${initPort}`,
            from_device_id: 'phone-1',
          }),
        },
      )
      assert.equal(res.status, 502)
      assert.match((await res.json()).error, /expired/)
    } finally {
      worker.stop()
      initiator.close()
    }
  })

  it('refuses to silently move when the saved replica port is taken', async () => {
    const blocker = createServer()
    await new Promise((r) => blocker.listen(0, '127.0.0.1', r))
    const busy = /** @type {import('node:net').AddressInfo} */ (blocker.address()).port
    const data = mkdtempSync(join(tmpdir(), 'saas-busy-'))
    writeFileSync(
      join(data, 'replica-listen-port.json'),
      JSON.stringify({ replica_port: busy }),
    )
    const child = spawn(process.execPath, [workerPath], {
      env: {
        ...process.env,
        SEPZOK_SAAS_DATA: data,
        SEPZOK_SAAS_HTTPS_ORIGIN: 'https://busy.example',
        SEPZOK_SAAS_NAME: 'busy',
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    })
    let stderr = ''
    child.stderr.on('data', (d) => (stderr += String(d)))
    const code = await new Promise((resolve) => child.on('exit', resolve))
    try {
      assert.notEqual(code, 0)
      assert.match(stderr, new RegExp(`replica port ${busy} unavailable`))
    } finally {
      blocker.close()
      rmSync(data, { recursive: true, force: true })
    }
  })
})
