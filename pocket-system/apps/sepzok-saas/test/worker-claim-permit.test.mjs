/**
 * Bilateral ownerBind: worker redeems claim_permit when policy is on.
 */
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { after, describe, it } from 'node:test'

const workerPath = join(
  fileURLToPath(new URL('.', import.meta.url)),
  '../lib/worker.mjs',
)

async function startWorker(env) {
  const data = mkdtempSync(join(tmpdir(), 'saas-claim-'))
  const child = spawn(process.execPath, [workerPath], {
    env: {
      ...process.env,
      SEPZOK_SAAS_DATA: data,
      SEPZOK_SAAS_HTTPS_ORIGIN: 'https://node.example.test',
      SEPZOK_SAAS_NAME: 'claim',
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
    data,
    stop() {
      child.kill('SIGTERM')
      rmSync(data, { recursive: true, force: true })
    },
  }
}

function claimBody(extra = {}) {
  return {
    claim_id: `c-${Math.random().toString(16).slice(2)}`,
    from_origin: 'https://phone.example',
    from_device_id: 'phone-1',
    ...extra,
  }
}

describe('worker claim_permit vs ownerBind', () => {
  it('ownerBind off: claim without permit succeeds', async () => {
    let ownerBind = false
    const official = createServer(async (req, res) => {
      const url = new URL(req.url || '/', 'http://127.0.0.1')
      if (url.pathname === '/v1/mine-host/policy') {
        res.writeHead(200, { 'content-type': 'application/json' })
        res.end(JSON.stringify({ ownerBind }))
        return
      }
      res.writeHead(404)
      res.end('{}')
    })
    await new Promise((r) => official.listen(0, '127.0.0.1', r))
    const officialBase = `http://127.0.0.1:${official.address().port}`
    const worker = await startWorker({
      SEPZOK_OFFICIAL_API_BASE: officialBase,
    })
    try {
      const res = await fetch(
        `http://127.0.0.1:${worker.port}/v1/replica/mine-claims`,
        {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(claimBody()),
        },
      )
      assert.equal(res.status, 201)
    } finally {
      worker.stop()
      official.close()
    }
  })

  it('ownerBind on: rejects missing permit; accepts redeemable permit', async () => {
    const permits = new Map()
    let ownerBind = true
    const official = createServer(async (req, res) => {
      const url = new URL(req.url || '/', 'http://127.0.0.1')
      const chunks = []
      for await (const c of req) chunks.push(c)
      const raw = Buffer.concat(chunks).toString('utf8')
      const body = raw ? JSON.parse(raw) : {}
      if (url.pathname === '/v1/mine-host/policy') {
        res.writeHead(200, { 'content-type': 'application/json' })
        res.end(JSON.stringify({ ownerBind }))
        return
      }
      if (url.pathname === '/v1/mine-host/claim-permits/redeem') {
        if (!ownerBind) {
          res.writeHead(200, { 'content-type': 'application/json' })
          res.end(JSON.stringify({ ok: true, ownerBind: false }))
          return
        }
        const permit = String(body.permit || '')
        const row = permits.get(permit)
        if (
          !row ||
          row.apiBase !== String(body.apiBase || '').replace(/\/+$/, '')
        ) {
          res.writeHead(401, { 'content-type': 'application/json' })
          res.end(JSON.stringify({ error: 'claim_permit_rejected' }))
          return
        }
        permits.delete(permit)
        res.writeHead(200, { 'content-type': 'application/json' })
        res.end(JSON.stringify({ ok: true, ownerBind: true }))
        return
      }
      res.writeHead(404)
      res.end('{}')
    })
    await new Promise((r) => official.listen(0, '127.0.0.1', r))
    const officialBase = `http://127.0.0.1:${official.address().port}`
    const worker = await startWorker({
      SEPZOK_OFFICIAL_API_BASE: officialBase,
    })
    try {
      const denied = await fetch(
        `http://127.0.0.1:${worker.port}/v1/replica/mine-claims`,
        {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(claimBody()),
        },
      )
      const advertised = await fetch(`http://127.0.0.1:${worker.port}/v1`)
      assert.equal((await advertised.json()).capabilities.owner_bind, true)
      assert.equal(denied.status, 403)
      assert.equal((await denied.json()).error, 'claim_permit_required')

      permits.set('good-permit', {
        apiBase: 'https://node.example.test',
      })
      const ok = await fetch(
        `http://127.0.0.1:${worker.port}/v1/replica/mine-claims`,
        {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(claimBody({ claim_permit: 'good-permit' })),
        },
      )
      assert.equal(ok.status, 201)

      ownerBind = false
      const off = await fetch(
        `http://127.0.0.1:${worker.port}/v1/replica/mine-claims`,
        {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(claimBody()),
        },
      )
      assert.equal(off.status, 201)
    } finally {
      worker.stop()
      official.close()
    }
  })
})
