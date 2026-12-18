import test from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { mkdtempSync, rmSync, statSync } from 'node:fs'
import { request as httpRequest } from 'node:http'
import { createServer as createNetServer } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { requirePrincipalHeader, sanitizePrincipal } from '../lib/principal.mjs'
import { checkInvokeRateLimit, resetRateLimitsForTests } from '../lib/rate-limit.mjs'

const gatewayServer = fileURLToPath(new URL('../server.mjs', import.meta.url))

test('sanitizePrincipal accepts agent and app ids', () => {
  assert.equal(sanitizePrincipal('agent'), 'agent')
  assert.equal(sanitizePrincipal('host:settings'), 'host:settings')
  assert.equal(sanitizePrincipal('app:abc-123'), 'app:abc-123')
  assert.equal(sanitizePrincipal('evil'), null)
  assert.equal(sanitizePrincipal('app:'), null)
})

test('requirePrincipalHeader reads host header only', () => {
  assert.equal(
    requirePrincipalHeader({ headers: { 'x-sepzok-principal': 'agent' } }),
    'agent',
  )
  assert.equal(
    requirePrincipalHeader({ headers: { 'x-pocket-principal': 'agent' } }),
    'agent',
  )
  assert.equal(requirePrincipalHeader({ headers: {} }), null)
  assert.equal(
    requirePrincipalHeader({ headers: { 'x-sepzok-principal': 'app:x' } }),
    'app:x',
  )
})

test('invoke rate limit per principal', () => {
  resetRateLimitsForTests()
  for (let i = 0; i < 120; i++) {
    const ok = checkInvokeRateLimit('agent')
    assert.equal(ok.ok, true)
  }
  const blocked = checkInvokeRateLimit('agent')
  assert.equal(blocked.ok, false)
  assert.equal(blocked.code, 429)
})

function freePort() {
  return new Promise((resolve, reject) => {
    const probe = createNetServer()
    probe.once('error', reject)
    probe.listen(0, '127.0.0.1', () => {
      const addr = probe.address()
      const port = typeof addr === 'object' && addr ? addr.port : 0
      probe.close(() => resolve(port))
    })
  })
}

function rawGet(port, headers, path = '/health') {
  return new Promise((resolve, reject) => {
    const req = httpRequest(
      { host: '127.0.0.1', port, path, method: 'GET', headers },
      (res) => {
        const chunks = []
        res.on('data', (chunk) => chunks.push(chunk))
        res.on('end', () => {
          resolve({
            status: res.statusCode,
            body: Buffer.concat(chunks).toString('utf8'),
          })
        })
      },
    )
    req.on('error', reject)
    req.end()
  })
}

test('loopback host and origin; foreign host or origin is 403', async () => {
  const home = mkdtempSync(join(tmpdir(), 'sepzok-gw-sec-'))
  const port = await freePort()
  const child = spawn(process.execPath, [gatewayServer], {
    env: {
      ...process.env,
      HOME: home,
      POCKET_GATEWAY_PORT: String(port),
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  let stderr = ''
  child.stderr?.on('data', (chunk) => {
    stderr += String(chunk)
  })
  try {
    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        reject(new Error(`gateway start timeout ${stderr.slice(-400)}`))
      }, 10_000)
      child.stdout?.on('data', (chunk) => {
        if (String(chunk).includes(`listening on http://127.0.0.1:${port}`)) {
          clearTimeout(timer)
          resolve(undefined)
        }
      })
      child.once('exit', (code) => {
        clearTimeout(timer)
        reject(new Error(`gateway exit ${code}: ${stderr.slice(-400)}`))
      })
    })

    const evilHost = await rawGet(port, { Host: 'evil.example' })
    assert.equal(evilHost.status, 403)

    const evilOrigin = await rawGet(port, { Origin: 'https://evil.example' })
    assert.equal(evilOrigin.status, 403)

    const loopback = await rawGet(port, {})
    assert.equal(loopback.status, 200)

    const localhostHost = await rawGet(port, { Host: `localhost:${port}` })
    assert.equal(localhostHost.status, 200)

    const session = await rawGet(
      port,
      { Origin: 'http://127.0.0.1:5173' },
      '/v1/session',
    )
    assert.equal(session.status, 200)
    const secret = JSON.parse(session.body).hostSessionSecret
    assert.equal(typeof secret, 'string')
    assert.ok(secret.length > 8)

    const localhostPage = await rawGet(
      port,
      { Origin: 'http://localhost:5173' },
      '/v1/session',
    )
    assert.equal(localhostPage.status, 200)

    const shortBearer = await rawGet(
      port,
      { Authorization: 'Bearer x' },
      '/v1/config',
    )
    assert.equal(shortBearer.status, 401)

    const authed = await rawGet(
      port,
      { Authorization: `Bearer ${secret}` },
      '/v1/config',
    )
    assert.equal(authed.status, 200)

    const dir = join(home, '.sepzap', 'gateway')
    assert.equal(statSync(dir).mode & 0o777, 0o700)
    assert.equal(statSync(join(dir, 'credentials.json')).mode & 0o777, 0o600)
    assert.equal(statSync(join(dir, 'session.json')).mode & 0o777, 0o600)
  } finally {
    if (child.exitCode == null && child.signalCode == null) {
      child.kill('SIGTERM')
      await new Promise((resolve) => child.once('exit', resolve))
    }
    rmSync(home, { recursive: true, force: true })
  }
})
