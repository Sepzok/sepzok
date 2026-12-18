import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { after, describe, it } from 'node:test'
import { PAIR_MAX } from '../lib/rateLimit.mjs'

const workerPath = join(
  fileURLToPath(new URL('.', import.meta.url)),
  '../lib/worker.mjs',
)

describe('sepzok-saas worker HTTP rate limit', () => {
  it('pair-offers 33rd new from_origin is 429 on live port', async () => {
    const data = mkdtempSync(join(tmpdir(), 'saas-worker-'))
    const child = spawn(process.execPath, [workerPath], {
      env: {
        ...process.env,
        SEPZOK_SAAS_DATA: data,
        SEPZOK_SAAS_HTTPS_ORIGIN: 'https://rate.example',
        SEPZOK_SAAS_NAME: 'rate',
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
    assert.notEqual(ready.replica_port, 8787)
    const port = ready.replica_port
    try {
      for (let i = 0; i < PAIR_MAX; i++) {
        const r = await fetch(`http://127.0.0.1:${port}/v1/replica/pair-offers`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            offer_id: `o${i}`,
            from_origin: `https://peer${i}.example`,
            pair_code: '123456',
            anonymous_id: `a${i}`,
          }),
        })
        assert.equal(r.status, 201, `i=${i}`)
      }
      const overflow = await fetch(`http://127.0.0.1:${port}/v1/replica/pair-offers`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          offer_id: 'overflow',
          from_origin: 'https://overflow.example',
          pair_code: '123456',
          anonymous_id: 'ax',
        }),
      })
      assert.equal(overflow.status, 429)

      // same origin again still ok
      const again = await fetch(`http://127.0.0.1:${port}/v1/replica/pair-offers`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          offer_id: 'o0b',
          from_origin: 'https://peer0.example',
          pair_code: '654321',
          anonymous_id: 'a0',
        }),
      })
      assert.equal(again.status, 201)
    } finally {
      child.kill('SIGTERM')
      rmSync(data, { recursive: true, force: true })
    }
  })

  it('missing env exits without binding', async () => {
    const child = spawn(process.execPath, [workerPath], {
      env: { ...process.env, SEPZOK_SAAS_DATA: '', SEPZOK_SAAS_HTTPS_ORIGIN: '' },
      stdio: ['ignore', 'pipe', 'pipe'],
    })
    const code = await new Promise((resolve) => child.on('exit', resolve))
    assert.notEqual(code, 0)
  })
})

after(() => {})
