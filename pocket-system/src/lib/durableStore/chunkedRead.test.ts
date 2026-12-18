import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { readChunkedBytes, type ChunkPart, type ChunkStat } from './chunkedRead.ts'

function b64(text: string): string {
  return Buffer.from(text, 'utf8').toString('base64')
}

describe('readChunkedBytes', () => {
  it('retries when a later stat shows the file grew inside the requested max', async () => {
    let reads = 0
    const body = 'abcdefgh'
    const bytes = await readChunkedBytes(
      async (): Promise<ChunkStat> => ({ size: reads === 0 ? 4 : body.length }),
      async (offset, max): Promise<ChunkPart> => {
        reads += 1
        const slice = Buffer.from(body, 'utf8').subarray(offset, offset + max)
        return {
          b64: slice.toString('base64'),
          eof: offset + slice.length >= body.length,
        }
      },
    )
    assert.equal(new TextDecoder().decode(bytes!), body)
    assert.ok(reads >= 2)
  })

  it('retries when the chunk is longer than the stat size', async () => {
    let phase = 0
    const body = 'abcdefgh'
    const bytes = await readChunkedBytes(
      async (): Promise<ChunkStat> => ({ size: phase === 0 ? 4 : body.length }),
      async (): Promise<ChunkPart> => {
        phase = 1
        return { b64: b64(body), eof: true }
      },
    )
    assert.equal(new TextDecoder().decode(bytes!), body)
  })

  it('throws instead of returning a short buffer when the file never settles', async () => {
    await assert.rejects(
      () =>
        readChunkedBytes(
          async () => ({ size: 4 }),
          async () => ({ b64: b64('abcdefgh'), eof: true }),
        ),
      /durable file changed while reading/,
    )
  })

  it('returns null for a missing path and empty bytes for an empty file', async () => {
    assert.equal(
      await readChunkedBytes(
        async () => ({ missing: true }),
        async () => ({ b64: b64('nope'), eof: true }),
      ),
      null,
    )
    const empty = await readChunkedBytes(
      async () => ({ size: 0 }),
      async () => {
        throw new Error('empty file must not be read')
      },
    )
    assert.equal(empty?.length, 0)
  })
})
