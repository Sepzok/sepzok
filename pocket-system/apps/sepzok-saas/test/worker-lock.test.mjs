import assert from 'node:assert/strict'
import { existsSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { after, describe, it } from 'node:test'
import {
  createService,
  startService,
  stopService,
} from '../lib/supervisor.mjs'
import { workerLockPath } from '../lib/workerLock.mjs'

const workerPath = join(
  fileURLToPath(new URL('.', import.meta.url)),
  '../lib/worker.mjs',
)

const roots = []

function tempDir(prefix) {
  const dir = mkdtempSync(join(tmpdir(), prefix))
  roots.push(dir)
  return dir
}

after(() => {
  for (const d of roots) {
    try {
      rmSync(d, { recursive: true, force: true })
    } catch {
      /* */
    }
  }
})

/**
 * @param {string} data
 * @param {Record<string, string>} [extraEnv]
 */
function spawnWorker(data, extraEnv = {}) {
  return spawn(process.execPath, [workerPath], {
    env: {
      ...process.env,
      SEPZOK_SAAS_DATA: data,
      SEPZOK_SAAS_HTTPS_ORIGIN: 'https://lock.example',
      SEPZOK_SAAS_NAME: 'lock',
      ...extraEnv,
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  })
}

/**
 * @param {import('node:child_process').ChildProcess} child
 */
async function waitReady(child) {
  let ready
  await new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('ready timeout')), 15_000)
    let stderr = ''
    child.stdout?.on('data', (chunk) => {
      const line = String(chunk)
      if (line.includes('READY ')) {
        ready = JSON.parse(line.split('READY ')[1])
        clearTimeout(t)
        resolve(undefined)
      }
    })
    child.stderr?.on('data', (d) => {
      stderr += String(d)
    })
    child.on('exit', (code) => {
      if (!ready) {
        clearTimeout(t)
        reject(new Error(`worker exit ${code}: ${stderr.slice(-400)}`))
      }
    })
  })
  return ready
}

/**
 * @param {string} data
 */
async function waitLockGone(data, ms = 5000) {
  const lock = workerLockPath(data)
  const deadline = Date.now() + ms
  while (Date.now() < deadline) {
    if (!existsSync(lock)) return
    await new Promise((r) => setTimeout(r, 50))
  }
  // Stale dead-pid lock is OK for next acquire; only fail if still held by live child.
}

describe('sepzok-saas worker exclusive lock', () => {
  it('second worker on same dataRoot exits; first keeps serving', async () => {
    const data = tempDir('saas-lock-')
    const first = spawnWorker(data)
    const ready = await waitReady(first)
    assert.ok(ready.replica_port > 0)

    const second = spawnWorker(data)
    let err = ''
    second.stderr?.on('data', (d) => {
      err += String(d)
    })
    const code = await new Promise((resolve) => {
      second.on('exit', (c) => resolve(c))
      setTimeout(() => {
        second.kill('SIGTERM')
        resolve(null)
      }, 8000)
    })
    assert.equal(code, 1)
    assert.match(err, /已有工作进程|worker\.lock/)

    const v1 = await fetch(`http://127.0.0.1:${ready.replica_port}/v1`)
    assert.equal(v1.ok, true)

    first.kill('SIGTERM')
    await waitLockGone(data)
  })

  it('startService adopts orphan worker holding the lock', async () => {
    const home = tempDir('saas-sup-lock-')
    const desk = tempDir('desk-lock-')
    const env = { SEPZOK_SAAS_HOME: home, SEPZOK_DATA_DIR: desk }
    const row = createService({
      name: 'orphan-adopt',
      httpsOrigin: 'https://orphan-adopt.example',
      env,
      home: tmpdir(),
    })

    const orphan = spawnWorker(row.dataRoot, {
      SEPZOK_SAAS_HTTPS_ORIGIN: 'https://orphan-adopt.example',
      SEPZOK_SAAS_NAME: 'orphan-adopt',
    })
    const ready = await waitReady(orphan)
    assert.ok(ready.control_port > 0)

    const started = await startService({
      name: 'orphan-adopt',
      env,
      home: tmpdir(),
    })
    assert.equal(started.reused, true)
    assert.equal(started.pid, orphan.pid)
    assert.equal(started.replicaPort, ready.replica_port)
    assert.equal(started.controlPort, ready.control_port)

    await stopService({ name: 'orphan-adopt', env, home: tmpdir() })
    await waitLockGone(row.dataRoot)
  })
})
