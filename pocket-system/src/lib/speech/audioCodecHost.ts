import { base64ToBytes, bytesToArrayBuffer, bytesToBase64 } from './audioCodec.ts'
import type {
  AudioCodecJob,
  AudioCodecRequest,
  AudioCodecResponse,
} from './audioCodec.worker.ts'

type Pending = {
  resolve: (value: AudioCodecResponse) => void
  reject: (err: Error) => void
}

let worker: Worker | null = null
let workerFailed = false
let nextId = 1
const pending = new Map<number, Pending>()

function canUseAudioWorker(): boolean {
  return (
    !workerFailed &&
    typeof window !== 'undefined' &&
    typeof Worker === 'function'
  )
}

function rejectAll(err: Error): void {
  for (const item of pending.values()) item.reject(err)
  pending.clear()
}

function ensureWorker(): Worker | null {
  if (!canUseAudioWorker()) return null
  if (worker) return worker
  try {
    const next = new Worker(new URL('./audioCodec.worker.ts', import.meta.url), {
      type: 'module',
    })
    next.onmessage = (ev: MessageEvent<AudioCodecResponse>) => {
      const msg = ev.data
      const item = pending.get(msg.id)
      if (!item) return
      pending.delete(msg.id)
      item.resolve(msg)
    }
    next.onerror = () => {
      workerFailed = true
      rejectAll(new Error('audio worker failed'))
      try {
        next.terminate()
      } catch {
        /* ignore */
      }
      worker = null
    }
    worker = next
    return next
  } catch {
    workerFailed = true
    return null
  }
}

function request(msg: AudioCodecJob): Promise<AudioCodecResponse> {
  const w = ensureWorker()
  if (!w) return Promise.reject(new Error('audio worker unavailable'))
  const id = nextId++
  const payload = { ...msg, id } as AudioCodecRequest
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject })
    if (payload.op === 'encode') {
      w.postMessage(payload, [payload.bytes])
    } else {
      w.postMessage(payload)
    }
  })
}

export async function decodeAudioBase64(b64: string): Promise<ArrayBuffer> {
  const raw = String(b64 || '')
  if (!raw) return new ArrayBuffer(0)
  try {
    const msg = await request({ op: 'decode', b64: raw })
    if ('error' in msg) throw new Error(msg.error)
    if ('buf' in msg) return msg.buf
  } catch {
    /* sync fallback keeps playback working without a worker */
  }
  return bytesToArrayBuffer(base64ToBytes(raw))
}

export async function encodeAudioBase64(bytes: Uint8Array): Promise<string> {
  if (!bytes.length) return ''
  const copy = bytesToArrayBuffer(bytes)
  try {
    const msg = await request({ op: 'encode', bytes: copy })
    if ('error' in msg) throw new Error(msg.error)
    if ('b64' in msg) return msg.b64
  } catch {
    /* sync fallback */
  }
  return bytesToBase64(bytes)
}

export async function createPlayableAudioUrl(
  audioBase64: string,
  mimeType: string,
): Promise<{ url: string; revoke: () => void }> {
  const mime = mimeType || 'audio/wav'
  const buf = await decodeAudioBase64(audioBase64)
  if (
    typeof Blob === 'function' &&
    typeof URL !== 'undefined' &&
    typeof URL.createObjectURL === 'function'
  ) {
    const url = URL.createObjectURL(new Blob([buf], { type: mime }))
    return {
      url,
      revoke: () => {
        URL.revokeObjectURL(url)
      },
    }
  }
  return {
    url: `data:${mime};base64,${audioBase64}`,
    revoke: () => {},
  }
}
