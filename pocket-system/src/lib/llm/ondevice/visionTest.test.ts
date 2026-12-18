import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  ONDEVICE_MODEL_QWEN35_08B_ID,
  ONDEVICE_MODEL_SMOLLM_135M_ID,
} from './ids.ts'
import {
  VISION_TEST_DEFAULT_PROMPT,
  VISION_TEST_MAX_TOKENS,
  buildVisionTestMessages,
  isOnDeviceVisionModelId,
  resolveVisionTestModelId,
} from './visionTest.ts'

describe('on-device vision test helpers', () => {
  it('treats Qwen 3.5 packs as vision and SmolLM as text', () => {
    assert.equal(isOnDeviceVisionModelId(ONDEVICE_MODEL_QWEN35_08B_ID), true)
    assert.equal(isOnDeviceVisionModelId(ONDEVICE_MODEL_SMOLLM_135M_ID), false)
    assert.equal(isOnDeviceVisionModelId('imported'), false)
  })

  it('prefers an installed vision model over the active text pack', () => {
    const id = resolveVisionTestModelId({
      installedModelIds: [ONDEVICE_MODEL_SMOLLM_135M_ID, ONDEVICE_MODEL_QWEN35_08B_ID],
      activeModelId: ONDEVICE_MODEL_SMOLLM_135M_ID,
    })
    assert.equal(id, ONDEVICE_MODEL_QWEN35_08B_ID)
  })

  it('honors an installed preferred vision model', () => {
    const id = resolveVisionTestModelId({
      installedModelIds: [ONDEVICE_MODEL_QWEN35_08B_ID],
      preferredModelId: ONDEVICE_MODEL_QWEN35_08B_ID,
    })
    assert.equal(id, ONDEVICE_MODEL_QWEN35_08B_ID)
  })

  it('returns empty when no vision pack is installed', () => {
    const id = resolveVisionTestModelId({
      installedModelIds: [ONDEVICE_MODEL_SMOLLM_135M_ID],
      activeModelId: ONDEVICE_MODEL_SMOLLM_135M_ID,
    })
    assert.equal(id, '')
  })

  it('builds multimodal user content with the default prompt', () => {
    const dataUrl = 'data:image/png;base64,AAAA'
    const [msg] = buildVisionTestMessages(dataUrl)
    assert.equal(msg?.role, 'user')
    const parts = msg?.content ?? []
    assert.equal(parts[0]?.type, 'image_url')
    assert.deepEqual(parts[0]?.image_url, { url: dataUrl })
    assert.equal(parts[1]?.type, 'text')
    assert.equal(parts[1]?.text, VISION_TEST_DEFAULT_PROMPT)
  })

  it('keeps the vision test short so first reply can finish on-device', () => {
    assert.equal(VISION_TEST_MAX_TOKENS, 64)
    assert.ok(VISION_TEST_MAX_TOKENS < 256)
  })
})
