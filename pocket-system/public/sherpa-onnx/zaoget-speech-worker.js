/* Sepzok first-party speech worker. SPDX-License-Identifier: MIT. See the repository LICENSE. */
/* global createOfflineTts, OfflineRecognizer */
'use strict'

importScripts('./sherpa-onnx-wasm-nodejs.js')
importScripts('./sherpa-onnx-asr.js')
importScripts('./sherpa-onnx-tts.js')
importScripts('./sherpa-onnx-wave.js')

let Module = null
let asr = null
let asrPackId = ''
let tts = null
let ttsPackId = ''

function post(msg) {
  self.postMessage(msg)
}

function mkdirDeep(path) {
  const parts = path.split('/').filter(Boolean)
  let cur = ''
  for (const part of parts) {
    cur += `/${part}`
    try {
      Module.FS.mkdir(cur)
    } catch {
      /* exists */
    }
  }
}

function writeFiles(root, files) {
  mkdirDeep(root)
  for (const [rel, bytes] of Object.entries(files)) {
    const path = `${root}/${rel}`.replace(/\/+/g, '/')
    const dir = path.slice(0, path.lastIndexOf('/'))
    if (dir) mkdirDeep(dir)
    Module.FS.writeFile(path, new Uint8Array(bytes))
  }
}

function decodeWav(audioBase64) {
  const raw = Uint8Array.from(atob(audioBase64), (c) => c.charCodeAt(0))
  if (typeof readWaveFromBinaryData === 'function') {
    return readWaveFromBinaryData(raw, Module)
  }
  throw new Error('缺少读波形接口')
}

function encodeWavBase64(samples, sampleRate) {
  const n = samples.length
  const buf = new ArrayBuffer(44 + n * 2)
  const view = new DataView(buf)
  const writeStr = (off, s) => {
    for (let i = 0; i < s.length; i++) view.setUint8(off + i, s.charCodeAt(i))
  }
  writeStr(0, 'RIFF')
  view.setUint32(4, 36 + n * 2, true)
  writeStr(8, 'WAVE')
  writeStr(12, 'fmt ')
  view.setUint32(16, 16, true)
  view.setUint16(20, 1, true)
  view.setUint16(22, 1, true)
  view.setUint32(24, sampleRate, true)
  view.setUint32(28, sampleRate * 2, true)
  view.setUint16(32, 2, true)
  view.setUint16(34, 16, true)
  writeStr(36, 'data')
  view.setUint32(40, n * 2, true)
  let off = 44
  for (let i = 0; i < n; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]))
    view.setInt16(off, s < 0 ? s * 0x8000 : s * 0x7fff, true)
    off += 2
  }
  const bytes = new Uint8Array(buf)
  let bin = ''
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i])
  return btoa(bin)
}

async function ensureModule(wasm) {
  if (Module) return
  const factory = self.Module || self.createSherpaOnnxModule
  if (typeof factory !== 'function') throw new Error('缺少 sherpa WASM 工厂')
  Module = await factory({
    wasmBinary: wasm,
    print: () => {},
    printErr: () => {},
  })
}

function loadAsr(packId, files, paths) {
  const root = `/models/${packId}`
  writeFiles(root, files)
  if (asr) {
    try {
      asr.free()
    } catch {
      /* ignore */
    }
  }
  asr = new OfflineRecognizer(
    {
      featConfig: { sampleRate: 16000, featureDim: 80 },
      modelConfig: {
        paraformer: { model: `${root}/${paths.model}` },
        tokens: `${root}/${paths.tokens}`,
        numThreads: 1,
        debug: 0,
        provider: 'cpu',
      },
    },
    Module,
  )
  asrPackId = packId
}

function loadTts(packId, files, paths) {
  const root = `/models/${packId}`
  writeFiles(root, files)
  if (tts) {
    try {
      tts.free()
    } catch {
      /* ignore */
    }
  }
  tts = createOfflineTts(Module, {
    model: {
      vits: {
        model: `${root}/${paths.model}`,
        tokens: `${root}/${paths.tokens}`,
        lexicon: `${root}/${paths.lexicon}`,
        dataDir: '',
      },
      numThreads: 1,
      debug: 0,
      provider: 'cpu',
    },
    ruleFsts: [`${root}/${paths.phone}`, `${root}/${paths.date}`, `${root}/${paths.number}`].join(
      ',',
    ),
    maxNumSentences: 1,
  })
  ttsPackId = packId
}

self.onmessage = async (ev) => {
  const msg = ev.data || {}
  const requestId = msg.requestId || ''
  try {
    if (msg.type === 'init') {
      await ensureModule(msg.wasm)
      post({ type: 'inited', requestId })
      return
    }
    if (!Module) throw new Error('engine_not_installed')
    if (msg.type === 'load') {
      if (msg.kind === 'asr') loadAsr(msg.packId, msg.files, msg.paths)
      else loadTts(msg.packId, msg.files, msg.paths)
      post({ type: 'loaded', requestId, packId: msg.packId, asrPackId, ttsPackId })
      return
    }
    if (msg.type === 'unload') {
      if (msg.packId === asrPackId && asr) {
        asr.free()
        asr = null
        asrPackId = ''
      }
      if (msg.packId === ttsPackId && tts) {
        tts.free()
        tts = null
        ttsPackId = ''
      }
      post({ type: 'unloaded', requestId, packId: msg.packId, asrPackId, ttsPackId })
      return
    }
    if (msg.type === 'recognize') {
      if (!asr || asrPackId !== msg.packId) throw new Error('pack_not_loaded')
      const wave = decodeWav(msg.audioBase64)
      const stream = asr.createStream()
      stream.acceptWaveform(wave.sampleRate, wave.samples)
      asr.decode(stream)
      const result = asr.getResult(stream)
      stream.free()
      post({ type: 'recognized', requestId, text: String(result.text || '') })
      return
    }
    if (msg.type === 'speak') {
      if (!tts || ttsPackId !== msg.packId) throw new Error('pack_not_loaded')
      const audio = tts.generate({
        text: String(msg.text || ''),
        sid: 0,
        speed: typeof msg.speed === 'number' ? msg.speed : 1,
      })
      post({
        type: 'spoken',
        requestId,
        audioBase64: encodeWavBase64(audio.samples, audio.sampleRate),
        mimeType: 'audio/wav',
      })
      return
    }
    throw new Error(`未知方法：${msg.type}`)
  } catch (err) {
    post({
      type: 'error',
      requestId,
      error: err instanceof Error ? err.message : String(err),
      code: String(err && err.message === 'unsupported_on_browser' ? 'unsupported_on_browser' : 'ondevice_speech'),
    })
  }
}
