import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  buildProbeFromFloat,
  clampToAllowlist,
  drainStreamHops,
  normalizeProbeOpts,
  normalizeSubscribeOpts,
  peakBarsFromFloat,
  recentFloatWindow,
  samplesPerHop,
  SPEECH_PROBE_BAR_COUNTS,
  SPEECH_PROBE_LENGTHS,
  SPEECH_STREAM_HOP_MS,
} from './speechRecordProbe.ts'

describe('speechRecordProbe', () => {
  it('clamps length and barCount to allowlists', () => {
    assert.equal(clampToAllowlist(1000, SPEECH_PROBE_LENGTHS, 1024), 1024)
    assert.equal(clampToAllowlist(300, SPEECH_PROBE_LENGTHS, 1024), 256)
    assert.equal(clampToAllowlist(50, SPEECH_PROBE_BAR_COUNTS, 32), 64)
    assert.equal(clampToAllowlist(25, SPEECH_STREAM_HOP_MS, 40), 20)
  })

  it('rejects unknown probe detail', () => {
    assert.throws(() => normalizeProbeOpts({ detail: 'spectrum' }), /未知 probe detail/)
  })

  it('normalizes probe defaults', () => {
    const opts = normalizeProbeOpts({})
    assert.equal(opts.detail, 'rms')
    assert.equal(opts.length, 1024)
    assert.equal(opts.barCount, 32)
  })

  it('rejects unknown stream format', () => {
    assert.throws(() => normalizeSubscribeOpts({ format: 'wav' }), /未知 stream format/)
  })

  it('builds rms / bars / samples without spectrum or f0', () => {
    const tone = new Float32Array(2048)
    for (let i = 0; i < tone.length; i++) tone[i] = Math.sin((i / 16000) * 2 * Math.PI * 440) * 0.5
    const rms = buildProbeFromFloat(tone, 16000, {
      detail: 'rms',
      length: 1024,
      barCount: 32,
    })
    assert.equal(rms.detail, 'rms')
    assert.ok(rms.rms > 0.1)
    assert.equal('spectrum' in rms, false)
    assert.equal('f0Hz' in rms, false)

    const bars = buildProbeFromFloat(tone, 16000, {
      detail: 'bars',
      length: 1024,
      barCount: 16,
    })
    assert.equal(bars.detail, 'bars')
    if (bars.detail === 'bars') {
      assert.equal(bars.bars.length, 16)
      assert.equal(bars.barCount, 16)
      assert.ok(bars.bars.some((v) => v > 0.1))
    }

    const samples = buildProbeFromFloat(tone, 16000, {
      detail: 'samples',
      length: 512,
      barCount: 32,
    })
    assert.equal(samples.detail, 'samples')
    if (samples.detail === 'samples') {
      assert.equal(samples.samples.length, 512)
      assert.equal(samples.length, 512)
    }
  })

  it('pads short windows and sizes hop samples', () => {
    assert.deepEqual(recentFloatWindow([0.5], 4), [0, 0, 0, 0.5])
    assert.equal(samplesPerHop(16000, 40), 640)
    assert.deepEqual(peakBarsFromFloat([0, 1, -0.5, 0.25], 2), [1, 0.5])
  })

  it('backpressure drops intermediate hops and emits latest', () => {
    const hop = samplesPerHop(16000, 40)
    const row = drainStreamHops(hop * 3, hop)
    assert.equal(row.emitted, 1)
    assert.equal(row.dropped, 2)
    assert.equal(row.remaining, 0)
  })
})
