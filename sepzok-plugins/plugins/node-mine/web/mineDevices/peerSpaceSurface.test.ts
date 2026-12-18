import assert from 'node:assert/strict'
import { afterEach, describe, it } from 'node:test'
import {
  clearPeerSpaceSurface,
  peerFrameLoadedHostPage,
  peerFrameUrl,
  getPeerSpaceSurface,
  resetPeerSpaceSurfaceForTests,
  setPeerSpaceSurface,
  subscribePeerSpaceSurface,
} from './peerSpaceSurface.ts'

afterEach(() => {
  resetPeerSpaceSurfaceForTests()
})

describe('peerSpaceSurface', () => {
  it('set and clear notify subscribers', () => {
    let n = 0
    const unsub = subscribePeerSpaceSurface(() => {
      n += 1
    })
    setPeerSpaceSurface({
      peerOrigin: 'https://node.example.test',
      actionId: 'act.1',
      title: '文档',
      url: 'https://example.com',
      kind: 'webpage',
    })
    assert.equal(getPeerSpaceSurface()?.actionId, 'act.1')
    assert.equal(n, 1)
    clearPeerSpaceSurface()
    assert.equal(getPeerSpaceSurface(), null)
    assert.equal(n, 2)
    unsub()
  })

  it('frames only absolute http(s) addresses on another origin', () => {
    const host = 'https://appassets.androidplatform.net'
    assert.equal(peerFrameUrl('https://example.com/docs', host), 'https://example.com/docs')
    assert.equal(peerFrameUrl(' http://192.168.1.8:8080/ ', host), 'http://192.168.1.8:8080/')
    for (const bad of [
      '',
      '/',
      '/settings',
      '//example.com/x',
      'javascript:alert(1)',
      'data:text/html,<script>1</script>',
      'blob:https://example.com/abc',
      'file:///etc/hosts',
      'https://user:pw@example.com/',
      'https://appassets.androidplatform.net/index.html',
    ]) {
      assert.equal(peerFrameUrl(bad, host), null, bad)
    }
  })

  it('treats a readable host-origin load as the host page', () => {
    const host = 'https://appassets.androidplatform.net'
    assert.equal(
      peerFrameLoadedHostPage(
        { href: `${host}/index.html`, origin: host },
        host,
      ),
      true,
    )
    assert.equal(
      peerFrameLoadedHostPage({ href: 'about:blank', origin: host }, host),
      false,
    )
    assert.equal(
      peerFrameLoadedHostPage(
        { href: 'https://peer.example/page', origin: 'https://peer.example' },
        host,
      ),
      false,
    )
    assert.equal(peerFrameLoadedHostPage(null, host), false)
  })
})
