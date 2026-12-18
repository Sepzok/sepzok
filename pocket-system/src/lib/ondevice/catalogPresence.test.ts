import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  firstRowWhenCatalogPresent,
  soleRowWhenCatalogPresent,
} from './catalogPresence.ts'
import { emotionRuntimeFromPacks, firstSliceIdFromRows } from '../../../plugins/ondevice-engine-sherpa/web/ondevice/packs.ts'
import { kokoroSpeakerIds } from '../speech/ttsSpeakers.ts'
import { modelIdFromCatalog } from '../llm/ondevice/tiers.ts'

describe('catalog presence', () => {
  it('allows an empty table and throws when a present table lacks the row', () => {
    assert.equal(soleRowWhenCatalogPresent([], [], 'missing'), undefined)
    assert.throws(() => soleRowWhenCatalogPresent([{ id: 'a' }], [], 'missing'), /missing/)
    assert.throws(
      () => soleRowWhenCatalogPresent([{ id: 'a' }, { id: 'b' }], [{ id: 'a' }, { id: 'b' }], 'dup'),
      /dup/,
    )
    assert.equal(firstRowWhenCatalogPresent([], [], 'missing'), undefined)
    assert.throws(() => firstRowWhenCatalogPresent([{ id: 'a' }], [], 'missing'), /missing/)
    assert.deepEqual(firstRowWhenCatalogPresent([{ id: 'a' }, { id: 'b' }], [{ id: 'b' }], 'missing'), {
      id: 'b',
    })
  })

  it('requires a first-slice pack only when the speech table has rows', () => {
    assert.equal(firstSliceIdFromRows([], 'asr'), '')
    assert.throws(
      () => firstSliceIdFromRows([{ id: 'tts-1', kind: 'tts', firstSlice: true }], 'asr'),
      /speech asr first slice is not unique/,
    )
    assert.equal(
      firstSliceIdFromRows([{ id: 'asr-1', kind: 'asr', firstSlice: true }], 'asr'),
      'asr-1',
    )
  })

  it('requires the emotion runtime only when speech packs exist', () => {
    assert.equal(emotionRuntimeFromPacks([]), undefined)
    assert.throws(
      () => emotionRuntimeFromPacks([{ id: 'voice', dependsOnSpeechEngine: true } as never]),
      /speech emotion runtime is not unique/,
    )
  })

  it('requires the kokoro layout only when speech rows exist', () => {
    assert.deepEqual(kokoroSpeakerIds([]), [])
    assert.throws(
      () => kokoroSpeakerIds([{ nativeLayout: 'piper', speakers: [] }]),
      /speech kokoro layout is not unique/,
    )
    assert.deepEqual(
      kokoroSpeakerIds([{ nativeLayout: 'kokoro', speakers: [{ id: 'zf_001' }] }]),
      ['zf_001'],
    )
  })

  it('requires a tier model only when the on-device catalog has rows', () => {
    assert.equal(modelIdFromCatalog([], 'fast'), '')
    assert.throws(
      () => modelIdFromCatalog([{ id: 'qwen35-08b', capabilityTier: 'standard' }], 'fast'),
      /on-device catalog has no fast model/,
    )
    assert.equal(
      modelIdFromCatalog(
        [
          { id: 'smollm-135m', capabilityTier: 'fast' },
          { id: 'qwen35-2b', capabilityTier: 'fast' },
        ],
        'fast',
      ),
      'smollm-135m',
    )
  })
})
