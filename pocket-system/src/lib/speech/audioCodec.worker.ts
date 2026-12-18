import { base64ToBytes, bytesToArrayBuffer, bytesToBase64 } from './audioCodec.ts'

export type AudioCodecJob =
  | { op: 'decode'; b64: string }
  | { op: 'encode'; bytes: ArrayBuffer }

export type AudioCodecRequest = AudioCodecJob & { id: number }

export type AudioCodecResponse =
  | { id: number; buf: ArrayBuffer }
  | { id: number; b64: string }
  | { id: number; error: string }

type WorkerScope = {
  onmessage: ((ev: MessageEvent<AudioCodecRequest>) => void) | null
  postMessage(message: AudioCodecResponse, transfer?: Transferable[]): void
}

const worker = self as unknown as WorkerScope

worker.onmessage = (ev: MessageEvent<AudioCodecRequest>) => {
  const msg = ev.data
  try {
    if (msg.op === 'decode') {
      const buf = bytesToArrayBuffer(base64ToBytes(msg.b64))
      worker.postMessage({ id: msg.id, buf }, [buf])
      return
    }
    const b64 = bytesToBase64(new Uint8Array(msg.bytes))
    worker.postMessage({ id: msg.id, b64 })
  } catch (err) {
    const error = err instanceof Error ? err.message : String(err ?? 'codec failed')
    worker.postMessage({ id: msg.id, error })
  }
}
