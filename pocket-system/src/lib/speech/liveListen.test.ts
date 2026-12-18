import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  createLiveAsrPump,
  LIVE_ASR_GROWTH_PCM_BYTES,
  LIVE_ASR_MIN_PCM_BYTES,
  shouldRecognizeLiveSnapshot,
} from './liveListen.ts'

describe('shouldRecognizeLiveSnapshot', () => {
  it('waits for a short clip and skips overlapping work', () => {
    assert.equal(
      shouldRecognizeLiveSnapshot({
        pcmBytes: LIVE_ASR_MIN_PCM_BYTES - 1,
        lastRecognizedPcmBytes: 0,
        busy: false,
      }),
      false,
    )
    assert.equal(
      shouldRecognizeLiveSnapshot({
        pcmBytes: LIVE_ASR_MIN_PCM_BYTES,
        lastRecognizedPcmBytes: 0,
        busy: true,
      }),
      false,
    )
    assert.equal(
      shouldRecognizeLiveSnapshot({
        pcmBytes: LIVE_ASR_MIN_PCM_BYTES,
        lastRecognizedPcmBytes: 0,
        busy: false,
      }),
      true,
    )
  })

  it('requires new audio before another recognize', () => {
    assert.equal(
      shouldRecognizeLiveSnapshot({
        pcmBytes: LIVE_ASR_MIN_PCM_BYTES + LIVE_ASR_GROWTH_PCM_BYTES - 1,
        lastRecognizedPcmBytes: LIVE_ASR_MIN_PCM_BYTES,
        busy: false,
      }),
      false,
    )
    assert.equal(
      shouldRecognizeLiveSnapshot({
        pcmBytes: LIVE_ASR_MIN_PCM_BYTES + LIVE_ASR_GROWTH_PCM_BYTES,
        lastRecognizedPcmBytes: LIVE_ASR_MIN_PCM_BYTES,
        busy: false,
      }),
      true,
    )
  })
})

describe('createLiveAsrPump', () => {
  it('emits partials and ignores in-flight results after stop', async () => {
    const seen: string[] = []
    let pcm = LIVE_ASR_MIN_PCM_BYTES
    let recognizeCalls = 0
    let release!: () => void
    const gate = new Promise<void>((resolve) => {
      release = resolve
    })
    const pump = createLiveAsrPump({
      intervalMs: 20,
      snapshot: async () => ({
        audioBase64: 'dGVzdA==',
        format: 'wav',
        sampleRate: 16_000,
        pcmBytes: pcm,
      }),
      recognize: async () => {
        recognizeCalls += 1
        if (recognizeCalls === 1) await gate
        pcm += LIVE_ASR_GROWTH_PCM_BYTES
        return `t${recognizeCalls}`
      },
      onPartial: (text) => {
        seen.push(text)
      },
    })
    pump.start()
    await new Promise((resolve) => setTimeout(resolve, 30))
    const stopping = pump.stop()
    release()
    await stopping
    assert.deepEqual(seen, [])
    assert.equal(recognizeCalls, 1)
  })
})
