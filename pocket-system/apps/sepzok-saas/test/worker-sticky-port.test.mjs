import assert from 'node:assert/strict'
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { describe, it } from 'node:test'

const workerPath = join(
  fileURLToPath(new URL('.', import.meta.url)),
  '../lib/worker.mjs',
)

async function startWorker(data) {
  const child = spawn(process.execPath, [workerPath], {
    env: {
      ...process.env,
      SEPZOK_SAAS_DATA: data,
      SEPZOK_SAAS_HTTPS_ORIGIN: 'https://sticky.example',
      SEPZOK_SAAS_NAME: 'sticky',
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
  return { child, ready }
}

describe('sepzok-saas worker sticky replica port', () => {
  it('reuses replica-listen-port.json after restart (ready file deleted)', async () => {
    const data = mkdtempSync(join(tmpdir(), 'saas-sticky-'))
    let first
    try {
      first = await startWorker(data)
      const port1 = first.ready.replica_port
      assert.ok(port1 > 0)
      const sticky = JSON.parse(
        readFileSync(join(data, 'replica-listen-port.json'), 'utf8'),
      )
      assert.equal(sticky.replica_port, port1)
      first.child.kill('SIGTERM')
      const lockPath = join(data, 'worker.lock')
      const lockDeadline = Date.now() + 5000
      while (Date.now() < lockDeadline && existsSync(lockPath)) {
        await new Promise((r) => setTimeout(r, 50))
      }

      const second = await startWorker(data)
      try {
        assert.equal(second.ready.replica_port, port1)
      } finally {
        second.child.kill('SIGTERM')
      }
    } finally {
      try {
        first?.child.kill('SIGTERM')
      } catch {
        /* */
      }
      rmSync(data, { recursive: true, force: true })
    }
  })
})
