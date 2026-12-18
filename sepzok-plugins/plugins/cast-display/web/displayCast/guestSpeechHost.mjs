/**
 * Parent-page on-device speech for 投到大屏.
 * Downloads WASM + first-slice packs from official hosting; runs infer in a blob Worker.
 */
import { EXTRACT_TAR_BZ2_JS, SEEK_BZIP_BROWSER_JS } from './guestSpeechBzip.generated.js'
import { guestSpeechManifest } from './guestSpeechPacks.mjs'

function installGuestSpeechHost() {
  var CFG = GUEST_SPEECH_CFG
  var DB_NAME = 'sepzok-speech-ondevice'
  var PACK_STORE = 'packs'
  var ENGINE_STORE = 'engine'
  var ENGINE_KEY = 'wasm'
  var worker = null
  var pending = Object.create(null)
  var sessions = Object.create(null)
  var sessionSeq = 0
  var ready = false
  var asrPackId = ''
  var ttsPackId = ''
  var prepareGen = 0
  var abortCtl = null

  function nextId() {
    return Date.now().toString(16) + '-' + Math.random().toString(16).slice(2)
  }

  function sha256Hex(bytes) {
    return crypto.subtle.digest('SHA-256', bytes.slice().buffer).then(function (buf) {
      return Array.from(new Uint8Array(buf))
        .map(function (b) {
          return b.toString(16).padStart(2, '0')
        })
        .join('')
    })
  }

  function openDb() {
    return new Promise(function (resolve, reject) {
      var req = indexedDB.open(DB_NAME, 1)
      req.onupgradeneeded = function () {
        var db = req.result
        if (!db.objectStoreNames.contains(PACK_STORE)) db.createObjectStore(PACK_STORE)
        if (!db.objectStoreNames.contains(ENGINE_STORE)) db.createObjectStore(ENGINE_STORE)
      }
      req.onsuccess = function () {
        resolve(req.result)
      }
      req.onerror = function () {
        reject(req.error || new Error('打不开本地语音缓存'))
      }
    })
  }

  function idbGet(store, key) {
    return openDb().then(function (db) {
      return new Promise(function (resolve, reject) {
        var req = db.transaction(store).objectStore(store).get(key)
        req.onsuccess = function () {
          db.close()
          resolve(req.result || null)
        }
        req.onerror = function () {
          db.close()
          reject(req.error || new Error('读取语音缓存失败'))
        }
      })
    })
  }

  function idbPut(store, key, value) {
    return openDb().then(function (db) {
      return new Promise(function (resolve, reject) {
        var req = db.transaction(store, 'readwrite').objectStore(store).put(value, key)
        req.onsuccess = function () {
          db.close()
          resolve()
        }
        req.onerror = function () {
          db.close()
          reject(req.error || new Error('写入语音缓存失败'))
        }
      })
    })
  }

  function downloadBytes(url, expectedSha, expectedBytes, onProgress, signal) {
    return fetch(url, signal ? { signal: signal } : undefined).then(function (res) {
      if (!res.ok) throw new Error('下载失败 ' + res.status)
      var reader = res.body && res.body.getReader ? res.body.getReader() : null
      if (!reader) {
        return res.arrayBuffer().then(function (buf) {
          var bytes = new Uint8Array(buf)
          if (onProgress) onProgress(bytes.byteLength, expectedBytes || bytes.byteLength)
          return sha256Hex(bytes).then(function (sha) {
            if (sha !== expectedSha) throw new Error('模型校验失败')
            return bytes
          })
        })
      }
      var chunks = []
      var received = 0
      var total = Number(res.headers.get('content-length') || expectedBytes || 0)
      function pump() {
        return reader.read().then(function (part) {
          if (part.done) {
            var bytes = new Uint8Array(received)
            var off = 0
            for (var i = 0; i < chunks.length; i++) {
              bytes.set(chunks[i], off)
              off += chunks[i].byteLength
            }
            return sha256Hex(bytes).then(function (sha) {
              if (sha !== expectedSha) throw new Error('模型校验失败')
              return bytes
            })
          }
          if (part.value) {
            chunks.push(part.value)
            received += part.value.byteLength
            if (onProgress) onProgress(received, total || expectedBytes || received)
          }
          return pump()
        })
      }
      return pump()
    })
  }

  function fileName(path) {
    var parts = String(path || '').split(/[/\\]/)
    return parts[parts.length - 1] || path
  }

  function findNamed(files, names) {
    var keys = Object.keys(files)
    for (var i = 0; i < names.length; i++) {
      for (var k = 0; k < keys.length; k++) {
        if (fileName(keys[k]) === names[i]) return keys[k]
      }
    }
    return ''
  }

  function roleNames(pack, role) {
    var rows = (pack && pack.files) || []
    for (var i = 0; i < rows.length; i++) {
      if (rows[i].role === role && rows[i].names && rows[i].names.length) return rows[i].names
    }
    return []
  }

  function resolveAsrLayout(files) {
    var model = findNamed(files, roleNames(CFG.asr, 'model'))
    var tokens = findNamed(files, roleNames(CFG.asr, 'tokens'))
    if (!model || !tokens) throw new Error('找不到听写模型文件')
    return { model: model, tokens: tokens }
  }

  function resolveTtsLayout(files) {
    var rules = roleNames(CFG.tts, 'rules')
    var model = findNamed(files, roleNames(CFG.tts, 'model'))
    var tokens = findNamed(files, roleNames(CFG.tts, 'tokens'))
    var lexicon = findNamed(files, roleNames(CFG.tts, 'lexicon'))
    var phone = findNamed(files, rules.length ? [rules[0]] : [])
    var date = findNamed(files, rules.length > 1 ? [rules[1]] : [])
    var number = findNamed(files, rules.length > 2 ? [rules[2]] : [])
    if (!model || !tokens || !lexicon || !phone || !date || !number) {
      throw new Error('找不到朗读模型文件')
    }
    return {
      model: model,
      tokens: tokens,
      lexicon: lexicon,
      phone: phone,
      date: date,
      number: number,
    }
  }

  function filesToTransfer(files) {
    var out = {}
    Object.keys(files).forEach(function (path) {
      var bytes = files[path]
      out[path] = bytes.slice().buffer
    })
    return out
  }

  function callWorker(msg) {
    var requestId = msg.requestId || nextId()
    var payload = Object.assign({}, msg, { requestId: requestId })
    return new Promise(function (resolve, reject) {
      pending[requestId] = function (reply) {
        if (reply.type === 'error') {
          reject(new Error(String(reply.error || '语音推理失败')))
          return
        }
        resolve(reply)
      }
      worker.postMessage(payload)
    })
  }

  function ensureWorker(wasm, glueTexts, workerText) {
    if (worker) return Promise.resolve()
    var src =
      glueTexts.join('\n;\n') +
      '\n' +
      String(workerText || '').replace(/importScripts\([^)]*\)/g, '')
    var blob = new Blob([src], { type: 'text/javascript' })
    var url = URL.createObjectURL(blob)
    worker = new Worker(url)
    worker.onmessage = function (ev) {
      var msg = ev.data || {}
      var id = typeof msg.requestId === 'string' ? msg.requestId : ''
      var fn = pending[id]
      if (fn) {
        delete pending[id]
        fn(msg)
      }
    }
    return callWorker({ type: 'init', wasm: wasm }).catch(function (err) {
      try {
        worker.terminate()
      } catch (e) {}
      worker = null
      throw err
    })
  }

  function encodeWavPcmS16le(samples, sampleRate) {
    var pcmBytes = samples.byteLength
    var out = new Uint8Array(44 + pcmBytes)
    var view = new DataView(out.buffer)
    function ascii(o, s) {
      for (var i = 0; i < s.length; i++) view.setUint8(o + i, s.charCodeAt(i))
    }
    ascii(0, 'RIFF')
    view.setUint32(4, 36 + pcmBytes, true)
    ascii(8, 'WAVE')
    ascii(12, 'fmt ')
    view.setUint32(16, 16, true)
    view.setUint16(20, 1, true)
    view.setUint16(22, 1, true)
    view.setUint32(24, sampleRate, true)
    view.setUint32(28, sampleRate * 2, true)
    view.setUint16(32, 2, true)
    view.setUint16(34, 16, true)
    ascii(36, 'data')
    view.setUint32(40, pcmBytes, true)
    out.set(new Uint8Array(samples.buffer, samples.byteOffset, pcmBytes), 44)
    return out
  }

  function downsampleTo16k(input, fromRate) {
    var toRate = 16000
    if (!input.length || fromRate <= 0) return new Float32Array(0)
    if (fromRate === toRate) return input
    var ratio = fromRate / toRate
    var outLen = Math.max(1, Math.round(input.length / ratio))
    var out = new Float32Array(outLen)
    for (var i = 0; i < outLen; i++) {
      var start = Math.floor(i * ratio)
      var end = Math.min(input.length, Math.floor((i + 1) * ratio))
      var sum = 0
      var n = 0
      for (var j = start; j < end; j++) {
        sum += input[j] || 0
        n++
      }
      out[i] = n ? sum / n : input[start] || 0
    }
    return out
  }

  function floatToS16(input) {
    var out = new Int16Array(input.length)
    for (var i = 0; i < input.length; i++) {
      var x = Math.max(-1, Math.min(1, input[i] || 0))
      out[i] = x < 0 ? Math.round(x * 0x8000) : Math.round(x * 0x7fff)
    }
    return out
  }

  function bytesToB64(bytes) {
    var out = []
    var step = 0x8000
    for (var i = 0; i < bytes.length; i += step) {
      out.push(String.fromCharCode.apply(null, bytes.subarray(i, i + step)))
    }
    return btoa(out.join(''))
  }

  function encodeChunks(chunks, fromRate) {
    var total = 0
    for (var i = 0; i < chunks.length; i++) total += chunks[i].length
    var merged = new Float32Array(total)
    var off = 0
    for (var j = 0; j < chunks.length; j++) {
      merged.set(chunks[j], off)
      off += chunks[j].length
    }
    var down = downsampleTo16k(merged, fromRate)
    var pcm = floatToS16(down)
    var bytes = encodeWavPcmS16le(pcm, 16000)
    return {
      audioBase64: bytesToB64(bytes),
      format: 'wav',
      sampleRate: 16000,
      pcmBytes: pcm.byteLength,
    }
  }

  function startRecording() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      return Promise.reject(new Error('打不开麦克风'))
    }
    return navigator.mediaDevices
      .getUserMedia({ audio: { channelCount: 1 } })
      .then(function (stream) {
        var Ctx = window.AudioContext || window.webkitAudioContext
        var ctx = new Ctx()
        var resume = ctx.state === 'suspended' && ctx.resume ? ctx.resume() : Promise.resolve()
        return resume.then(function () {
          var src = ctx.createMediaStreamSource(stream)
          var mute = ctx.createGain()
          mute.gain.value = 0
          var chunks = []
          var node = ctx.createScriptProcessor(4096, 1, 1)
          node.onaudioprocess = function (ev) {
            chunks.push(new Float32Array(ev.inputBuffer.getChannelData(0)))
          }
          src.connect(node)
          node.connect(mute)
          mute.connect(ctx.destination)
          var sessionId = String(++sessionSeq)
          sessions[sessionId] = {
            stop: function () {
              node.disconnect()
              src.disconnect()
              stream.getTracks().forEach(function (tr) {
                tr.stop()
              })
              var rate = ctx.sampleRate || 48000
              void ctx.close()
              delete sessions[sessionId]
              if (!chunks.length) throw new Error('没有录到声音')
              return encodeChunks(chunks, rate)
            },
            cancel: function () {
              node.disconnect()
              src.disconnect()
              stream.getTracks().forEach(function (tr) {
                tr.stop()
              })
              void ctx.close()
              delete sessions[sessionId]
            },
            snapshot: function () {
              if (!chunks.length) return null
              return encodeChunks(chunks, ctx.sampleRate || 48000)
            },
          }
          return { sessionId: sessionId }
        })
      })
      .catch(function (err) {
        var name = err && err.name ? String(err.name) : ''
        if (name === 'NotAllowedError' || name === 'PermissionDeniedError' || name === 'NotReadableError') {
          throw new Error('打不开麦克风')
        }
        throw new Error('打不开麦克风')
      })
  }

  function reply(ev, id, result, error) {
    var source = ev.source
    if (!source) return
    source.postMessage(
      {
        source: 'sepzok-speech-record',
        type: 'response',
        id: id,
        result: result,
        error: error || null,
      },
      '*',
    )
  }

  function handleRequest(ev, req) {
    var method = req.method
    var params = req.params || {}
    var id = req.id
    function ok(result) {
      reply(ev, id, result, null)
    }
    function fail(err) {
      reply(ev, id, null, err && err.message ? err.message : String(err || '语音失败'))
    }
    if (!ready && method !== 'requestPermission') {
      fail(new Error('设备内语音还没准备好'))
      return
    }
    if (method === 'requestPermission') {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        ok('denied')
        return
      }
      navigator.mediaDevices
        .getUserMedia({ audio: true })
        .then(function (stream) {
          stream.getTracks().forEach(function (tr) {
            tr.stop()
          })
          ok('granted')
        })
        .catch(function () {
          ok('denied')
        })
      return
    }
    if (method === 'start') {
      startRecording().then(ok).catch(fail)
      return
    }
    if (method === 'stop' || method === 'cancel' || method === 'snapshot') {
      var rec = sessions[String(params.sessionId || '')]
      if (!rec) {
        fail(new Error('录音已经结束'))
        return
      }
      try {
        if (method === 'cancel') {
          rec.cancel()
          ok({ cancelled: true })
        } else if (method === 'snapshot') {
          ok(rec.snapshot())
        } else {
          ok(rec.stop())
        }
      } catch (err) {
        fail(err)
      }
      return
    }
    if (method === 'getSpeechProviders') {
      var kind = params.kind === 'tts' ? 'tts' : 'asr'
      ok({
        kind: kind,
        selectedId: kind === 'tts' ? CFG.tts.id : CFG.asr.id,
        options: [
          {
            id: kind === 'tts' ? CFG.tts.id : CFG.asr.id,
            label: kind === 'tts' ? '小雅' : '中文听写',
            selected: true,
          },
        ],
      })
      return
    }
    if (method === 'selectSpeechProvider' || method === 'selectSpeaker' || method === 'selectEmotion') {
      ok({ ok: true })
      return
    }
    if (method === 'getSpeakers') {
      ok({ selectedId: 'xiaoya', options: [{ id: 'xiaoya', label: '小雅', selected: true }] })
      return
    }
    if (method === 'getEmotions') {
      ok({ selectedId: '', options: [] })
      return
    }
    if (method === 'speak') {
      var text = String(params.text || '').trim()
      if (!text) {
        fail(new Error('需要朗读文本'))
        return
      }
      callWorker({
        type: 'speak',
        packId: ttsPackId || CFG.tts.id,
        text: text,
        speed: typeof params.speed === 'number' ? params.speed : 1,
      })
        .then(function (replyMsg) {
          ok({
            audioBase64: String(replyMsg.audioBase64 || ''),
            mimeType: replyMsg.mimeType || 'audio/wav',
          })
        })
        .catch(fail)
      return
    }
    if (method === 'recognize') {
      if (!params.audioBase64) {
        fail(new Error('需要录音'))
        return
      }
      callWorker({
        type: 'recognize',
        packId: asrPackId || CFG.asr.id,
        audioBase64: String(params.audioBase64 || ''),
      })
        .then(function (replyMsg) {
          ok({ text: String(replyMsg.text || ''), utterances: [] })
        })
        .catch(fail)
      return
    }
    fail(new Error('不支持这个语音操作'))
  }

  window.addEventListener('message', function (ev) {
    var frame = document.getElementById('frame')
    if (!frame || ev.source !== frame.contentWindow) return
    var d = ev.data
    if (!d || d.source !== 'sepzok-speech-record' || d.type !== 'request') return
    handleRequest(ev, d)
  })

  window.__sepzokDisplaySpeech = {
    isReady: function () {
      return ready
    },
    teardown: function () {
      prepareGen += 1
      ready = false
      asrPackId = ''
      ttsPackId = ''
      if (abortCtl) {
        try {
          abortCtl.abort()
        } catch (e) {}
        abortCtl = null
      }
      Object.keys(sessions).forEach(function (id) {
        try {
          sessions[id].cancel()
        } catch (e) {}
      })
      if (worker) {
        try {
          worker.terminate()
        } catch (e) {}
        worker = null
      }
    },
    prepare: function (onProgress) {
      if (CFG.enabled === false || !CFG.engine || !CFG.engine.url) {
        return Promise.reject(new Error('无法下载'))
      }
      if (abortCtl) {
        try {
          abortCtl.abort()
        } catch (e) {}
      }
      abortCtl = typeof AbortController === 'function' ? new AbortController() : null
      var signal = abortCtl ? abortCtl.signal : null
      var gen = ++prepareGen
      function gone() {
        return gen !== prepareGen
      }
      function checkGone() {
        if (gone()) throw new Error('已取消')
      }
      var received = 0
      var totals =
        CFG.engine.bytes +
        CFG.asr.bytes +
        CFG.tts.bytes
      function note(add, expected) {
        received += add
        if (onProgress) onProgress(Math.min(1, received / Math.max(1, totals)), expected)
      }
      function loadGlue() {
        return Promise.all(
          CFG.glue.map(function (row) {
            return fetch(row.url, signal ? { signal: signal } : undefined).then(function (res) {
              if (!res.ok) throw new Error('下载失败 ' + res.status)
              return res.text()
            })
          }),
        )
      }
      function ensureEngine() {
        return idbGet(ENGINE_STORE, ENGINE_KEY).then(function (row) {
          if (row && row.sha256 === CFG.engine.sha256 && row.wasm) {
            note(CFG.engine.bytes, CFG.engine.bytes)
            return row.wasm
          }
          var last = 0
          return downloadBytes(
            CFG.engine.url,
            CFG.engine.sha256,
            CFG.engine.bytes,
            function (got, total) {
              note(got - last, total)
              last = got
            },
            signal,
          ).then(function (bytes) {
            var wasm = bytes.slice().buffer
            return idbPut(ENGINE_STORE, ENGINE_KEY, {
              sha256: CFG.engine.sha256,
              version: CFG.engine.version,
              wasm: wasm,
            }).then(function () {
              return wasm
            })
          })
        })
      }
      function ensurePack(meta, kind) {
        return idbGet(PACK_STORE, meta.id).then(function (row) {
          if (row && row.sha256 === meta.sha256 && row.files) {
            note(meta.bytes, meta.bytes)
            return row
          }
          var last = 0
          return downloadBytes(meta.url, meta.sha256, meta.bytes, function (got, total) {
            note(got - last, total)
            last = got
          }, signal).then(function (bytes) {
            var files = extractTarBz2(bytes)
            var stored = {}
            Object.keys(files).forEach(function (path) {
              stored[path] = files[path].slice().buffer
            })
            var next = { id: meta.id, sha256: meta.sha256, files: stored, kind: kind }
            return idbPut(PACK_STORE, meta.id, next).then(function () {
              return next
            })
          })
        })
      }
      return Promise.all([ensureEngine(), loadGlue(), ensurePack(CFG.asr, 'asr'), ensurePack(CFG.tts, 'tts')])
        .then(function (parts) {
          checkGone()
          var wasm = parts[0]
          var glue = parts[1]
          var asr = parts[2]
          var tts = parts[3]
          var workerText = glue[glue.length - 1]
          var glueTexts = glue.slice(0, -1)
          return ensureWorker(wasm, glueTexts, workerText).then(function () {
            checkGone()
            var asrFiles = {}
            Object.keys(asr.files).forEach(function (path) {
              asrFiles[path] = new Uint8Array(asr.files[path])
            })
            var ttsFiles = {}
            Object.keys(tts.files).forEach(function (path) {
              ttsFiles[path] = new Uint8Array(tts.files[path])
            })
            var asrLayout = resolveAsrLayout(asrFiles)
            var ttsLayout = resolveTtsLayout(ttsFiles)
            return callWorker({
              type: 'load',
              kind: 'asr',
              packId: CFG.asr.id,
              paths: asrLayout,
              files: filesToTransfer(asrFiles),
            }).then(function () {
              checkGone()
              asrPackId = CFG.asr.id
              return callWorker({
                type: 'load',
                kind: 'tts',
                packId: CFG.tts.id,
                paths: ttsLayout,
                files: filesToTransfer(ttsFiles),
              })
            })
          })
        })
        .then(function () {
          checkGone()
          ttsPackId = CFG.tts.id
          ready = true
          return true
        })
        .catch(function (err) {
          try {
            window.__sepzokDisplaySpeech.teardown()
          } catch (e) {}
          throw err
        })
    },
  }
}

export function getGuestSpeechHostJs() {
  const manifest = guestSpeechManifest()
  return (
    SEEK_BZIP_BROWSER_JS +
    'var GUEST_SPEECH_CFG = ' +
    JSON.stringify(manifest) +
    ';\n' +
    EXTRACT_TAR_BZ2_JS +
    installGuestSpeechHost.toString() +
    '\ninstallGuestSpeechHost();\n'
  ).replace(/<\/script/gi, '<\\/script')
}

export { installGuestSpeechHost }
