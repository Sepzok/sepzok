import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { ApiConfigError, ApiRequestError } from './chatClient.ts'
import {
  AGENT_TRANSIENT_MAX_ATTEMPTS,
  AGENT_LLM_TURN_TIMEOUT_MS,
  agentLlmTimeoutMessage,
  composeTimeoutSignal,
  isHeapOomError,
  isOfficialAiPayloadError,
  isTransientApiError,
  sleepAbortable,
  transientBackoffMs,
} from './chatClientTransient.ts'

describe('isTransientApiError', () => {
  it('retries 429 / 5xx / status 0 / transient flag', () => {
    assert.equal(isTransientApiError(new ApiRequestError('rate', 429)), true)
    assert.equal(isTransientApiError(new ApiRequestError('boom', 503)), true)
    assert.equal(isTransientApiError(new ApiRequestError('net', 0)), true)
    assert.equal(isTransientApiError(new ApiRequestError('408', 408)), true)
    assert.equal(
      isTransientApiError(
        new ApiRequestError('connect', undefined, undefined, { transient: true }),
      ),
      true,
    )
  })

  it('does not retry abort, config, auth, or ordinary 400', () => {
    assert.equal(
      isTransientApiError(new DOMException('Aborted', 'AbortError')),
      false,
    )
    assert.equal(isTransientApiError(new ApiConfigError('offline')), false)
    assert.equal(isTransientApiError(new ApiRequestError('auth', 401)), false)
    assert.equal(isTransientApiError(new ApiRequestError('bad', 400)), false)
    assert.equal(
      isTransientApiError(new ApiRequestError('empty model')),
      false,
    )
    assert.equal(isTransientApiError(new Error('other')), false)
  })

  it('retries socket abort on raw Error, not user AbortError', () => {
    assert.equal(
      isTransientApiError(new Error('Software caused connection abort')),
      true,
    )
    assert.equal(
      isTransientApiError(new Error('Connection reset by peer')),
      true,
    )
    assert.equal(
      isTransientApiError(new Error('unexpected end of stream')),
      true,
    )
    assert.equal(
      isTransientApiError(new DOMException('Aborted', 'AbortError')),
      false,
    )
  })

  it('detects Android WebView heap OOM for shrink-and-retry', () => {
    const android = new Error(
      'Failed to allocate a 10604800 byte allocation with 7968104 free bytes and 7781KB until OOM, target footprint 268435456, growth limit 268435456; giving up on allocation because <1% of heap free after GC.',
    )
    assert.equal(isHeapOomError(android), true)
    assert.equal(isHeapOomError(new RangeError('Invalid string length')), true)
    assert.equal(isHeapOomError(new RangeError('Invalid array length')), false)
    assert.equal(isHeapOomError(new Error('other')), false)
    assert.equal(isHeapOomError(new DOMException('Aborted', 'AbortError')), false)
    assert.equal(isTransientApiError(android), false)
  })

  it('detects official AI payload-too-large for shrink-and-retry', () => {
    const err = new ApiRequestError(
      '官方 AI 请求过大。',
      413,
      '{"error":"official_ai_payload_too_large"}',
    )
    assert.equal(isOfficialAiPayloadError(err), true)
    assert.equal(isOfficialAiPayloadError(new ApiRequestError('bad', 400)), false)
  })

  it('does not retry official AI payload-too-large (gateway 413)', () => {
    assert.equal(
      isTransientApiError(
        new ApiRequestError(
          '官方 AI 请求过大。请新开一轮或删掉部分对话后再试。',
          413,
          '{"error":"official_ai_payload_too_large"}',
        ),
      ),
      false,
    )
    assert.equal(
      isTransientApiError(
        new ApiRequestError('EXCEED_MAX_PAYLOAD_SIZE', 413),
      ),
      false,
    )
  })

  it('does not retry official AI account or upstream quota', () => {
    assert.equal(
      isTransientApiError(
        new ApiRequestError(
          '当前账号的官方 AI 已用完。请在设置 → 用户中查看，或改用自备密钥。',
          402,
          '{"error":"quota_exceeded"}',
        ),
      ),
      false,
    )
    assert.equal(
      isTransientApiError(
        new ApiRequestError(
          '官方 AI 暂时不可用，并非当前账号已用完。请稍后重试，或改用自备密钥。',
          503,
          '{"error":"official_ai_upstream_quota"}',
        ),
      ),
      false,
    )
  })

  it('does not retry official AI client timeout (504 official_ai_timeout)', () => {
    assert.equal(
      isTransientApiError(
        new ApiRequestError(
          '官方 AI 响应超时或中断，请稍后重试。',
          504,
          '{"error":"official_ai_timeout"}',
        ),
      ),
      false,
    )
    assert.equal(
      isTransientApiError(
        new ApiRequestError(
          'Official AI timed out or was interrupted. Please try again shortly.',
          504,
          '{"error":"official_ai_timeout"}',
        ),
      ),
      false,
    )
  })

  it('still retries a short official-proxy Failed to fetch (status 0)', () => {
    assert.equal(
      isTransientApiError(
        new ApiRequestError(
          '无法连接 Sepzok LLM 代理 https://example.tcloudbase.com/pocket-api（Failed to fetch）',
          0,
        ),
      ),
      true,
    )
  })

  it('does not retry official AI HTTP-budget timeout (would stack 270s calls)', () => {
    assert.equal(
      isTransientApiError(
        new ApiRequestError(
          '官方 AI 响应超时或中断，请稍后重试。',
          504,
          '{"error":"official_ai_timeout"}',
        ),
      ),
      false,
    )
  })
})

describe('transientBackoffMs', () => {
  it('uses ladder then clamps', () => {
    assert.equal(transientBackoffMs(1), 2000)
    assert.equal(transientBackoffMs(2), 6000)
    assert.equal(transientBackoffMs(3), 12000)
    assert.equal(transientBackoffMs(99), 12000)
    assert.notEqual(transientBackoffMs(1), 800)
  })

  it('exposes max attempts constant', () => {
    assert.equal(AGENT_TRANSIENT_MAX_ATTEMPTS, 4)
  })
})

describe('composeTimeoutSignal', () => {
  it('aborts after the deadline and reports timedOut', async () => {
    const composed = composeTimeoutSignal(undefined, 30)
    await assert.rejects(
      () =>
        new Promise((_, reject) => {
          composed.signal.addEventListener('abort', () => {
            reject(new DOMException('Aborted', 'AbortError'))
          })
        }),
      (err: unknown) =>
        err instanceof DOMException && err.name === 'AbortError',
    )
    assert.equal(composed.timedOut(), true)
    composed.clear()
  })

  it('follows parent abort without marking timedOut', async () => {
    const parent = new AbortController()
    const composed = composeTimeoutSignal(parent.signal, 60_000)
    parent.abort()
    assert.equal(composed.signal.aborted, true)
    assert.equal(composed.timedOut(), false)
    composed.clear()
  })

  it('exposes a turn timeout above official buffered read', () => {
    assert.ok(AGENT_LLM_TURN_TIMEOUT_MS >= 260_000)
    assert.match(agentLlmTimeoutMessage(), /超时/)
  })
})

describe('sleepAbortable', () => {
  it('resolves after delay', async () => {
    const t0 = Date.now()
    await sleepAbortable(20)
    assert.ok(Date.now() - t0 >= 15)
  })

  it('rejects when already aborted', async () => {
    const ac = new AbortController()
    ac.abort()
    await assert.rejects(
      () => sleepAbortable(1000, ac.signal),
      (err: unknown) =>
        err instanceof DOMException && err.name === 'AbortError',
    )
  })
})
