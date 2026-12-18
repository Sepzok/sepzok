import assert from 'node:assert/strict'
import { afterEach, describe, it } from 'node:test'
import {
  encodeWavPcmS16le,
  isMicPermissionDenied,
  startWavRecording,
  WAV_TARGET_RATE,
} from '../../../plugins/speech-capture/web/recordWav.ts'
import { canUseNativeMicRecord, NativeMicError } from '../../../plugins/speech-capture/web/nativeMic.ts'

afterEach(() => {
  delete (globalThis as { window?: unknown }).window
  ;(globalThis as { location?: unknown }).location = { hostname: 'localhost' }
})

function installAndroidWindow(opts: {
  speechRpc?: (...args: unknown[]) => string
  permissionRpc?: (...args: unknown[]) => string
}) {
  ;(globalThis as { location: { hostname: string } }).location = {
    hostname: 'appassets.androidplatform.net',
  }
  const bus = new EventTarget()
  const bridge = {
    canPinShortcut: () => false,
    pinShortcut: () => undefined,
    pluginCall(
      this: unknown,
      token: unknown,
      pluginId: unknown,
      method: unknown,
      body: unknown,
    ) {
      if (this !== bridge) {
        throw new Error("Java bridge method can't be invoked on a non-injected object")
      }
      if (pluginId === 'host-permissions') {
        const respond =
          opts.permissionRpc ??
          ((_t: unknown, called: unknown) => {
            if (called === 'status') {
              return JSON.stringify({
                ok: true,
                status: 200,
                body: { group: 'microphone', status: 'granted' },
              })
            }
            return JSON.stringify({ ok: true, status: 200, body: {} })
          })
        return respond(token, method, body)
      }
      if (pluginId === 'speech-capture') {
        if (method === 'available') {
          return JSON.stringify({
            ok: true,
            status: 200,
            body: { available: typeof opts.speechRpc === 'function' },
          })
        }
        if (typeof opts.speechRpc !== 'function') {
          return JSON.stringify({ ok: false, status: 404, body: { error: 'absent' } })
        }
        return opts.speechRpc(token, method, body)
      }
      throw new Error(String(pluginId))
    },
  }
  ;(globalThis as { window: unknown }).window = {
    __sepzokHostBridgeToken: 'token-test',
    SepzokAndroid: opts.speechRpc || opts.permissionRpc ? bridge : { canPinShortcut: () => false },
    addEventListener: bus.addEventListener.bind(bus),
    removeEventListener: bus.removeEventListener.bind(bus),
    dispatchEvent: bus.dispatchEvent.bind(bus),
    setTimeout: globalThis.setTimeout.bind(globalThis),
    clearTimeout: globalThis.clearTimeout.bind(globalThis),
  }
}

describe('canUseNativeMicRecord', () => {
  it('is false without speechRpc', () => {
    installAndroidWindow({})
    assert.equal(canUseNativeMicRecord(), false)
  })

  it('is true on Android host with speechRpc', () => {
    installAndroidWindow({
      speechRpc: () => JSON.stringify({ ok: true, status: 200, body: {} }),
    })
    assert.equal(canUseNativeMicRecord(), true)
  })

  it('is true on the installed iOS app with speechRpc', () => {
    ;(globalThis as { location: { hostname: string } }).location = {
      hostname: 'appassets.sepzok.runtime',
    }
    ;(globalThis as { window: unknown }).window = {
      __sepzokHostBridgeToken: 'token-test',
      SepzokIos: {
        speechRpc: () => JSON.stringify({ ok: true, status: 200, body: {} }),
      },
    }
    assert.equal(canUseNativeMicRecord(), true)
  })
})

describe('startWavRecording async speechRpcStart (iOS)', () => {
  it('uses speechRpcStart and never sync speechRpc for start/stop', async () => {
    const wav = encodeWavPcmS16le(new Int16Array([0, 1000, -1000]), WAV_TARGET_RATE)
    const b64 = Buffer.from(wav).toString('base64')
    const syncCalls: string[] = []
    const asyncCalls: string[] = []
    ;(globalThis as { location: { hostname: string } }).location = {
      hostname: 'appassets.sepzok.runtime',
    }
    const bus = new EventTarget()
    ;(globalThis as { window: unknown }).window = {
      __sepzokHostBridgeToken: 'token-test',
      SepzokIos: {
        speechRpc: (_t: unknown, method: unknown) => {
          syncCalls.push(String(method))
          return JSON.stringify({ ok: false, status: 500, body: { error: 'sync forbidden' } })
        },
        speechRpcStart: (
          _t: unknown,
          method: unknown,
          _body: unknown,
          callId: unknown,
        ) => {
          asyncCalls.push(String(method))
          const body =
            method === 'start'
              ? { sessionId: 'sess-async', sampleRate: 16_000 }
              : method === 'stop' || method === 'snapshot'
                ? {
                    audioBase64: b64,
                    format: 'wav',
                    sampleRate: 16_000,
                    pcmBytes: 6,
                  }
                : {}
          queueMicrotask(() => {
            const cb = (
              globalThis as {
                window: { __sepzokSpeechRpcDone?: (id: string, raw: string) => void }
              }
            ).window.__sepzokSpeechRpcDone
            cb?.(
              String(callId),
              JSON.stringify({ ok: true, status: 200, body }),
            )
          })
        },
        permissionRpc: (_t: unknown, method: unknown) => {
          if (method === 'status') {
            return JSON.stringify({
              ok: true,
              status: 200,
              body: { group: 'microphone', status: 'granted' },
            })
          }
          return JSON.stringify({ ok: true, status: 200, body: {} })
        },
      },
      addEventListener: bus.addEventListener.bind(bus),
      removeEventListener: bus.removeEventListener.bind(bus),
      dispatchEvent: bus.dispatchEvent.bind(bus),
      setTimeout: globalThis.setTimeout.bind(globalThis),
      clearTimeout: globalThis.clearTimeout.bind(globalThis),
    }

    const rec = await startWavRecording()
    const encoded = await rec.stop()
    assert.deepEqual(asyncCalls, ['start', 'stop'])
    assert.deepEqual(syncCalls, [])
    assert.equal(encoded.audioBase64, b64)
  })
})

describe('startWavRecording native path', () => {
  it('records via speechRpc and skips getUserMedia', async () => {
    const wav = encodeWavPcmS16le(new Int16Array([0, 1000, -1000]), WAV_TARGET_RATE)
    const b64 = Buffer.from(wav).toString('base64')
    const calls: string[] = []
    installAndroidWindow({
      speechRpc: (_t, method) => {
        calls.push(String(method))
        if (method === 'start') {
          return JSON.stringify({
            ok: true,
            status: 200,
            body: { sessionId: 'sess-1', sampleRate: 16_000 },
          })
        }
        if (method === 'stop' || method === 'snapshot') {
          return JSON.stringify({
            ok: true,
            status: 200,
            body: {
              audioBase64: b64,
              format: 'wav',
              sampleRate: 16_000,
              pcmBytes: 6,
            },
          })
        }
        return JSON.stringify({ ok: true, status: 200, body: {} })
      },
    })

    const rec = await startWavRecording()
    const snap = await rec.snapshot()
    const encoded = await rec.stop()
    assert.deepEqual(calls, ['start', 'snapshot', 'stop'])
    assert.equal(snap?.audioBase64, b64)
    assert.equal(encoded.format, 'wav')
    assert.equal(encoded.sampleRate, 16_000)
    assert.equal(encoded.pcmBytes, 6)
    assert.equal(encoded.audioBase64, b64)
  })

  it('reads live RMS from speechRpc level', async () => {
    const wav = encodeWavPcmS16le(new Int16Array([0, 1000]), WAV_TARGET_RATE)
    const b64 = Buffer.from(wav).toString('base64')
    installAndroidWindow({
      speechRpc: (_t, method) => {
        if (method === 'start') {
          return JSON.stringify({
            ok: true,
            status: 200,
            body: { sessionId: 'sess-1', sampleRate: 16_000 },
          })
        }
        if (method === 'level') {
          return JSON.stringify({
            ok: true,
            status: 200,
            body: { rms: 0.042 },
          })
        }
        if (method === 'stop') {
          return JSON.stringify({
            ok: true,
            status: 200,
            body: {
              audioBase64: b64,
              format: 'wav',
              sampleRate: 16_000,
              pcmBytes: 4,
            },
          })
        }
        return JSON.stringify({ ok: true, status: 200, body: {} })
      },
    })
    const rec = await startWavRecording()
    assert.equal(await rec.level(), 0.042)
    await rec.stop()
    assert.equal(await rec.level(), 0)
  })

  it('treats unknown_method level as silence on old hosts', async () => {
    const wav = encodeWavPcmS16le(new Int16Array([0]), WAV_TARGET_RATE)
    const b64 = Buffer.from(wav).toString('base64')
    installAndroidWindow({
      speechRpc: (_t, method) => {
        if (method === 'start') {
          return JSON.stringify({
            ok: true,
            status: 200,
            body: { sessionId: 'sess-1', sampleRate: 16_000 },
          })
        }
        if (method === 'level') {
          return JSON.stringify({
            ok: false,
            status: 400,
            body: { error: '未知语音采集方法', code: 'unknown_method' },
          })
        }
        if (method === 'stop') {
          return JSON.stringify({
            ok: true,
            status: 200,
            body: {
              audioBase64: b64,
              format: 'wav',
              sampleRate: 16_000,
              pcmBytes: 2,
            },
          })
        }
        return JSON.stringify({ ok: true, status: 200, body: {} })
      },
    })
    const rec = await startWavRecording()
    assert.equal(await rec.level(), 0)
    await rec.stop()
  })

  it('maps native mic_permission to denied', async () => {
    installAndroidWindow({
      permissionRpc: (_t, method) => {
        if (method === 'status') {
          return JSON.stringify({
            ok: true,
            status: 200,
            body: { group: 'microphone', status: 'granted' },
          })
        }
        return JSON.stringify({ ok: true, status: 200, body: {} })
      },
      speechRpc: (_t, method) => {
        assert.equal(method, 'start')
        return JSON.stringify({
          ok: false,
          status: 403,
          body: { error: '需允许使用麦克风', code: 'mic_permission' },
        })
      },
    })
    await assert.rejects(
      () => startWavRecording(),
      (err: unknown) => {
        assert.equal(isMicPermissionDenied(err), true)
        return true
      },
    )
  })

  it('does not treat host-token 403 as mic permission', async () => {
    installAndroidWindow({
      speechRpc: () =>
        JSON.stringify({
          ok: false,
          status: 403,
          body: { error: '仅宿主页面可调用语音采集桥（缺少 host bridge token）' },
        }),
    })
    await assert.rejects(
      () => startWavRecording(),
      (err: unknown) => {
        assert.equal(isMicPermissionDenied(err), false)
        assert.ok(err instanceof NativeMicError)
        assert.equal(err.code, 'other')
        return true
      },
    )
  })

  it('maps native mic_busy to NotReadableError', async () => {
    installAndroidWindow({
      speechRpc: () =>
        JSON.stringify({
          ok: false,
          status: 500,
          body: { error: '无法打开麦克风', code: 'mic_busy' },
        }),
    })
    await assert.rejects(
      () => startWavRecording(),
      (err: unknown) => {
        assert.ok(err instanceof NativeMicError)
        assert.equal(err.code, 'mic_busy')
        assert.equal(err.name, 'NotReadableError')
        return true
      },
    )
  })
})
