import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { spawn } from 'node:child_process'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import net from 'node:net'

const root = path.dirname(path.dirname(path.dirname(fileURLToPath(import.meta.url))))

function getFreePort() {
  return new Promise<number>((resolve, reject) => {
    const s = net.createServer()
    s.listen(0, '127.0.0.1', () => {
      const p = (s.address() as { port: number }).port
      s.close(() => resolve(p))
    })
    s.on('error', reject)
  })
}

describe('macos-shell HTTP replica', () => {
  it('second default-port instance exits with lock / EADDRINUSE', async () => {
    const spawnDefault = () =>
      spawn(
        process.execPath,
        [
          '--import',
          path.join(root, 'scripts/register-ts-resolve.mjs'),
          '--experimental-strip-types',
          path.join(root, 'apps/macos-shell/server.ts'),
        ],
        {
          cwd: root,
          env: {
            ...process.env,
            PORT: '8791',
            OWNER_TOKEN: 'tok-lock-a',
          },
          stdio: ['ignore', 'pipe', 'pipe'],
        },
      )
    const first = spawnDefault()
    const base = 'http://127.0.0.1:8791'
    const deadline = Date.now() + 15000
    let ready = false
    while (Date.now() < deadline) {
      try {
        if ((await fetch(base)).ok) {
          ready = true
          break
        }
      } catch {
        await new Promise((r) => setTimeout(r, 100))
      }
    }
    if (!ready) {
      first.kill('SIGTERM')
      throw new Error('first macos-shell on 8791 start timeout')
    }
    try {
      const second = spawnDefault()
      let err = ''
      second.stderr?.on('data', (d) => {
        err += d.toString()
      })
      const code = await new Promise<number | null>((resolve) => {
        second.on('exit', (c) => resolve(c))
        setTimeout(() => {
          second.kill('SIGTERM')
          resolve(null)
        }, 8000)
      })
      assert.equal(code, 1)
      assert.match(err, /already claimed|already in use/)
    } finally {
      first.kill('SIGTERM')
      await new Promise((r) => setTimeout(r, 300))
    }
  })

  it('rejects non-loopback bind with default host-token', async () => {
    const free = await getFreePort()
    const child = spawn(
      process.execPath,
      [
        '--import',
        path.join(root, 'scripts/register-ts-resolve.mjs'),
        '--experimental-strip-types',
        path.join(root, 'apps/macos-shell/server.ts'),
      ],
      {
        cwd: root,
        env: {
          ...process.env,
          PORT: String(free),
          HOST: '0.0.0.0',
          OWNER_TOKEN: 'host-token',
        },
        stdio: ['ignore', 'pipe', 'pipe'],
      },
    )
    let err = ''
    child.stderr?.on('data', (d) => {
      err += d.toString()
    })
    const code = await new Promise<number | null>((resolve) => {
      child.on('exit', (c) => resolve(c))
      setTimeout(() => {
        child.kill('SIGTERM')
        resolve(null)
      }, 5000)
    })
    assert.equal(code, 1)
    assert.match(err, /OWNER_TOKEN/)
  })

  it('home is run+store only; replica routes are not mounted', async () => {
    const free = await getFreePort()
    const child = spawn(
      process.execPath,
      [
        '--import',
        path.join(root, 'scripts/register-ts-resolve.mjs'),
        '--experimental-strip-types',
        path.join(root, 'apps/macos-shell/server.ts'),
      ],
      {
        cwd: root,
        env: {
          ...process.env,
          PORT: String(free),
          OWNER_TOKEN: 'tok-mac',
          ANONYMOUS_ID: 'anon_desk_1',
        },
        stdio: ['ignore', 'pipe', 'pipe'],
      },
    )
    const base = `http://127.0.0.1:${free}`
    const deadline = Date.now() + 15000
    let ready = false
    while (Date.now() < deadline) {
      try {
        const res = await fetch(base)
        if (res.ok) {
          ready = true
          break
        }
      } catch {
        await new Promise((r) => setTimeout(r, 100))
      }
    }
    if (!ready) {
      child.kill('SIGTERM')
      throw new Error('macos-shell start timeout')
    }
    try {
      const home = await (await fetch(base)).text()
      assert.match(home, /运行存储/)
      assert.match(home, /这里只提供运行与存储/)
      assert.doesNotMatch(home, /壳/)
      assert.doesNotMatch(home, /Studio|新建应用|创作台/)

      const info = (await (await fetch(`${base}/v1`)).json()) as {
        protocol: string
        host: { anonymous_id: string; short_code: string; display_name: string }
      }
      assert.equal(info.protocol, 'open-app')
      assert.equal(info.host.display_name, '运行存储')
      assert.equal(info.host.anonymous_id, 'anon_desk_1')
      assert.equal(info.host.short_code, 'TFZ2')

      const stored = await fetch(`${base}/api/storage/set`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ package_key: 'demo.notes', key: 'title', value: 'Mac侧' }),
      })
      assert.equal(stored.status, 200)
      const status = (await (await fetch(`${base}/api/status`)).json()) as {
        storage: { package_key: string; key: string; value: string }[]
        peers?: unknown
        auto_align?: unknown
      }
      assert.equal(
        status.storage.some((row) => row.package_key === 'demo.notes' && row.value === 'Mac侧'),
        true,
      )
      assert.equal(status.peers, undefined)
      assert.equal(status.auto_align, undefined)

      const noAuth = await fetch(`${base}/v1/replica/changes`)
      assert.equal(noAuth.status, 404)
      const missing = (await noAuth.json()) as { code: string; status: number }
      assert.equal(missing.code, 'not_found')
      assert.equal(missing.status, 404)

      const pairs = await fetch(`${base}/v1/replica/pairs`, {
        method: 'POST',
        headers: {
          Authorization: 'Bearer tok-mac',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ peer_origin: 'http://127.0.0.1:9' }),
      })
      assert.equal(pairs.status, 404)
      const pairBody = (await pairs.json()) as { code: string }
      assert.equal(pairBody.code, 'not_found')
    } finally {
      child.kill('SIGTERM')
    }
  })
})
