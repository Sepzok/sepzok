import { dispatchHostCustomEvent } from '../../bridgeChannel.ts'
import { extractTarBz2, sha256Hex } from './archiveTarBz2.ts'
import { canUseBrowserSpeechInfer } from './browserCapable.ts'
import {
  deleteStoredSpeechEngine,
  deleteStoredSpeechPack,
  listStoredSpeechPackIds,
  readStoredSpeechEngine,
  readStoredSpeechPack,
  storedPackToFileMap,
  writeStoredSpeechEngine,
  writeStoredSpeechPack,
} from './browserStore.ts'
import {
  SPEECH_ENGINE_PACK_ID,
  SPEECH_ENGINE_WASM_BYTES,
  SPEECH_ENGINE_WASM_LOCAL_URL,
  SPEECH_ENGINE_WASM_SHA256,
  SPEECH_ENGINE_WASM_URL,
  SPEECH_ENGINE_WASM_VERSION,
} from '../speechBridge.generated.ts'
import {
  isBrowserSpeechInferId,
  resolveBrowserSpeechLayout,
  type SpeechFileMap,
} from '../speechBridge.generated.ts'
import { getSpeechPack, resolveSpeechPackDownloadUrl } from '../speechBridge.generated.ts'
import { ondeviceEngineByModality } from '../../capability/ondeviceEngines.generated.ts'

const speechEngine = ondeviceEngineByModality('speech')
const SPEECH_EVENT = 'sepzok-speech-ondevice-native'
/** Twin of guestSpeechPacks GUEST_SPEECH_GLUE; last entry is the worker body. */
const SPEECH_WASM_GLUE = speechEngine.wasmGlue.map((name) => `${speechEngine.wasmRoot}/${name}`)

type RpcEnvelope = {
  ok: boolean
  status: number
  body: Record<string, unknown>
}

let worker: Worker | null = null
let workerBlobUrl: string | null = null
let workerCreate: Promise<Worker> | null = null
let workerReady = false
let loadedAsrPackId = ''
let loadedTtsPackId = ''
let asrBusy = false
let ttsBusy = false
let installedPackIds: string[] = []
let engineInstalled = false
let snapshotReady = typeof indexedDB === 'undefined'
const pending = new Map<string, (msg: Record<string, unknown>) => void>()
const cancels = new Set<string>()

void hydrateSnapshot()

async function hydrateSnapshot(): Promise<void> {
  if (typeof indexedDB === 'undefined') {
    snapshotReady = true
    return
  }
  try {
    installedPackIds = await listStoredSpeechPackIds()
    engineInstalled = Boolean(await readStoredSpeechEngine())
  } catch {
    /* first paint */
  } finally {
    snapshotReady = true
    emit({ event: 'status' })
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new Event('sepzok-speech-ondevice-changed'))
    }
  }
}

function ok(body: Record<string, unknown> = {}): RpcEnvelope {
  return { ok: true, status: 200, body }
}

function err(status: number, error: string, code = 'ondevice_speech'): RpcEnvelope {
  return { ok: false, status, body: { error, code } }
}

function nextId(): string {
  return `${Date.now().toString(16)}-${Math.random().toString(16).slice(2)}`
}

function emit(ev: Record<string, unknown>): void {
  dispatchHostCustomEvent(SPEECH_EVENT, ev)
}

function packsBody(): Record<string, unknown> {
  return {
    packs: installedPackIds,
    loadedAsrPackId,
    loadedTtsPackId,
    asrStuck: false,
    ttsStuck: false,
    asrBusy,
    ttsBusy,
  }
}

function engineBody(): Record<string, unknown> {
  return {
    linked: true,
    installed: engineInstalled,
    available: true,
    version: SPEECH_ENGINE_WASM_VERSION,
    abi: 'wasm',
    bytes: SPEECH_ENGINE_WASM_BYTES,
  }
}

function attachWorkerHandlers(w: Worker): void {
  w.onmessage = (ev) => {
    const msg = (ev.data || {}) as Record<string, unknown>
    const requestId = typeof msg.requestId === 'string' ? msg.requestId : ''
    const fn = pending.get(requestId)
    if (fn) {
      pending.delete(requestId)
      fn(msg)
    }
  }
  w.onerror = (ev) => {
    emit({
      event: 'error',
      phase: 'error',
      error: ev.message || 'speech worker failed',
      code: 'ondevice_speech',
    })
  }
}

function terminateWorker(): void {
  try {
    worker?.terminate()
  } catch {
    /* ignore */
  }
  worker = null
  workerCreate = null
  workerReady = false
  if (workerBlobUrl) {
    try {
      URL.revokeObjectURL(workerBlobUrl)
    } catch {
      /* ignore */
    }
    workerBlobUrl = null
  }
}

async function fetchText(url: string): Promise<string> {
  const res = await fetch(url)
  if (!res.ok) throw new Error(`语音脚本加载失败 ${res.status}`)
  return res.text()
}

/**
 * Custom WKURLSchemeHandler origins cannot load Workers from path URLs.
 * Same blob Worker pattern as displayCast guestSpeechHost.
 */
async function createBlobWorker(): Promise<Worker> {
  const texts = await Promise.all(SPEECH_WASM_GLUE.map((url) => fetchText(url)))
  const glue = texts.slice(0, -1)
  const workerText = texts[texts.length - 1] || ''
  const src =
    glue.join('\n;\n') +
    '\n' +
    String(workerText).replace(/importScripts\([^)]*\)/g, '')
  const blob = new Blob([src], { type: 'text/javascript' })
  const url = URL.createObjectURL(blob)
  try {
    const w = new Worker(url)
    workerBlobUrl = url
    attachWorkerHandlers(w)
    return w
  } catch (err) {
    URL.revokeObjectURL(url)
    throw err
  }
}

async function ensureWorker(): Promise<Worker> {
  if (worker) return worker
  if (!workerCreate) {
    workerCreate = createBlobWorker()
      .then((w) => {
        worker = w
        workerCreate = null
        return w
      })
      .catch((err) => {
        workerCreate = null
        terminateWorker()
        throw err
      })
  }
  return workerCreate
}

function callWorker(msg: Record<string, unknown>): Promise<Record<string, unknown>> {
  const requestId = typeof msg.requestId === 'string' ? msg.requestId : nextId()
  const payload = { ...msg, requestId }
  return new Promise((resolve, reject) => {
    pending.set(requestId, (reply) => {
      if (reply.type === 'error') {
        reject(
          Object.assign(new Error(String(reply.error || 'ondevice_speech')), {
            code: String(reply.code || 'ondevice_speech'),
          }),
        )
        return
      }
      resolve(reply)
    })
    void ensureWorker()
      .then((w) => {
        w.postMessage(payload)
      })
      .catch((err) => {
        pending.delete(requestId)
        reject(
          Object.assign(new Error(err instanceof Error ? err.message : String(err)), {
            code: 'ondevice_speech',
          }),
        )
      })
  })
}

async function ensureEngineInWorker(): Promise<void> {
  if (workerReady) return
  const engine = await readStoredSpeechEngine()
  if (!engine) throw Object.assign(new Error('还没有语音引擎。'), { code: 'engine_not_installed' })
  await callWorker({ type: 'init', wasm: engine.wasm })
  workerReady = true
}

function fileMapToTransfer(files: SpeechFileMap): Record<string, ArrayBuffer> {
  const out: Record<string, ArrayBuffer> = {}
  for (const [path, bytes] of Object.entries(files)) {
    out[path] = bytes.slice().buffer
  }
  return out
}

async function downloadBytes(
  urls: string[],
  packId: string,
  requestId: string,
  expectedSha: string,
  expectedBytes: number,
): Promise<Uint8Array> {
  let lastErr = '下载失败'
  for (const url of urls) {
    if (cancels.has(packId)) {
      cancels.delete(packId)
      throw new Error('已取消')
    }
    try {
      const res = await fetch(url)
      if (!res.ok) {
        lastErr = `下载失败 ${res.status}`
        continue
      }
      const reader = res.body?.getReader()
      const chunks: Uint8Array[] = []
      let received = 0
      const total = Number(res.headers.get('content-length') || expectedBytes || 0)
      if (!reader) {
        const buf = new Uint8Array(await res.arrayBuffer())
        emit({
          event: 'progress',
          packId,
          requestId,
          received: buf.byteLength,
          total: buf.byteLength,
        })
        const sha = await sha256Hex(buf)
        if (sha !== expectedSha) throw new Error('模型校验失败')
        cancels.delete(packId)
        return buf
      }
      while (true) {
        if (cancels.has(packId)) throw new Error('已取消')
        const { done, value } = await reader.read()
        if (done) break
        if (value) {
          chunks.push(value)
          received += value.byteLength
          emit({ event: 'progress', packId, requestId, received, total })
        }
      }
      const buf = new Uint8Array(received)
      let off = 0
      for (const c of chunks) {
        buf.set(c, off)
        off += c.byteLength
      }
      const sha = await sha256Hex(buf)
      if (sha !== expectedSha) throw new Error('模型校验失败')
      cancels.delete(packId)
      return buf
    } catch (err) {
      lastErr = err instanceof Error ? err.message : String(err)
      if (lastErr === '已取消' || cancels.has(packId)) {
        cancels.delete(packId)
        throw new Error('已取消')
      }
    }
  }
  cancels.delete(packId)
  throw new Error(lastErr)
}

async function downloadEngine(requestId: string): Promise<void> {
  // Prefer IPA / Vite public copy (bundled engine); hosted URL is fallback.
  const buf = await downloadBytes(
    [SPEECH_ENGINE_WASM_LOCAL_URL, SPEECH_ENGINE_WASM_URL],
    SPEECH_ENGINE_PACK_ID,
    requestId,
    SPEECH_ENGINE_WASM_SHA256,
    SPEECH_ENGINE_WASM_BYTES,
  )
  await writeStoredSpeechEngine({
    sha256: SPEECH_ENGINE_WASM_SHA256,
    version: SPEECH_ENGINE_WASM_VERSION,
    wasm: buf.slice().buffer,
  })
  engineInstalled = true
  workerReady = false
  emit({
    event: 'done',
    phase: 'done',
    packId: SPEECH_ENGINE_PACK_ID,
    requestId,
    ...engineBody(),
  })
}

async function downloadPack(packId: string, requestId: string): Promise<void> {
  if (!isBrowserSpeechInferId(packId)) {
    throw Object.assign(new Error('这台设备还不能用这个语音包。'), {
      code: 'unsupported_on_browser',
    })
  }
  const pack = getSpeechPack(packId)
  if (!pack) throw new Error('未知语音包')
  const resolved = resolveSpeechPackDownloadUrl(pack)
  if (!('url' in resolved)) {
    throw Object.assign(new Error('这个语音包没有下载地址。'), { code: 'missing_source' })
  }
  const urls = [resolved.url]
  const buf = await downloadBytes(urls, packId, requestId, pack.sha256, pack.bytes)
  const files = extractTarBz2(buf)
  resolveBrowserSpeechLayout(packId, files)
  const stored: Record<string, ArrayBuffer> = {}
  for (const [path, bytes] of Object.entries(files)) {
    stored[path] = bytes.slice().buffer
  }
  await writeStoredSpeechPack({ id: packId, sha256: pack.sha256, files: stored })
  if (!installedPackIds.includes(packId)) installedPackIds = [...installedPackIds, packId]
  emit({ event: 'done', phase: 'done', packId, requestId, ...packsBody() })
}

async function loadPack(packId: string, requestId: string): Promise<Record<string, unknown>> {
  if (!isBrowserSpeechInferId(packId)) {
    throw Object.assign(new Error('这台设备还不能用这个语音包。'), {
      code: 'unsupported_on_browser',
    })
  }
  const stored = await readStoredSpeechPack(packId)
  if (!stored || stored.sha256 !== getSpeechPack(packId)?.sha256) {
    throw Object.assign(new Error('还没有下载这个语音包。'), { code: 'pack_missing' })
  }
  await ensureEngineInWorker()
  const files = storedPackToFileMap(stored)
  const layout = resolveBrowserSpeechLayout(packId, files)
  const reply = await callWorker({
    type: 'load',
    kind: layout.kind,
    packId,
    paths: layout.paths,
    files: fileMapToTransfer(files),
    requestId,
  })
  loadedAsrPackId = typeof reply.asrPackId === 'string' ? reply.asrPackId : loadedAsrPackId
  loadedTtsPackId = typeof reply.ttsPackId === 'string' ? reply.ttsPackId : loadedTtsPackId
  return packsBody()
}

function startJob(packId: string, requestId: string, work: () => Promise<void>): RpcEnvelope {
  cancels.delete(packId)
  void work().catch((err) => {
    emit({
      event: 'error',
      phase: 'error',
      packId,
      requestId,
      error: err instanceof Error ? err.message : String(err),
      code: typeof err?.code === 'string' ? err.code : 'ondevice_speech',
    })
  })
  return ok({ started: true, requestId })
}

export function isBrowserSpeechHostReady(): boolean {
  return canUseBrowserSpeechInfer()
}

export function browserSpeechInferRpc(
  method: string,
  body: Record<string, unknown> = {},
): RpcEnvelope {
  if (!canUseBrowserSpeechInfer()) {
    return err(501, 'speechInferRpc unavailable')
  }
  const requestId = nextId()
  switch (method) {
    case 'engine':
    case 'available':
      if (!snapshotReady) return err(503, '正在读取本机语音。', 'snapshot_pending')
      return ok(engineBody())
    case 'packs':
      if (!snapshotReady) return err(503, '正在读取本机语音。', 'snapshot_pending')
      return ok(packsBody())
    case 'playStatus':
      return ok({ playing: false })
    case 'stopPlay':
      return ok({ stopped: true })
    case 'downloadEngine':
      return startJob(SPEECH_ENGINE_PACK_ID, requestId, () => downloadEngine(requestId))
    case 'cancelEngineDownload':
      cancels.add(SPEECH_ENGINE_PACK_ID)
      return ok({ cancelled: true })
    case 'removeEngine':
      void deleteStoredSpeechEngine().then(() => {
        engineInstalled = false
        terminateWorker()
      })
      engineInstalled = false
      return ok(engineBody())
    case 'download': {
      const packId = String(body.packId || '')
      return startJob(packId, requestId, () => downloadPack(packId, requestId))
    }
    case 'cancelDownload':
      cancels.add(String(body.packId || ''))
      return ok({ cancelled: true })
    case 'remove': {
      const packId = String(body.packId || '')
      void deleteStoredSpeechPack(packId)
      installedPackIds = installedPackIds.filter((id) => id !== packId)
      if (loadedAsrPackId === packId) loadedAsrPackId = ''
      if (loadedTtsPackId === packId) loadedTtsPackId = ''
      return ok(packsBody())
    }
    case 'load':
      return err(501, '请使用异步装包。', 'use_async')
    case 'loadAsync': {
      const packId = String(body.packId || '')
      void loadPack(packId, requestId)
        .then((status) => {
          emit({ event: 'load', phase: 'done', packId, requestId, ...status })
        })
        .catch((err) => {
          emit({
            event: 'load',
            phase: 'error',
            packId,
            requestId,
            error: err instanceof Error ? err.message : String(err),
            code: typeof err?.code === 'string' ? err.code : 'ondevice_speech',
          })
        })
      return ok({ started: true, requestId })
    }
    case 'unload': {
      const packId = String(body.packId || '')
      if (loadedAsrPackId === packId) loadedAsrPackId = ''
      if (loadedTtsPackId === packId) loadedTtsPackId = ''
      void callWorker({ type: 'unload', packId, requestId }).catch(() => undefined)
      return ok(packsBody())
    }
    case 'recognize':
    case 'recognizeAsync': {
      const packId = String(body.packId || '')
      if (!isBrowserSpeechInferId(packId)) {
        return err(501, '这台设备还不能用这个听写包。', 'unsupported_on_browser')
      }
      const run = async () => {
        asrBusy = true
        try {
          if (loadedAsrPackId !== packId) await loadPack(packId, nextId())
          await ensureEngineInWorker()
          const reply = await callWorker({
            type: 'recognize',
            packId,
            audioBase64: String(body.audioBase64 || ''),
            requestId,
          })
          return { text: String(reply.text || '') }
        } finally {
          asrBusy = false
        }
      }
      if (method === 'recognizeAsync') {
        void run()
          .then((result) => {
            emit({ event: 'recognize', phase: 'done', requestId, text: result.text })
          })
          .catch((err) => {
            emit({
              event: 'recognize',
              phase: 'error',
              requestId,
              error: err instanceof Error ? err.message : String(err),
              code: typeof err?.code === 'string' ? err.code : 'ondevice_speech',
            })
          })
        return ok({ started: true, requestId })
      }
      return err(501, '请使用异步听写。', 'use_async')
    }
    case 'speak':
    case 'speakAsync': {
      const packId = String(body.packId || '')
      if (!isBrowserSpeechInferId(packId)) {
        return err(501, '这台设备还不能用这个朗读包。', 'unsupported_on_browser')
      }
      const run = async () => {
        ttsBusy = true
        try {
          if (loadedTtsPackId !== packId) await loadPack(packId, nextId())
          await ensureEngineInWorker()
          const reply = await callWorker({
            type: 'speak',
            packId,
            text: String(body.text || ''),
            speed: body.speed,
            requestId,
          })
          return {
            audioBase64: String(reply.audioBase64 || ''),
            mimeType: 'audio/wav',
          }
        } finally {
          ttsBusy = false
        }
      }
      if (method === 'speakAsync') {
        void run()
          .then((result) => {
            emit({
              event: 'speak',
              phase: 'chunk',
              requestId,
              audioChunk: result.audioBase64,
              mimeType: result.mimeType,
            })
            emit({ event: 'speak', phase: 'done', requestId, mimeType: result.mimeType })
          })
          .catch((err) => {
            emit({
              event: 'speak',
              phase: 'error',
              requestId,
              error: err instanceof Error ? err.message : String(err),
              code: typeof err?.code === 'string' ? err.code : 'ondevice_speech',
            })
          })
        return ok({ started: true, requestId })
      }
      return err(501, '请使用异步朗读。', 'use_async')
    }
    default:
      return err(400, `未知语音推理方法：${method}`, 'unknown_method')
  }
}
