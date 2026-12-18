/**
 * Pull peer-mic PCM by polling the existing snapshot method.
 * The request body carries a byte cursor, never audio.
 * Chunks larger than the inline cap are not forwarded.
 */
import { INLINE_DELIVERY_MAX_BYTES } from '../../../../src/lib/meshBridge.ts'

export const PEER_MIC_CHUNK_MAX_BYTES = 16_000

export type PeerMicRpc = (body: Record<string, unknown>) => Promise<{
  ok: boolean
  body: Record<string, unknown>
}>

export function peerMicSnapshotRequest(
  sessionId: string,
  sinceByte: number,
): Record<string, unknown> {
  return {
    sessionId,
    sinceByte,
    maxBytes: PEER_MIC_CHUNK_MAX_BYTES,
  }
}

export async function consumePeerMicSnapshot(opts: {
  rpc: PeerMicRpc
  sessionId: string
  sinceByte: number
  onChunk: (pcmBase64: string, sampleRate: number) => void
}): Promise<{ sinceByte: number; forwarded: boolean }> {
  const req = peerMicSnapshotRequest(opts.sessionId, opts.sinceByte)
  const env = await opts.rpc(req)
  if (!env.ok || env.body.chunk !== true) {
    return { sinceByte: opts.sinceByte, forwarded: false }
  }
  const inline = typeof env.body.pcmBase64 === 'string' ? env.body.pcmBase64 : ''
  const pcm = inline
    ? inline
    : typeof env.body.deliveryHandle === 'string'
      ? await (
          await import('../../../../src/lib/meshBridge.ts')
        ).readDeliveredBlob(env.body, 'pcmBase64')
      : ''
  const next =
    typeof env.body.nextByte === 'number' ? env.body.nextByte : opts.sinceByte
  if (!pcm || (inline && pcm.length > INLINE_DELIVERY_MAX_BYTES)) {
    return { sinceByte: next, forwarded: false }
  }
  const sampleRate =
    typeof env.body.sampleRate === 'number' ? env.body.sampleRate : 16_000
  opts.onChunk(pcm, sampleRate)
  return { sinceByte: next, forwarded: true }
}
