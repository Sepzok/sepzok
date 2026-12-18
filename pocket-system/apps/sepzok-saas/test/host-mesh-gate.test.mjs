import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { describe, it } from 'node:test'
import { capabilityVerdict, hostMeshCircleVerdict } from '../lib/hostMeshGate.mjs'

const VECTOR_DIGEST =
  'f0f09856bb584ae7e14a0e33f9030516a6302f163840911afcc637cda1423c51'

const vectors = JSON.parse(
  readFileSync(
    fileURLToPath(
      new URL(
        '../../../plugins/node-mesh/web/capabilityKernel/conformance-vectors-v2.json',
        import.meta.url,
      ),
    ),
    'utf8',
  ),
)

const workerPath = join(
  fileURLToPath(new URL('.', import.meta.url)),
  '../lib/worker.mjs',
)

function startWorker() {
  const data = mkdtempSync(join(tmpdir(), 'saas-mesh-'))
  const child = spawn(process.execPath, [workerPath], {
    env: {
      ...process.env,
      SEPZOK_SAAS_DATA: data,
      SEPZOK_SAAS_HTTPS_ORIGIN: 'https://node.example.test',
      SEPZOK_SAAS_NAME: 'mesh',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('ready timeout')), 15_000)
    let ready
    child.stdout.on('data', (chunk) => {
      const line = String(chunk)
      if (!line.includes('READY ')) return
      ready = JSON.parse(line.split('READY ')[1])
      clearTimeout(t)
      resolve({
        port: ready.replica_port,
        ownerToken: ready.owner_token,
        stop() {
          child.kill('SIGTERM')
          rmSync(data, { recursive: true, force: true })
        },
      })
    })
    child.on('exit', (code) => {
      if (!ready) reject(new Error(`worker exit ${code}`))
    })
  })
}

describe('host mesh circle gate', () => {
  it('runs every conformance vector v2', () => {
    assert.equal(VECTOR_DIGEST.length, 64)
    for (const row of vectors.cases) {
      assert.equal(capabilityVerdict(row.row, row.ctx), row.expect, row.id)
    }
  })

  it('circle wrapper still denies a non-peer', () => {
    assert.equal(hostMeshCircleVerdict({ role: 'none', inMineCircle: false }), 'unauthorized')
    assert.equal(hostMeshCircleVerdict({ role: 'owner', inMineCircle: true }), 'forbidden')
    assert.equal(hostMeshCircleVerdict({ role: 'peer', inMineCircle: true }), 'allow')
  })

  it('paired token is forbidden until the origin is in the mine circle', async () => {
    const worker = await startWorker()
    const initiator = createServer((req, res) => {
      res.writeHead(200, { 'content-type': 'application/json' })
      res.end('{"ok":true}')
    })
    await new Promise((resolve) => initiator.listen(0, '127.0.0.1', resolve))
    const initPort = initiator.address().port
    const origin = `http://127.0.0.1:${initPort}`
    try {
      const pairRes = await fetch(
        `http://127.0.0.1:${worker.port}/v1/replica/pairs`,
        {
          method: 'POST',
          headers: {
            authorization: `Bearer ${worker.ownerToken}`,
            'content-type': 'application/json',
          },
          body: JSON.stringify({ peer_origin: origin }),
        },
      )
      assert.equal(pairRes.status, 201)
      const token = (await pairRes.json()).token
      const denied = await fetch(
        `http://127.0.0.1:${worker.port}/v1/replica/host-rpc`,
        {
          method: 'POST',
          headers: {
            authorization: `Bearer ${token}`,
            'content-type': 'application/json',
          },
          body: JSON.stringify({ slot: 'no.such', method: 'ping', body: {} }),
        },
      )
      assert.equal(denied.status, 403)
      const ownerHit = await fetch(
        `http://127.0.0.1:${worker.port}/v1/replica/host-rpc`,
        {
          method: 'POST',
          headers: {
            authorization: `Bearer ${worker.ownerToken}`,
            'content-type': 'application/json',
          },
          body: JSON.stringify({ slot: 'no.such', method: 'ping', body: {} }),
        },
      )
      assert.equal(ownerHit.status, 403)
      const claim = await fetch(
        `http://127.0.0.1:${worker.port}/v1/replica/mine-claims`,
        {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            claim_id: 'claim-mesh-1',
            from_origin: origin,
            from_device_id: 'phone-mesh',
            from_display_name: '手机',
            from_anonymous_id: 'anon-mesh',
            name_for_target: '节点',
          }),
        },
      )
      assert.equal(claim.status, 201)
      const allowed = await fetch(
        `http://127.0.0.1:${worker.port}/v1/replica/host-rpc`,
        {
          method: 'POST',
          headers: {
            authorization: `Bearer ${token}`,
            'content-type': 'application/json',
          },
          body: JSON.stringify({ slot: 'no.such', method: 'ping', body: {} }),
        },
      )
      assert.equal(allowed.status, 404)
    } finally {
      initiator.close()
      worker.stop()
    }
  })
})
