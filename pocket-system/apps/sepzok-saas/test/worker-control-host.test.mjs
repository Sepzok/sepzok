import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { request as httpRequest } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { after, describe, it } from 'node:test'

const workerPath = fileURLToPath(new URL('../lib/worker.mjs', import.meta.url))
const roots = []

function tempDir() {
  const dir = mkdtempSync(join(tmpdir(), 'saas-control-host-'))
  roots.push(dir)
  return dir
}

after(() => {
  for (const dir of roots) rmSync(dir, { recursive: true, force: true })
})

function rawGet(port, headers, path) {
  return new Promise((resolve, reject) => {
    const req = httpRequest(
      { host: '127.0.0.1', port, path, method: 'GET', headers },
      (res) => {
        res.resume()
        res.on('end', () => resolve(res.statusCode))
      },
    )
    req.on('error', reject)
    req.end()
  })
}

describe('sepzok-saas control host', () => {
  it('rejects a foreign Host and still serves loopback', async () => {
    const data = tempDir()
    const child = spawn(process.execPath, [workerPath], {
      env: {
        ...process.env,
        SEPZOK_SAAS_DATA: data,
        SEPZOK_SAAS_HTTPS_ORIGIN: 'https://control-host.example',
        SEPZOK_SAAS_NAME: 'control-host',
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    })
    let stderr = ''
    child.stderr?.on('data', (chunk) => {
      stderr += String(chunk)
    })
    try {
      const ready = await new Promise((resolve, reject) => {
        const timer = setTimeout(() => {
          reject(new Error(`ready timeout ${stderr.slice(-400)}`))
        }, 15_000)
        child.stdout?.on('data', (chunk) => {
          const line = String(chunk)
          const mark = line.indexOf('READY ')
          if (mark === -1) return
          clearTimeout(timer)
          resolve(JSON.parse(line.slice(mark + 'READY '.length)))
        })
        child.once('exit', (code) => {
          clearTimeout(timer)
          reject(new Error(`worker exit ${code}: ${stderr.slice(-400)}`))
        })
      })
      const port = ready.control_port
      assert.ok(port > 0)

      assert.equal(await rawGet(port, { Host: 'evil.example' }, '/control/health'), 403)
      assert.equal(await rawGet(port, { Host: `localhost:${port}` }, '/control/health'), 200)
      const status = await fetch(`http://127.0.0.1:${port}/control/status`)
      assert.equal(status.status, 200)
    } finally {
      if (child.exitCode == null && child.signalCode == null) {
        child.kill('SIGTERM')
        await new Promise((resolve) => child.once('exit', resolve))
      }
    }
  })
})
