import assert from 'node:assert/strict'
import { afterEach, describe, it } from 'node:test'
import { CloudApiError } from './commercial-core.ts'
import {
  HOLD_READY_CACHE_MS,
  HOLD_READY_PATH,
  MINE_READY_PATH,
  ensureCloudRunReady,
  isCloudRunHotResponse,
  isNginxUnavailableHtml,
  resetCloudRunReadyStateForTests,
  resolveCloudRunReadyTarget,
  waitUntilCloudRunHot,
} from './holdReady.ts'

afterEach(() => {
  resetCloudRunReadyStateForTests()
})

const NGINX_503 = `<html>
<head><title>503 Service Temporarily Unavailable</title></head>
<body>
<center><h1>503 Service Temporarily Unavailable</h1></center>
</body>
</html>`

describe('isCloudRunHotResponse', () => {
  it('treats nginx 503 html as cold', () => {
    assert.equal(isNginxUnavailableHtml(NGINX_503), true)
    assert.equal(isCloudRunHotResponse(503, NGINX_503), false)
  })

  it('treats application 404 JSON as hot', () => {
    assert.equal(isCloudRunHotResponse(404, '{"error":"not_found"}'), true)
  })

  it('treats 200 ready as hot', () => {
    assert.equal(isCloudRunHotResponse(200, '{"ok":true,"role":"hold"}'), true)
  })
})

describe('resolveCloudRunReadyTarget', () => {
  it('skips hold probe when the public-config flag is off', () => {
    assert.deepEqual(
      resolveCloudRunReadyTarget({
        path: '/v1/llm/chat/completions',
        cloudRunScaleToZero: false,
      }),
      { kind: 'hold', enabled: false },
    )
    assert.deepEqual(
      resolveCloudRunReadyTarget({
        path: '/v1/speech/asr',
      }),
      { kind: 'hold', enabled: false },
    )
  })

  it('enables hold probe only when the flag is true', () => {
    assert.deepEqual(
      resolveCloudRunReadyTarget({
        path: '/v1/weixin-chat/rooms',
        cloudRunScaleToZero: true,
      }),
      { kind: 'hold', enabled: true },
    )
  })

  it('defaults mine to on until public-config says false', () => {
    assert.deepEqual(
      resolveCloudRunReadyTarget({
        path: '/v1/auth/login',
        backendId: 'cloud-selfhost:home',
      }),
      { kind: 'mine', enabled: true },
    )
    assert.deepEqual(
      resolveCloudRunReadyTarget({
        path: '/v1/me',
        serviceProfile: 'selfhost',
        cloudRunScaleToZero: false,
      }),
      { kind: 'mine', enabled: false },
    )
  })

  it('does not probe official /v1/me', () => {
    assert.equal(
      resolveCloudRunReadyTarget({
        path: '/v1/me',
        cloudRunScaleToZero: true,
      }),
      null,
    )
  })
})

describe('waitUntilCloudRunHot', () => {
  it('does not treat the first 503 as ready', async () => {
    const urls: string[] = []
    const fetchImpl = (async (url: string) => {
      urls.push(String(url))
      if (urls.length < 3) {
        return new Response(NGINX_503, { status: 503 })
      }
      return new Response('{"ok":true,"role":"hold"}', { status: 200 })
    }) as typeof fetch
    await waitUntilCloudRunHot({
      url: `https://api.example${HOLD_READY_PATH}`,
      fetchImpl,
    })
    assert.equal(urls.length, 3)
  })
})

describe('ensureCloudRunReady', () => {
  it('does not GET ready when disabled', async () => {
    let calls = 0
    const fetchImpl = (async () => {
      calls += 1
      return new Response('{"ok":true}', { status: 200 })
    }) as typeof fetch
    await ensureCloudRunReady({
      kind: 'hold',
      base: 'https://api.example',
      enabled: false,
      fetchImpl,
    })
    assert.equal(calls, 0)
  })

  it('polls hold ready then caches; a later POST helper sees one ready burst', async () => {
    const log: string[] = []
    let readyHits = 0
    const fetchImpl = (async (url: string, init?: RequestInit) => {
      const path = String(url)
      const method = String(init?.method || 'GET')
      log.push(`${method} ${path}`)
      if (path.endsWith(HOLD_READY_PATH)) {
        readyHits += 1
        if (readyHits < 3) {
          return new Response(NGINX_503, { status: 503 })
        }
        return new Response('{"ok":true,"role":"hold"}', { status: 200 })
      }
      return new Response('{"choices":[]}', { status: 200 })
    }) as typeof fetch
    const now = () => 1_000_000
    await ensureCloudRunReady({
      kind: 'hold',
      base: 'https://api.example/',
      enabled: true,
      fetchImpl,
      now,
    })
    const post = await fetchImpl('https://api.example/v1/llm/chat/completions', {
      method: 'POST',
      body: '{}',
    })
    assert.equal(post.status, 200)
    await ensureCloudRunReady({
      kind: 'hold',
      base: 'https://api.example',
      enabled: true,
      fetchImpl,
      now,
      cacheMs: HOLD_READY_CACHE_MS,
    })
    const readyGets = log.filter((row) => row.includes(HOLD_READY_PATH))
    const posts = log.filter((row) => row.startsWith('POST '))
    assert.equal(readyGets.length, 3)
    assert.equal(posts.length, 1)
    assert.ok(log.indexOf(readyGets[0]!) < log.findIndex((row) => row.startsWith('POST ')))
  })

  it('probes mine /health not official /health', async () => {
    const urls: string[] = []
    const fetchImpl = (async (url: string) => {
      urls.push(String(url))
      return new Response('{"ok":true,"role":"mine"}', { status: 200 })
    }) as typeof fetch
    await ensureCloudRunReady({
      kind: 'mine',
      base: 'https://mine.example',
      enabled: true,
      fetchImpl,
    })
    assert.deepEqual(urls, [`https://mine.example${MINE_READY_PATH}`])
  })

  it('force bypasses the hot cache', async () => {
    let calls = 0
    const fetchImpl = (async () => {
      calls += 1
      return new Response('{"ok":true,"role":"hold"}', { status: 200 })
    }) as typeof fetch
    const now = () => 1_000_000
    await ensureCloudRunReady({
      kind: 'hold',
      base: 'https://api.example',
      enabled: true,
      fetchImpl,
      now,
    })
    await ensureCloudRunReady({
      kind: 'hold',
      base: 'https://api.example',
      enabled: true,
      fetchImpl,
      now,
    })
    assert.equal(calls, 1)
    await ensureCloudRunReady({
      kind: 'hold',
      base: 'https://api.example',
      enabled: true,
      force: true,
      fetchImpl,
      now,
    })
    assert.equal(calls, 2)
  })

  it('throws after four cold responses', async () => {
    const fetchImpl = (async () =>
      new Response(NGINX_503, { status: 503 })) as typeof fetch
    await assert.rejects(
      () =>
        waitUntilCloudRunHot({
          url: `https://api.example${HOLD_READY_PATH}`,
          fetchImpl,
        }),
      (err: unknown) => err instanceof CloudApiError && err.code === 'network',
    )
  })
})
