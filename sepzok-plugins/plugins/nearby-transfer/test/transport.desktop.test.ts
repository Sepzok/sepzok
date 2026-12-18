import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { afterEach, describe, it } from 'node:test'
import { __createDevHostTransportForTests } from '../web/packageTransfer/transport.ts'

function jsonOk(body: Record<string, unknown>, ok = true): Response {
  return {
    ok,
    status: ok ? 200 : 404,
    json: async () => body,
  } as Response
}

describe('dev-host nearby availability', () => {
  const origFetch = globalThis.fetch

  afterEach(() => {
    globalThis.fetch = origFetch
  })

  it('is unavailable when nearby host is up but sepzok-data is not', async () => {
    globalThis.fetch = (async (input: RequestInfo | URL) => {
      const url = String(input)
      if (url.includes('/__sepzok_nearby/ok')) return jsonOk({ ok: true })
      if (url.includes('/__sepzok_data/ok')) return jsonOk({ ok: false }, false)
      throw new Error(`unexpected fetch ${url}`)
    }) as typeof fetch
    assert.equal(await __createDevHostTransportForTests().isAvailable(), false)
  })

  it('is available only when both nearby and sepzok-data answer ok', async () => {
    globalThis.fetch = (async (input: RequestInfo | URL) => {
      const url = String(input)
      if (url.includes('/__sepzok_nearby/ok')) return jsonOk({ ok: true })
      if (url.includes('/__sepzok_data/ok')) return jsonOk({ ok: true })
      throw new Error(`unexpected fetch ${url}`)
    }) as typeof fetch
    assert.equal(await __createDevHostTransportForTests().isAvailable(), true)
  })
})

describe('native nearby transfer permission sites', () => {
  const src = readFileSync(
    new URL('../web/packageTransfer/transport.ts', import.meta.url),
    'utf8',
  )

  it('NSD start methods request nearby_wifi; pickFiles and isAvailable do not', () => {
    for (const method of [
      'startSend',
      'startPick',
      'joinReceive',
      'startPresence',
      'startSendFiles',
      'offerToPeer',
      'respondOffer',
    ]) {
      const idx = src.indexOf(`async ${method}(`)
      assert.ok(idx > 0, method)
      const slice = src.slice(idx, idx + 280)
      assert.match(slice, /ensureHostPermission\('nearby_wifi'\)/)
    }
    const pick = src.slice(src.indexOf('async pickFiles('), src.indexOf('async startSendFiles('))
    assert.doesNotMatch(pick, /ensureHostPermission/)
    const available = src.slice(
      src.indexOf('async isAvailable()'),
      src.indexOf('async startSend(input)'),
    )
    assert.doesNotMatch(available, /ensureHostPermission/)
  })
})
