import assert from 'node:assert/strict'
import http from 'node:http'
import { describe, it } from 'node:test'
import {
  buildLoopbackProxyPublicUrl,
  fetchLoopbackUpstream,
  isLoopbackHttpUrl,
  parseLoopbackProxyPath,
  resolvePhoneWebpageUrl,
  rewriteLoopbackProxyText,
  shouldBufferRewriteLoopbackBody,
  shouldRewriteLoopbackBody,
} from '../lib/loopbackProxy.mjs'

const PB = `/v1/p/${'ab'.repeat(16)}`

describe('loopbackProxy helpers', () => {
  it('detects loopback http urls', () => {
    assert.equal(isLoopbackHttpUrl('http://127.0.0.1:39188/android'), true)
    assert.equal(isLoopbackHttpUrl('http://localhost:39187/'), true)
    assert.equal(isLoopbackHttpUrl('https://example.com/'), false)
    assert.equal(isLoopbackHttpUrl('http://192.168.1.188:8069/x'), false)
  })

  it('builds public proxy url on phone origin', () => {
    assert.equal(
      buildLoopbackProxyPublicUrl(
        'http://192.168.1.188:54387',
        'http://127.0.0.1:39188/android?x=1',
        PB,
      ),
      `http://192.168.1.188:54387${PB}/loopback-proxy/39188/android?x=1`,
    )
    assert.throws(
      () => buildLoopbackProxyPublicUrl('http://192.168.1.188:54387', 'http://127.0.0.1:1/', ''),
      /page ticket/,
    )
  })

  it('parses proxy path', () => {
    assert.deepEqual(parseLoopbackProxyPath('/loopback-proxy/39188/android'), {
      port: 39188,
      upstreamPath: '/android',
    })
    assert.deepEqual(parseLoopbackProxyPath('/loopback-proxy/39187'), {
      port: 39187,
      upstreamPath: '/',
    })
    assert.equal(parseLoopbackProxyPath('/space-ui/x'), null)
    assert.equal(parseLoopbackProxyPath('/loopback-proxy/99999/x'), null)
    // the bare legacy path is not a proxy path any more
    assert.equal(parseLoopbackProxyPath('/v1/loopback-proxy/39188/android'), null)
  })

  it('rewrites root-absolute and loopback absolute urls', () => {
    const html =
      '<a href="/ios">x</a><script>fetch(\'/api/android/status\');runAction("/api/scrcpy")</script>' +
      '<img src="http://127.0.0.1:39188/shot.png">' +
      '<script>.replace(/</g, "&lt;").replace(/&/g, "&amp;")</script>' +
      '<script>input.placeholder = \'/绝对路径 或 ~/\'</script>'
    const out = rewriteLoopbackProxyText(html, 39188, PB)
    assert.ok(out.includes(`href="${PB}/loopback-proxy/39188/ios"`))
    assert.ok(out.includes(`fetch('${PB}/loopback-proxy/39188/api/android/status')`))
    assert.ok(out.includes(`runAction("${PB}/loopback-proxy/39188/api/scrcpy")`))
    assert.ok(out.includes(`src="${PB}/loopback-proxy/39188/shot.png"`))
    assert.equal(out.includes('http://127.0.0.1:39188'), false)
    // Must not mangle JS regex literals or non-URL string placeholders
    assert.equal(out.includes('.replace(/</g, "&lt;")'), true)
    assert.equal(out.includes('.replace(/&/g, "&amp;")'), true)
    assert.equal(out.includes("placeholder = '/绝对路径 或 ~/'"), true)
    assert.equal(out.includes(`${PB}/loopback-proxy/39188/&/g`), false)
    // idempotent on already-proxied
    assert.equal(rewriteLoopbackProxyText(out, 39188, PB), out)
  })

  it('rewrites only HTML (streams JSON / binary)', () => {
    assert.equal(shouldRewriteLoopbackBody('text/html; charset=utf-8'), true)
    assert.equal(shouldRewriteLoopbackBody('application/json'), false)
    assert.equal(shouldRewriteLoopbackBody('image/png'), false)
    assert.equal(shouldBufferRewriteLoopbackBody('text/html', 1200), true)
    assert.equal(shouldBufferRewriteLoopbackBody('text/html', 0), false)
    assert.equal(shouldBufferRewriteLoopbackBody('application/json', 1200), false)
  })
})

describe('resolvePhoneWebpageUrl', () => {
  it('uses LAN rewrite when probe says advertise port is open', async () => {
    const out = await resolvePhoneWebpageUrl({
      rawUrl: 'http://127.0.0.1:39188/android',
      advertiseHost: '192.168.1.188',
      phoneUiOrigin: 'http://192.168.1.188:58598',
      probe: async () => true,
    })
    assert.equal(out.via, 'lan')
    assert.equal(out.url, 'http://192.168.1.188:39188/android')
  })

  it('falls back to node proxy when LAN probe fails', async () => {
    const out = await resolvePhoneWebpageUrl({
      rawUrl: 'http://127.0.0.1:39188/android',
      advertiseHost: '192.168.1.188',
      phoneUiOrigin: 'http://192.168.1.188:58598',
      pageBase: PB,
      probe: async () => false,
    })
    assert.equal(out.via, 'proxy')
    assert.equal(out.proxyPort, 39188)
    assert.equal(
      out.url,
      `http://192.168.1.188:58598${PB}/loopback-proxy/39188/android`,
    )
  })
})

describe('fetchLoopbackUpstream', () => {
  it('proxies a loopback-only server and rewrites html', async () => {
    const html = '<a href="/ios">ios</a><script>fetch(\'/api/x\')</script>'
    const server = http.createServer((req, res) => {
      if (req.url === '/android') {
        res.writeHead(200, {
          'Content-Type': 'text/html; charset=utf-8',
          'Content-Length': Buffer.byteLength(html),
        })
        res.end(html)
        return
      }
      if (req.url === '/api/status') {
        const body = '{"ok":true}'
        res.writeHead(200, {
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(body),
        })
        res.end(body)
        return
      }
      res.writeHead(404)
      res.end('no')
    })
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
    const addr = server.address()
    const port = typeof addr === 'object' && addr ? addr.port : 0
    try {
      const out = await fetchLoopbackUpstream({
        port,
        pathWithQuery: '/android',
        pageBase: PB,
        method: 'GET',
      })
      assert.equal(out.status, 200)
      const text = out.body.toString('utf8')
      assert.ok(text.includes(`${PB}/loopback-proxy/${port}/ios`))
      assert.ok(text.includes(`${PB}/loopback-proxy/${port}/api/x`))
      assert.equal(text.includes('href="/ios"'), false)

      const jsonOut = await fetchLoopbackUpstream({
        port,
        pathWithQuery: '/api/status',
        pageBase: PB,
        method: 'GET',
      })
      assert.equal(jsonOut.body.toString('utf8'), '{"ok":true}')
    } finally {
      await new Promise((resolve) => server.close(resolve))
    }
  })

  it('rejects non-loopback open-proxy attempts via bad path', async () => {
    await assert.rejects(
      () =>
        fetchLoopbackUpstream({
          port: 0,
          pathWithQuery: '/x',
          pageBase: PB,
        }),
      /非法端口/,
    )
  })
})
