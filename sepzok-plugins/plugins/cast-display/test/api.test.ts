import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { createDisplayClient, createFetchDisplayRequest } from '../web/displayCast/api.ts'
import { PACKAGE_CHUNK_CHARS } from '../web/displayCast/room.ts'

const TINY_PKG = JSON.stringify({
  format: 'zaoget-app',
  version: 1,
  app: { name: '展板', files: { 'index.html': '<p>ok</p>' } },
})

describe('display client package upload', () => {
  it('sends begin, chunks, and commit instead of a single PUT', async () => {
    const calls: { path: string; body: Record<string, unknown> }[] = []
    const client = createDisplayClient('https://example.invalid', async (path, init) => {
      const body = init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : {}
      calls.push({ path, body })
      if (path.endsWith('/package/begin')) {
        return { status: 200, data: { uploadId: 'u1', chunkSize: PACKAGE_CHUNK_CHARS } }
      }
      if (path.endsWith('/package/chunk') || path.endsWith('/package/commit')) {
        return { status: 200, data: { ok: true, appName: '展板' } }
      }
      return { status: 500, data: { message: path } }
    })
    const bulky = TINY_PKG.replace('<p>ok</p>', `<p>${'x'.repeat(PACKAGE_CHUNK_CHARS * 2 + 80)}</p>`)
    const ratios: number[] = []
    const out = await client.putPackage({
      code: 'abcd1234',
      claimToken: 'claim',
      packageText: bulky,
      appName: '展板',
      onProgress: (progress) => ratios.push(progress.ratio),
    })
    assert.equal(out.appName, '展板')
    assert.equal(calls[0]?.path, '/v1/display/r/abcd1234/package/begin')
    const chunks = calls.filter((row) => row.path.endsWith('/package/chunk'))
    assert.ok(chunks.length >= 3)
    assert.ok(chunks.every((row) => String(row.body.data).length <= PACKAGE_CHUNK_CHARS))
    assert.equal(chunks.map((row) => row.body.data).join(''), bulky)
    assert.ok(calls.at(-1)?.path.endsWith('/package/commit'))
    assert.equal(
      calls.some((row) => row.path.endsWith('/package') && !row.path.includes('/package/')),
      false,
    )
    assert.equal(ratios[0], 0)
    assert.equal(ratios.at(-1), 1)
    assert.ok(ratios.length >= 4)
  })

  it('maps a dropped fetch to a Chinese error', async () => {
    const original = globalThis.fetch
    globalThis.fetch = async () => {
      throw new TypeError('Failed to fetch')
    }
    try {
      const requestFn = createFetchDisplayRequest('https://example.invalid')
      await assert.rejects(() => requestFn('/v1/display/rooms'), /连不上大屏/)
    } finally {
      globalThis.fetch = original
    }
  })
})
