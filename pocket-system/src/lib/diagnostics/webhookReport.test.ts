import assert from 'node:assert/strict'
import { afterEach, describe, it } from 'node:test'
import { setLocaleForTests } from '../i18n/runtime.ts'
import {
  pingDiagnosticWebhook,
  postDiagnosticWebhook,
  WebhookReportError,
} from './webhookReport.ts'

const originalFetch = globalThis.fetch

afterEach(() => {
  globalThis.fetch = originalFetch
})

describe('postDiagnosticWebhook', () => {
  it('refuses empty url', async () => {
    setLocaleForTests('zh-CN')
    await assert.rejects(
      () => postDiagnosticWebhook('', { format: 'pocket-diagnostic-v1' }),
      (err: unknown) =>
        err instanceof WebhookReportError && /未配置/.test(err.message),
    )
  })

  it('refuses invalid url without calling fetch', async () => {
    let called = false
    globalThis.fetch = (async () => {
      called = true
      return new Response('ok', { status: 200 })
    }) as typeof fetch
    await assert.rejects(
      () => postDiagnosticWebhook('ftp://bad.example/x', { a: 1 }),
      WebhookReportError,
    )
    assert.equal(called, false)
  })

  it('POSTs json and succeeds on 2xx', async () => {
    const calls: Array<{ url: string; init?: RequestInit }> = []
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      calls.push({ url: String(input), init })
      return new Response('ok', { status: 200 })
    }) as typeof fetch

    await postDiagnosticWebhook('https://hooks.example.com/p', {
      format: 'pocket-diagnostic-v1',
      issues: [],
    })

    assert.equal(calls.length, 1)
    assert.equal(calls[0]!.url, 'https://hooks.example.com/p')
    assert.equal(calls[0]!.init?.method, 'POST')
    const headers = calls[0]!.init?.headers as Record<string, string>
    assert.equal(headers['Content-Type'], 'application/json')
    assert.match(String(calls[0]!.init?.body), /pocket-diagnostic-v1/)
  })

  it('throws on non-2xx', async () => {
    globalThis.fetch = (async () =>
      new Response('nope', { status: 500 })) as typeof fetch
    await assert.rejects(
      () => postDiagnosticWebhook('https://hooks.example.com/p', {}),
      (err: unknown) =>
        err instanceof WebhookReportError &&
        err.status === 500 &&
        /HTTP 500/.test(err.message),
    )
  })

  it('throws on network failure', async () => {
    setLocaleForTests('zh-CN')
    globalThis.fetch = (async () => {
      throw new Error('offline')
    }) as typeof fetch
    await assert.rejects(
      () => postDiagnosticWebhook('https://hooks.example.com/p', {}),
      (err: unknown) =>
        err instanceof WebhookReportError && /网络错误/.test(err.message),
    )
  })
})

describe('pingDiagnosticWebhook', () => {
  it('sends ping payload', async () => {
    let body = ''
    globalThis.fetch = (async (_u, init) => {
      body = String(init?.body || '')
      return new Response('ok', { status: 200 })
    }) as typeof fetch
    await pingDiagnosticWebhook('https://hooks.example.com/p')
    assert.match(body, /pocket-diagnostic-ping/)
  })
})
