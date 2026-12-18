import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  flowdocEntryKey,
  flowdocPreviewPath,
  rewritePreviewAssetsForPhone,
  renderFlowdocPreviewErrorHtml,
  fetchFlowdocPreviewHtml,
} from '../lib/flowdocBridgeProxy.mjs'

const PB = `/v1/p/${'ab'.repeat(16)}`

describe('flowdocBridgeProxy rewrite', () => {
  it('maps bare /asset to phone proxy path', () => {
    const html =
      '<img src="/asset?pathname=tnd%2Fstaging%2Fa%2Fscreenshots%2Fx.png">' +
      '<script>"videoSrc":"/asset?pathname=tnd%2Fv.webm"</script>'
    const out = rewritePreviewAssetsForPhone(html, '', PB)
    assert.ok(out.includes(`${PB}/flowdoc-bridge/asset?pathname=tnd%2Fstaging`))
    assert.ok(out.includes(`${PB}/flowdoc-bridge/asset?pathname=tnd%2Fv.webm`))
    assert.equal(out.includes('"/asset?'), false)
    assert.equal(out.includes('src="/asset?'), false)
  })

  it('rewrites loopback absolute asset URLs and is idempotent', () => {
    const once = rewritePreviewAssetsForPhone(
      'http://127.0.0.1:4761/asset?pathname=a.png',
      'http://127.0.0.1:4761',
      PB,
    )
    assert.equal(once, `${PB}/flowdoc-bridge/asset?pathname=a.png`)
    const twice = rewritePreviewAssetsForPhone(once, 'http://127.0.0.1:4761', PB)
    assert.equal(twice, once)
  })

  it('does not leave bare /asset after rewrite of already-prefixed HTML', () => {
    const html =
      `<img src="${PB}/flowdoc-bridge/asset?pathname=x.png"><img src="/asset?pathname=y.png">`
    const out = rewritePreviewAssetsForPhone(html, '', PB)
    assert.match(out, /pathname=x\.png/)
    assert.match(out, /pathname=y\.png/)
    assert.equal(out.split(`${PB}/flowdoc-bridge/asset?`).length - 1, 2)
    const stripped = out.replaceAll(`${PB}/flowdoc-bridge/asset?`, '')
    assert.equal(stripped.includes('/asset?'), false)
  })
})

describe('flowdocBridgeProxy helpers', () => {
  it('builds preview path from external_key', () => {
    assert.equal(flowdocEntryKey({ external_key: 'create-expense-zh-CN' }), 'create-expense-zh-CN')
    assert.equal(
      flowdocPreviewPath('create-expense-zh-CN', 'staging', PB),
      `${PB}/flowdoc-bridge/preview?entry=create-expense-zh-CN&tree=staging`,
    )
    assert.equal(flowdocPreviewPath('', 'staging', PB), '')
    assert.throws(() => flowdocPreviewPath('x', 'staging', ''), /page ticket/)
  })

  it('renders visible error HTML', () => {
    const html = renderFlowdocPreviewErrorHtml({
      title: '文档',
      message: '还没有预览',
    })
    assert.match(html, /还没有预览/)
    assert.match(html, /文档/)
  })
})

describe('fetchFlowdocPreviewHtml', () => {
  it('ensures then rewrites preview body', async () => {
    /** @type {string[]} */
    const urls = []
    const fetchImpl = async (url, init) => {
      urls.push(String(url))
      if (String(url).endsWith('/ensure')) {
        assert.equal(init && init.method, 'POST')
        return {
          ok: true,
          status: 200,
          json: async () => ({ attached: true }),
          text: async () => '',
          arrayBuffer: async () => new ArrayBuffer(0),
          headers: new Headers(),
        }
      }
      return {
        ok: true,
        status: 200,
        json: async () => ({}),
        text: async () =>
          '<html><img src="/asset?pathname=shot.png"><script>x="/asset?pathname=v.webm"</script></html>',
        arrayBuffer: async () => new ArrayBuffer(0),
        headers: new Headers(),
      }
    }
    const html = await fetchFlowdocPreviewHtml({
      bridgeOrigin: 'http://127.0.0.1:4761',
      spaceId: 'space-1',
      entry: 'demo-entry',
      tree: 'staging',
      pageBase: PB,
      fetchImpl: /** @type {typeof fetch} */ (fetchImpl),
    })
    assert.equal(urls[0], 'http://127.0.0.1:4761/ensure')
    assert.match(urls[1], /\/preview\?entry=demo-entry&tree=staging/)
    assert.ok(html.includes(`${PB}/flowdoc-bridge/asset?pathname=shot.png`))
    assert.equal(html.includes('src="/asset?'), false)
  })

  it('surfaces bridge preview errors', async () => {
    const fetchImpl = async (url) => {
      if (String(url).endsWith('/ensure')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({}),
          text: async () => '',
          arrayBuffer: async () => new ArrayBuffer(0),
          headers: new Headers(),
        }
      }
      return {
        ok: false,
        status: 404,
        json: async () => ({ message: '还没有预览' }),
        text: async () => JSON.stringify({ message: '还没有预览' }),
        arrayBuffer: async () => new ArrayBuffer(0),
        headers: new Headers(),
      }
    }
    await assert.rejects(
      () =>
        fetchFlowdocPreviewHtml({
          bridgeOrigin: 'http://127.0.0.1:4761',
          spaceId: 'space-1',
          entry: 'missing',
          fetchImpl: /** @type {typeof fetch} */ (fetchImpl),
        }),
      /还没有预览/,
    )
  })
})
