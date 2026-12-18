import assert from 'node:assert/strict'
import http from 'node:http'
import { describe, it } from 'node:test'
import { assertInvokeTarget, fetchInvoke } from '../lib/http-target.mjs'

function listen(host, handler) {
  return new Promise((resolve, reject) => {
    const server = http.createServer(handler)
    server.listen(0, host, () => resolve(server))
    server.on('error', reject)
  })
}

function close(server) {
  return new Promise((resolve) => server.close(() => resolve()))
}

describe('invoke URL policy', () => {
  it('allows https and loopback http, and rejects other schemes and hosts', () => {
    assert.equal(assertInvokeTarget('https://example.com/v1').protocol, 'https:')
    assert.equal(assertInvokeTarget('http://127.0.0.1:9/v1').hostname, '127.0.0.1')
    assert.equal(assertInvokeTarget('http://localhost:9/v1').hostname, 'localhost')
    const v6 = assertInvokeTarget('http://[::1]:9/v1')
    assert.equal(v6.protocol, 'http:')
    assert.equal(v6.hostname.replace(/^\[|\]$/g, ''), '::1')
    for (const bad of [
      'file:///etc/passwd',
      'http://example.com/v1',
      'http://10.0.0.1/v1',
      'http://169.254.169.254/latest/meta-data',
      'http://user:pass@127.0.0.1/v1',
      'not a url',
    ]) {
      assert.throws(() => assertInvokeTarget(bad), /连接地址/, bad)
    }
  })

  it('drops credential headers when a redirect changes hostname', async () => {
    const seen = []
    const dest = await listen('localhost', (req, res) => {
      seen.push({
        authorization: req.headers.authorization,
        apiKey: req.headers['x-api-key'],
      })
      res.end('landed')
    })
    const destPort = dest.address().port
    const src = await listen('127.0.0.1', (_req, res) => {
      res.writeHead(302, { Location: `http://localhost:${destPort}/land` })
      res.end()
    })
    const srcPort = src.address().port
    try {
      const res = await fetchInvoke(
        `http://127.0.0.1:${srcPort}/start`,
        {
          headers: {
            Authorization: 'Bearer secret-token',
            'X-Api-Key': 'secret-token',
          },
        },
        ['authorization', 'x-api-key'],
      )
      assert.equal(await res.text(), 'landed')
      assert.equal(seen.length, 1)
      assert.equal(seen[0].authorization, undefined)
      assert.equal(seen[0].apiKey, undefined)
    } finally {
      await close(src)
      await close(dest)
    }
  })

  it('keeps credential headers when a redirect stays on the same hostname', async () => {
    const seen = []
    const src = await listen('127.0.0.1', (req, res) => {
      if (req.url === '/start') {
        res.writeHead(302, { Location: '/land' })
        res.end()
        return
      }
      seen.push(req.headers.authorization)
      res.end('same-host')
    })
    const port = src.address().port
    try {
      const res = await fetchInvoke(
        `http://127.0.0.1:${port}/start`,
        { headers: { Authorization: 'Bearer secret-token' } },
        ['authorization'],
      )
      assert.equal(await res.text(), 'same-host')
      assert.equal(seen[0], 'Bearer secret-token')
    } finally {
      await close(src)
    }
  })

  it('checks the redirect target before contacting it', async () => {
    const meta = await listen('127.0.0.1', (_req, res) => {
      res.writeHead(302, { Location: 'http://169.254.169.254/latest/meta-data' })
      res.end()
    })
    const file = await listen('127.0.0.1', (_req, res) => {
      res.writeHead(302, { Location: 'file:///etc/passwd' })
      res.end()
    })
    try {
      await assert.rejects(
        () => fetchInvoke(`http://127.0.0.1:${meta.address().port}/start`),
        /连接地址/,
      )
      await assert.rejects(
        () => fetchInvoke(`http://127.0.0.1:${file.address().port}/start`),
        /连接地址/,
      )
    } finally {
      await close(meta)
      await close(file)
    }
  })

  it('stops after five redirects', async () => {
    let hits = 0
    const src = await listen('127.0.0.1', (_req, res) => {
      hits += 1
      res.writeHead(302, { Location: '/again' })
      res.end()
    })
    const port = src.address().port
    try {
      await assert.rejects(
        () => fetchInvoke(`http://127.0.0.1:${port}/start`),
        /连接重定向次数过多/,
      )
      assert.equal(hits, 6)
    } finally {
      await close(src)
    }
  })
})
