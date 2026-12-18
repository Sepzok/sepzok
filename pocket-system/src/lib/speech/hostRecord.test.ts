import { readRunnerFrameSource } from '../../../scripts/lib/read-app-source.mjs'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { afterEach, describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import {
  cancelAllSpeechRecordSessions,
  handleSpeechRecordRequest,
  isSpeechRecordRequest,
  resetSpeechRecordSessionsForTest,
  type SpeechRecordRequest,
} from '../../../plugins/speech-capture/web/hostRecord.ts'
import {
  consumeSkipNextMicOpenSfx,
  resetMicOpenSfxForTests,
} from './micOpenSfx.ts'
import type { EncodedWav, WavRecording } from '../../../plugins/speech-capture/web/recordWav.ts'

function req(
  method: SpeechRecordRequest['method'],
  params?: Record<string, unknown>,
): SpeechRecordRequest {
  return {
    source: 'sepzok-speech-record',
    type: 'request',
    id: 1,
    method,
    params,
  }
}

function fakeWav(): EncodedWav {
  return {
    bytes: new Uint8Array([1, 2, 3]),
    audioBase64: 'dGVzdA==',
    format: 'wav',
    sampleRate: 16000,
    pcmBytes: 3,
  }
}

function stubRec(partial: Partial<WavRecording> = {}): WavRecording {
  return {
    stop: async () => fakeWav(),
    cancel: () => {},
    snapshot: async () => fakeWav(),
    level: async () => 0,
    probe: async () => ({ sampleRate: 16000, detail: 'rms', rms: 0 }),
    subscribe: async () => {
      throw new Error('stub')
    },
    unsubscribe: async () => ({ unsubscribed: false }),
    ...partial,
  }
}

afterEach(() => {
  resetSpeechRecordSessionsForTest()
  resetMicOpenSfxForTests()
  delete (globalThis as { window?: unknown }).window
})

describe('isSpeechRecordRequest', () => {
  it('accepts host record envelopes', () => {
    assert.equal(isSpeechRecordRequest(req('start')), true)
    assert.equal(isSpeechRecordRequest({ source: 'sepzap-remind' }), false)
    assert.equal(isSpeechRecordRequest(null), false)
  })
})

describe('handleSpeechRecordRequest', () => {
  it('start / stop returns wav fields without bytes', async () => {
    let cancelled = false
    const rec: WavRecording = {
      stop: async () => fakeWav(),
      cancel: () => {
        cancelled = true
      },
      snapshot: async () => fakeWav(),
      level: async () => 0,
      probe: async () => ({ sampleRate: 16000, detail: 'rms', rms: 0 }),
      subscribe: async () => ({ subscribed: true as const, hopMs: 40, format: 'pcm_s16le_b64' as const }),
      unsubscribe: async () => ({ unsubscribed: false }),
    }
    const started = (await handleSpeechRecordRequest(req('start'), {
      startWavRecording: async () => rec,
    })) as { sessionId: string }
    assert.ok(started.sessionId)

    const wav = (await handleSpeechRecordRequest(
      req('stop', { sessionId: started.sessionId }),
    )) as { audioBase64: string; format: string; sampleRate: number }
    assert.equal(wav.audioBase64, 'dGVzdA==')
    assert.equal(wav.format, 'wav')
    assert.equal(wav.sampleRate, 16000)
    assert.equal('bytes' in wav, false)
    assert.equal(cancelled, false)
  })

  it('stop without session fails honestly', async () => {
    await assert.rejects(
      () => handleSpeechRecordRequest(req('stop', { sessionId: 'missing' })),
      /没有进行中的录音/,
    )
  })

  it('level returns live rms for an open session', async () => {
    const rec: WavRecording = {
      stop: async () => fakeWav(),
      cancel: () => {},
      snapshot: async () => fakeWav(),
      level: async () => 0.37,
      probe: async () => ({ sampleRate: 16000, detail: 'rms', rms: 0 }),
      subscribe: async () => ({ subscribed: true as const, hopMs: 40, format: 'pcm_s16le_b64' as const }),
      unsubscribe: async () => ({ unsubscribed: false }),
    }
    const started = (await handleSpeechRecordRequest(req('start'), {
      startWavRecording: async () => rec,
    })) as { sessionId: string }
    const row = (await handleSpeechRecordRequest(
      req('level', { sessionId: started.sessionId }),
    )) as { rms: number }
    assert.equal(row.rms, 0.37)
    await handleSpeechRecordRequest(req('cancel', { sessionId: started.sessionId }))
  })

  it('level without session fails honestly', async () => {
    await assert.rejects(
      () => handleSpeechRecordRequest(req('level', { sessionId: 'missing' })),
      /没有进行中的录音/,
    )
  })

  it('probe returns rms / bars / samples shapes', async () => {
    const rec = stubRec({
      probe: async (params) => {
        const detail = String(params?.detail || 'rms')
        if (detail === 'bars') {
          return {
            sampleRate: 16000,
            detail: 'bars',
            bars: [0.1, 0.2],
            barCount: 2,
          }
        }
        if (detail === 'samples') {
          return {
            sampleRate: 16000,
            detail: 'samples',
            samples: [0, 0.5, -0.5],
            length: 3,
          }
        }
        return { sampleRate: 16000, detail: 'rms', rms: 0.2 }
      },
    })
    const started = (await handleSpeechRecordRequest(req('start'), {
      startWavRecording: async () => rec,
    })) as { sessionId: string }
    const rms = (await handleSpeechRecordRequest(
      req('probe', { sessionId: started.sessionId, detail: 'rms' }),
    )) as { detail: string; rms: number }
    assert.equal(rms.detail, 'rms')
    assert.equal(rms.rms, 0.2)
    const bars = (await handleSpeechRecordRequest(
      req('probe', { sessionId: started.sessionId, detail: 'bars' }),
    )) as { bars: number[]; barCount: number }
    assert.equal(bars.barCount, 2)
    await assert.rejects(
      () =>
        handleSpeechRecordRequest(
          req('probe', { sessionId: started.sessionId, detail: 'spectrum' }),
        ),
      /未知 probe detail/,
    )
    await handleSpeechRecordRequest(req('cancel', { sessionId: started.sessionId }))
  })

  it('subscribe pushes chunks and rejects a second subscriber', async () => {
    const chunks: unknown[] = []
    let onChunk:
      | ((c: {
          sampleRate: number
          hopMs: number
          format: 'pcm_s16le_b64'
          seq: number
          dropped: number
          pcmBase64?: string
        }) => void)
      | null = null
    const rec = stubRec({
      subscribe: async (_params, cb) => {
        if (onChunk) throw new Error('录音流已有订阅，请先退订')
        onChunk = cb
        return { subscribed: true as const, hopMs: 40, format: 'pcm_s16le_b64' as const }
      },
      unsubscribe: async () => {
        onChunk = null
        return { unsubscribed: true }
      },
    })
    const started = (await handleSpeechRecordRequest(req('start'), {
      startWavRecording: async () => rec,
      emitChunk: (c) => chunks.push(c),
    })) as { sessionId: string }
    const sub = (await handleSpeechRecordRequest(
      req('subscribe', { sessionId: started.sessionId, hopMs: 40 }),
      { emitChunk: (c) => chunks.push(c) },
    )) as { subscribed: boolean; hopMs: number }
    assert.equal(sub.subscribed, true)
    assert.equal(sub.hopMs, 40)
    onChunk?.({
      sampleRate: 16000,
      hopMs: 40,
      format: 'pcm_s16le_b64',
      seq: 1,
      dropped: 0,
      pcmBase64: 'AA==',
    })
    assert.equal(chunks.length, 1)
    await assert.rejects(
      () =>
        handleSpeechRecordRequest(
          req('subscribe', { sessionId: started.sessionId }),
          { emitChunk: () => {} },
        ),
      /已有订阅/,
    )
    await handleSpeechRecordRequest(req('unsubscribe', { sessionId: started.sessionId }))
    await handleSpeechRecordRequest(req('cancel', { sessionId: started.sessionId }))
  })

  it('cancel is idempotent', async () => {
    let cancelled = 0
    const rec: WavRecording = {
      stop: async () => fakeWav(),
      cancel: () => {
        cancelled += 1
      },
      snapshot: async () => fakeWav(),
      level: async () => 0,
      probe: async () => ({ sampleRate: 16000, detail: 'rms', rms: 0 }),
      subscribe: async () => ({ subscribed: true as const, hopMs: 40, format: 'pcm_s16le_b64' as const }),
      unsubscribe: async () => ({ unsubscribed: false }),
    }
    const started = (await handleSpeechRecordRequest(req('start'), {
      startWavRecording: async () => rec,
    })) as { sessionId: string }
    const out = await handleSpeechRecordRequest(
      req('cancel', { sessionId: started.sessionId }),
    )
    assert.deepEqual(out, { cancelled: true })
    assert.equal(cancelled, 1)
    const again = await handleSpeechRecordRequest(
      req('cancel', { sessionId: started.sessionId }),
    )
    assert.deepEqual(again, { cancelled: true })
    assert.equal(cancelled, 1)
  })

  it('handles getEmotions via host record bridge', async () => {
    const view = (await handleSpeechRecordRequest(req('getEmotions'))) as {
      pluginId: string
      options: { id: string }[]
    }
    assert.ok(typeof view.pluginId === 'string')
    assert.ok(Array.isArray(view.options))
  })

  it('handles getSpeakers via host record bridge', async () => {
    const view = (await handleSpeechRecordRequest(req('getSpeakers'))) as {
      pluginId: string
      options: { id: string }[]
    }
    assert.ok(typeof view.pluginId === 'string')
    assert.ok(Array.isArray(view.options))
  })

  it('handles getSpeechProviders via host record bridge', async () => {
    const view = (await handleSpeechRecordRequest(req('getSpeechProviders', { kind: 'asr' }))) as {
      kind: string
      options: { id: string }[]
    }
    assert.equal(view.kind, 'asr')
    assert.ok(view.options.some((o) => o.id === 'speech-asr'))
  })

  it('rejects unknown permission groups', async () => {
    await assert.rejects(
      () => handleSpeechRecordRequest(req('requestPermission', { name: 'camera' })),
      /仅支持 microphone/,
    )
  })

  it('serializes start so only the latest session is kept', async () => {
    let live = 0
    const makeRec = (): WavRecording => {
      live += 1
      return {
        stop: async () => fakeWav(),
        cancel: () => {
          live -= 1
        },
        snapshot: async () => fakeWav(),
      level: async () => 0,
      probe: async () => ({ sampleRate: 16000, detail: 'rms', rms: 0 }),
      subscribe: async () => ({ subscribed: true as const, hopMs: 40, format: 'pcm_s16le_b64' as const }),
      unsubscribe: async () => ({ unsubscribed: false }),
      }
    }
    let releaseFirst!: () => void
    const firstGate = new Promise<void>((resolve) => {
      releaseFirst = resolve
    })
    let firstEntered = false
    const first = handleSpeechRecordRequest(req('start'), {
      startWavRecording: async () => {
        firstEntered = true
        await firstGate
        return makeRec()
      },
    })
    while (!firstEntered) await Promise.resolve()
    const second = handleSpeechRecordRequest(req('start'), {
      startWavRecording: async () => makeRec(),
    })
    releaseFirst()
    await assert.rejects(() => first, /录音已取消/)
    const started = (await second) as { sessionId: string }
    assert.ok(started.sessionId)
    assert.equal(live, 1)
  })

  it('snapshot returns current wav without ending the session', async () => {
    const rec: WavRecording = {
      stop: async () => fakeWav(),
      cancel: () => {},
      snapshot: async () => ({
        ...fakeWav(),
        pcmBytes: 12_800,
      }),
      level: async () => 0,
      probe: async () => ({ sampleRate: 16000, detail: 'rms', rms: 0 }),
      subscribe: async () => ({ subscribed: true as const, hopMs: 40, format: 'pcm_s16le_b64' as const }),
      unsubscribe: async () => ({ unsubscribed: false }),
    }
    const started = (await handleSpeechRecordRequest(req('start'), {
      startWavRecording: async () => rec,
    })) as { sessionId: string }
    const snap = (await handleSpeechRecordRequest(
      req('snapshot', { sessionId: started.sessionId }),
    )) as { audioBase64: string; pcmBytes: number }
    assert.equal(snap.audioBase64, 'dGVzdA==')
    assert.equal(snap.pcmBytes, 12_800)
    const wav = (await handleSpeechRecordRequest(
      req('stop', { sessionId: started.sessionId }),
    )) as { audioBase64: string }
    assert.equal(wav.audioBase64, 'dGVzdA==')
  })

  it('plays the first-open cue once per scene on start', async () => {
    let osc = 0
    ;(globalThis as { window: unknown }).window = {
      AudioContext: function AudioContext() {
        return {
          currentTime: 1,
          state: 'running',
          destination: {},
          resume: () => Promise.resolve(),
          createOscillator() {
            osc += 1
            return {
              type: 'sine',
              frequency: {
                setValueAtTime() {},
                exponentialRampToValueAtTime() {},
              },
              connect() {
                return this
              },
              start() {},
              stop() {},
            }
          },
          createGain() {
            return {
              gain: {
                value: 1,
                setValueAtTime() {},
                exponentialRampToValueAtTime() {},
              },
              connect() {
                return this
              },
            }
          },
        }
      },
    }
    const rec: WavRecording = {
      stop: async () => fakeWav(),
      cancel: () => {},
      snapshot: async () => fakeWav(),
      level: async () => 0,
      probe: async () => ({ sampleRate: 16000, detail: 'rms', rms: 0 }),
      subscribe: async () => ({ subscribed: true as const, hopMs: 40, format: 'pcm_s16le_b64' as const }),
      unsubscribe: async () => ({ unsubscribed: false }),
    }
    const first = (await handleSpeechRecordRequest(req('start'), {
      startWavRecording: async () => rec,
      sceneKey: 'app:listen-demo',
    })) as { sessionId: string }
    assert.ok(first.sessionId)
    assert.equal(osc, 2)
    assert.equal(consumeSkipNextMicOpenSfx(), true)
    await handleSpeechRecordRequest(
      req('cancel', { sessionId: first.sessionId }),
    )
    osc = 0
    await handleSpeechRecordRequest(req('start'), {
      startWavRecording: async () => rec,
      sceneKey: 'app:listen-demo',
    })
    assert.equal(osc, 0)
  })

  it('wires RunnerFrame to pass a scene key and reset on leave', () => {
    const here = dirname(fileURLToPath(import.meta.url))
    const frame = readRunnerFrameSource()
    assert.match(frame, /beginAutoSpeechScene/)
    assert.match(frame, /endAutoSpeechScene/)
    assert.match(frame, /sceneKey: `app:\$\{scopedAppId\}`/)
  })

  it('cancelAll invalidates an in-flight start', async () => {
    let cancelled = 0
    let entered = false
    let release!: () => void
    const gate = new Promise<void>((resolve) => {
      release = resolve
    })
    const pending = handleSpeechRecordRequest(req('start'), {
      startWavRecording: async () => {
        entered = true
        await gate
        return {
          stop: async () => fakeWav(),
          cancel: () => {
            cancelled += 1
          },
          snapshot: async () => fakeWav(),
      level: async () => 0,
      probe: async () => ({ sampleRate: 16000, detail: 'rms', rms: 0 }),
      subscribe: async () => ({ subscribed: true as const, hopMs: 40, format: 'pcm_s16le_b64' as const }),
      unsubscribe: async () => ({ unsubscribed: false }),
        }
      },
    })
    while (!entered) await Promise.resolve()
    cancelAllSpeechRecordSessions()
    release()
    await assert.rejects(() => pending, /录音已取消/)
    assert.equal(cancelled, 1)
  })
})
