import assert from 'node:assert/strict'
import { afterEach, describe, it } from 'node:test'
import {
  AIGC_LABEL_FULL,
  AIGC_LABEL_SHORT,
  AIGC_TEST_PROVIDER_CODE as TEST_PROVIDER_CODE,
  buildAigcMetadata,
  buildProduceId,
  setAigcProviderCodeForTests,
} from './aigcLabel.ts'

describe('aigcLabel', () => {
  afterEach(() => {
    setAigcProviderCodeForTests(null)
  })

  it('exposes explicit labels', () => {
    assert.equal(AIGC_LABEL_SHORT, 'AI生成')
    assert.equal(AIGC_LABEL_FULL, '人工智能生成合成')
  })

  it('test provider code is 27 characters', () => {
    assert.equal(TEST_PROVIDER_CODE.length, 27)
  })

  it('builds GB 45438 implicit fields with Label 1 and first-write propagation equal to production', () => {
    setAigcProviderCodeForTests(TEST_PROVIDER_CODE)
    const meta = buildAigcMetadata('2026-12-03T00:00:00.000Z')
    assert.equal(meta.Label, '1')
    assert.equal(meta.ContentProducer, TEST_PROVIDER_CODE)
    assert.equal(meta.ContentPropagator, TEST_PROVIDER_CODE)
    assert.equal(meta.PropagateID, meta.ProduceID)
    assert.equal(meta.ReservedCode1, '')
    assert.equal(meta.ReservedCode2, '')
    assert.deepEqual(Object.keys(meta).sort(), [
      'ContentProducer',
      'ContentPropagator',
      'Label',
      'ProduceID',
      'PropagateID',
      'ReservedCode1',
      'ReservedCode2',
    ])
  })

  it('ProduceID carries the UTC timestamp and differs per call', () => {
    const a = buildProduceId('2026-12-03T08:09:10.123Z')
    const b = buildProduceId('2026-12-03T08:09:10.123Z')
    assert.match(a, /^20261203080910-[0-9a-f]{12}$/)
    assert.notEqual(a, b)
  })

  it('throws when the provider code is not configured', () => {
    assert.throws(() => buildAigcMetadata('2026-12-03T00:00:00.000Z'), /VITE_AIGC_PROVIDER_CODE/)
  })

  it('throws when the provider code is not 27 alphanumeric characters', () => {
    setAigcProviderCodeForTests('123')
    assert.throws(() => buildAigcMetadata('2026-12-03T00:00:00.000Z'), /27 位/)
  })
})
