import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import { CloudApiError } from './commercial-core.ts'
import {
  OFFICIAL_LLM_SHORT_NETWORK_MS,
  classifyOfficialLlmFetchFailure,
  fetchOfficialLlmWithSessionRetry,
  isOfficialLlmHoldCold,
} from './llm.ts'

describe('classifyOfficialLlmFetchFailure', () => {
  it('prefers user abort over budget and elapsed', () => {
    assert.equal(
      classifyOfficialLlmFetchFailure({
        elapsedMs: 260_000,
        userAborted: true,
        budgetAborted: true,
      }),
      'user_abort',
    )
  })

  it('treats budget abort as timeout, not generic network', () => {
    assert.equal(
      classifyOfficialLlmFetchFailure({
        elapsedMs: 260_000,
        userAborted: false,
        budgetAborted: true,
      }),
      'timeout',
    )
  })

  it('treats SSE idle abort as timeout even under the elapsed fallback', () => {
    assert.equal(
      classifyOfficialLlmFetchFailure({
        elapsedMs: 60_000,
        userAborted: false,
        budgetAborted: false,
        idleAborted: true,
      }),
      'timeout',
    )
  })

  it('classifies an already-failed fetch at first-byte idle as timeout', () => {
    assert.equal(OFFICIAL_LLM_SHORT_NETWORK_MS, 90_000)
    assert.equal(
      classifyOfficialLlmFetchFailure({
        elapsedMs: OFFICIAL_LLM_SHORT_NETWORK_MS,
        userAborted: false,
        budgetAborted: false,
      }),
      'timeout',
    )
  })

  it('keeps a failed fetch under first-byte idle as retryable network', () => {
    assert.equal(
      classifyOfficialLlmFetchFailure({
        elapsedMs: 8_000,
        userAborted: false,
        budgetAborted: false,
      }),
      'network',
    )
    assert.equal(
      classifyOfficialLlmFetchFailure({
        elapsedMs: OFFICIAL_LLM_SHORT_NETWORK_MS - 1,
        userAborted: false,
        budgetAborted: false,
      }),
      'network',
    )
  })

  it('treats a fetch that never started as network, not timeout', () => {
    assert.equal(
      classifyOfficialLlmFetchFailure({
        elapsedMs: 0,
        userAborted: false,
        budgetAborted: false,
      }),
      'network',
    )
  })

  it('wires idle abort and unstarted elapsed into official chat catch', () => {
    const src = readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'llm.ts'), 'utf8')
    assert.match(src, /idleAborted:\s*isOfficialSseIdleAbort\(err\)/)
    assert.match(src, /llmAttemptStarted > 0 \? Date\.now\(\) - llmAttemptStarted : 0/)
  })
})

describe('isOfficialLlmHoldCold', () => {
  const nginx = `<html><head><title>503 Service Temporarily Unavailable</title></head></html>`

  it('treats gateway 502/503/504 and nginx html as cold', () => {
    assert.equal(isOfficialLlmHoldCold(503, nginx), true)
    assert.equal(isOfficialLlmHoldCold(502, ''), true)
    assert.equal(isOfficialLlmHoldCold(504, 'Service Unavailable'), true)
  })

  it('does not retry auth, validation, or live-hold JSON errors', () => {
    assert.equal(isOfficialLlmHoldCold(401, '{"error":"unauthorized"}'), false)
    assert.equal(isOfficialLlmHoldCold(400, '{"error":"llm_error"}'), false)
    assert.equal(
      isOfficialLlmHoldCold(503, '{"error":"official_ai_upstream_quota"}'),
      false,
    )
    assert.equal(
      isOfficialLlmHoldCold(502, '{"error":"upstream_unreachable"}'),
      false,
    )
    assert.equal(
      isOfficialLlmHoldCold(200, '{"choices":[{"message":{"content":"ok"}}]}'),
      false,
    )
  })
})

describe('fetchOfficialLlmWithSessionRetry', () => {
  const base = 'https://api.example'
  const url = `${base}/v1/llm/chat/completions`

  it('refreshes once and retries the same official AI request after 401', async () => {
    const tokens: string[] = []
    const fetchImpl = (async (_url: string, init?: RequestInit) => {
      const headers = init?.headers
      const auth =
        headers instanceof Headers
          ? headers.get('Authorization') || ''
          : String((headers as Record<string, string> | undefined)?.Authorization || '')
      tokens.push(auth)
      if (auth.includes('expired')) {
        return new Response('{"error":"unauthorized","message":"会话无效或已过期"}', {
          status: 401,
        })
      }
      return new Response('{"ok":true}', { status: 200 })
    }) as typeof fetch
    const res = await fetchOfficialLlmWithSessionRetry({
      url,
      headers: { 'Content-Type': 'application/json' },
      body: '{}',
      signal: new AbortController().signal,
      accessToken: 'expired',
      base,
      fetchImpl,
      recover: async () => ({ action: 'retry', token: 'fresh' }),
    })
    assert.equal(res.status, 200)
    assert.deepEqual(tokens, ['Bearer expired', 'Bearer fresh'])
  })

  it('does not clear the path when refresh is unreachable', async () => {
    const fetchImpl = (async () =>
      new Response('{"message":"会话无效或已过期"}', { status: 401 })) as typeof fetch
    await assert.rejects(
      () =>
        fetchOfficialLlmWithSessionRetry({
          url,
          headers: {},
          body: '{}',
          signal: new AbortController().signal,
          accessToken: 'expired',
          base,
          fetchImpl,
          recover: async () => ({ action: 'network' }),
        }),
      (err: unknown) =>
        err instanceof CloudApiError && err.code === 'network' && err.status === 0,
    )
  })

  it('asks to sign in when the retried request is still 401', async () => {
    const fetchImpl = (async () =>
      new Response('{"message":"会话无效或已过期"}', { status: 401 })) as typeof fetch
    await assert.rejects(
      () =>
        fetchOfficialLlmWithSessionRetry({
          url,
          headers: {},
          body: '{}',
          signal: new AbortController().signal,
          accessToken: 'expired',
          base,
          fetchImpl,
          recover: async () => ({ action: 'retry', token: 'fresh' }),
        }),
      (err: unknown) =>
        err instanceof CloudApiError &&
        err.status === 401 &&
        /登录已过期|Sign-in expired/i.test(err.message),
    )
  })

  it('asks to sign in only after refresh is rejected', async () => {
    const fetchImpl = (async () =>
      new Response('{"message":"会话无效或已过期"}', { status: 401 })) as typeof fetch
    await assert.rejects(
      () =>
        fetchOfficialLlmWithSessionRetry({
          url,
          headers: {},
          body: '{}',
          signal: new AbortController().signal,
          accessToken: 'expired',
          base,
          fetchImpl,
          recover: async () => ({ action: 'login' }),
        }),
      (err: unknown) =>
        err instanceof CloudApiError &&
        err.status === 401 &&
        /登录已过期|Sign-in expired/i.test(err.message) &&
        !/API Key/i.test(err.message),
    )
  })
})
