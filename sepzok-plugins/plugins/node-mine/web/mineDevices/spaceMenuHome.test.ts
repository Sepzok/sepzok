import assert from 'node:assert/strict'
import { afterEach, describe, it } from 'node:test'
import {
  abortSignalAfter,
  fetchPeerSpaceMenus,
  fetchPeerSpaceOpen,
  probePeerSpaceMenuHome,
} from './spaceMenuHome.ts'
import { isAllowedPeerGetJsonPath } from '../../../node-nearby/web/nativeBridge.ts'

const originalFetch = globalThis.fetch
const originalTimeout = (
  AbortSignal as { timeout?: (n: number) => AbortSignal }
).timeout

afterEach(() => {
  globalThis.fetch = originalFetch
  if (originalTimeout) {
    ;(AbortSignal as { timeout?: (n: number) => AbortSignal }).timeout =
      originalTimeout
  } else {
    delete (AbortSignal as { timeout?: (n: number) => AbortSignal }).timeout
  }
})

describe('spaceMenuHome', () => {
  it('abortSignalAfter works when AbortSignal.timeout is missing', () => {
    delete (AbortSignal as { timeout?: (n: number) => AbortSignal }).timeout
    const signal = abortSignalAfter(30)
    assert.equal(signal.aborted, false)
    assert.ok(signal instanceof AbortSignal)
  })

  it('probePeerSpaceMenuHome still probes when AbortSignal.timeout is missing', async () => {
    delete (AbortSignal as { timeout?: (n: number) => AbortSignal }).timeout
    globalThis.fetch = (async (_input, init) => {
      assert.ok(init?.signal instanceof AbortSignal)
      return new Response(
        JSON.stringify({ capabilities: { space_menu_home: true } }),
        { status: 200 },
      )
    }) as typeof fetch
    assert.equal(await probePeerSpaceMenuHome('https://node.example.test'), true)
  })

  it('probePeerSpaceMenuHome requires capabilities.space_menu_home', async () => {
    globalThis.fetch = (async () =>
      new Response(JSON.stringify({ capabilities: { open: true } }), {
        status: 200,
      })) as typeof fetch
    assert.equal(await probePeerSpaceMenuHome('https://node.example.test'), false)

    globalThis.fetch = (async () =>
      new Response(
        JSON.stringify({ capabilities: { space_menu_home: true } }),
        { status: 200 },
      )) as typeof fetch
    assert.equal(await probePeerSpaceMenuHome('https://node.example.test'), true)
  })

  it('fetchPeerSpaceMenus returns null without advertisement payload', async () => {
    globalThis.fetch = (async () =>
      new Response(JSON.stringify({ ok: true, menus: [] }), {
        status: 200,
      })) as typeof fetch
    assert.equal(await fetchPeerSpaceMenus('https://node.example.test'), null)
  })

  it('fetchPeerSpaceMenus maps menu rows', async () => {
    globalThis.fetch = (async () =>
      new Response(
        JSON.stringify({
          ok: true,
          spaceId: 'space-1',
          spacePath: '/tmp/space-1',
          menus: [
            { id: 'm1', title: '首页', parent: null, actionId: 'act.home' },
            { id: 'm2', title: '子项', parent: 'm1', action_id: 'act.child' },
          ],
        }),
        { status: 200 },
      )) as typeof fetch
    const out = await fetchPeerSpaceMenus('https://node.example.test/')
    assert.equal(out?.spaceId, 'space-1')
    assert.equal(out?.spacePath, '/tmp/space-1')
    assert.deepEqual(out?.menus, [
      { id: 'm1', title: '首页', parent: null, actionId: 'act.home', sequence: 0 },
      { id: 'm2', title: '子项', parent: 'm1', actionId: 'act.child', sequence: 0 },
    ])
  })

  it('isAllowedPeerGetJsonPath allows space-open action segment', () => {
    assert.equal(isAllowedPeerGetJsonPath('/v1'), true)
    assert.equal(isAllowedPeerGetJsonPath('/v1/space-menus'), true)
    assert.equal(
      isAllowedPeerGetJsonPath('/v1/space-open/dev_device.action_docs'),
      true,
    )
    assert.equal(isAllowedPeerGetJsonPath('/v1/space-open/'), false)
    assert.equal(isAllowedPeerGetJsonPath('/v1/space-open/a/b'), false)
    assert.equal(isAllowedPeerGetJsonPath('/v1/actions/x'), false)
  })

  it('fetchPeerSpaceOpen maps webpage payload', async () => {
    globalThis.fetch = (async (input) => {
      const url = String(input)
      assert.match(url, /\/v1\/space-open\/act\.docs$/)
      return new Response(
        JSON.stringify({
          ok: true,
          kind: 'webpage',
          actionId: 'act.docs',
          title: '文档',
          url: 'https://example.com/docs',
        }),
        { status: 200 },
      )
    }) as typeof fetch
    const out = await fetchPeerSpaceOpen('https://node.example.test', 'act.docs')
    assert.deepEqual(out, {
      ok: true,
      kind: 'webpage',
      actionId: 'act.docs',
      title: '文档',
      url: 'https://example.com/docs',
      viewId: undefined,
      spaceId: undefined,
    })
  })

  it('fetchPeerSpaceOpen rejects a webpage address that cannot be framed safely', async () => {
    for (const url of ['javascript:alert(1)', '/index.html', 'data:text/html,x']) {
      globalThis.fetch = (async () =>
        new Response(
          JSON.stringify({ ok: true, kind: 'webpage', actionId: 'act.x', title: 'x', url }),
          { status: 200 },
        )) as typeof fetch
      const out = await fetchPeerSpaceOpen('https://node.example.test', 'act.x')
      assert.equal(out.ok, false, url)
      assert.equal(out.ok === false ? out.reason : '', 'invalid', url)
    }
  })

  it('fetchPeerSpaceOpen maps remote and unavailable payloads', async () => {
    let n = 0
    globalThis.fetch = (async () => {
      n += 1
      if (n === 1) {
        return new Response(
          JSON.stringify({
            ok: true,
            kind: 'remote',
            actionId: 'flowdoc.action_console',
            title: '控制台',
            slot: 'flowdoc.bridge',
            spaceId: 'sp1',
          }),
          { status: 200 },
        )
      }
      return new Response(
        JSON.stringify({
          ok: true,
          kind: 'unavailable',
          actionId: 'acme.x',
          title: '仅电脑',
          reason: 'no_run_surface',
        }),
        { status: 200 },
      )
    }) as typeof fetch
    const remote = await fetchPeerSpaceOpen('https://node.example.test', 'c')
    assert.ok(remote.ok)
    assert.equal(remote.ok && remote.kind, 'remote')
    if (remote.ok && remote.kind === 'remote') {
      assert.equal(remote.slot, 'flowdoc.bridge')
    }
    const un = await fetchPeerSpaceOpen('https://node.example.test', 'u')
    assert.ok(un.ok)
    assert.equal(un.ok && un.kind, 'unavailable')
  })
  it('fetchPeerSpaceOpen reports why a leaf failed to open', async () => {
    globalThis.fetch = (async () => {
      throw new TypeError('fetch failed')
    }) as typeof fetch
    const net = await fetchPeerSpaceOpen('https://node.example.test', 'x')
    assert.equal(net.ok, false)
    assert.equal(net.ok === false && net.reason, 'unreachable')

    globalThis.fetch = (async () =>
      new Response('{}', { status: 404 })) as typeof fetch
    const http = await fetchPeerSpaceOpen('https://node.example.test', 'x')
    assert.equal(http.ok === false && http.reason, 'rejected')
    assert.equal(http.ok === false && http.error, 'HTTP 404')

    globalThis.fetch = (async () =>
      new Response(JSON.stringify({ ok: true, kind: 'mystery' }), {
        status: 200,
      })) as typeof fetch
    const bad = await fetchPeerSpaceOpen('https://node.example.test', 'x')
    assert.equal(bad.ok === false && bad.reason, 'invalid')

    const none = await fetchPeerSpaceOpen('https://node.example.test', '  ')
    assert.equal(none.ok === false && none.reason, 'no_action')
  })
})
