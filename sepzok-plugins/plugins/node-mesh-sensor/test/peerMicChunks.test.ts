import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { INLINE_DELIVERY_MAX_BYTES } from '../../../src/lib/meshBridge.ts'
import {
  consumePeerMicSnapshot,
  peerMicSnapshotRequest,
} from '../web/speech/peerMicChunks.ts'

describe('peer mic chunk pull', () => {
  it('requests a byte cursor and never puts audio in the request', () => {
    const req = peerMicSnapshotRequest('sess-1', 320)
    assert.equal(req.sessionId, 'sess-1')
    assert.equal(req.sinceByte, 320)
    assert.equal(req.maxBytes, 16000)
    assert.equal('audioBase64' in req, false)
    assert.equal('pcmBase64' in req, false)
  })

  it('forwards a small pcm chunk and advances the cursor', async () => {
    let seen: Record<string, unknown> | null = null
    const chunks: string[] = []
    const next = await consumePeerMicSnapshot({
      sessionId: 'sess-1',
      sinceByte: 0,
      rpc: async (body) => {
        seen = body
        return {
          ok: true,
          body: {
            chunk: true,
            pcmBase64: 'AAAA',
            nextByte: 4,
            sampleRate: 16000,
          },
        }
      },
      onChunk: (pcm) => chunks.push(pcm),
    })
    assert.deepEqual(seen, peerMicSnapshotRequest('sess-1', 0))
    assert.deepEqual(chunks, ['AAAA'])
    assert.equal(next.forwarded, true)
    assert.equal(next.sinceByte, 4)
  })

  it('does not forward an oversized snapshot body', async () => {
    const chunks: string[] = []
    const huge = 'A'.repeat(INLINE_DELIVERY_MAX_BYTES + 8)
    const next = await consumePeerMicSnapshot({
      sessionId: 'sess-1',
      sinceByte: 0,
      rpc: async () => ({
        ok: true,
        body: { chunk: true, pcmBase64: huge, nextByte: 99 },
      }),
      onChunk: (pcm) => chunks.push(pcm),
    })
    assert.deepEqual(chunks, [])
    assert.equal(next.forwarded, false)
    assert.equal(next.sinceByte, 99)
  })
})
