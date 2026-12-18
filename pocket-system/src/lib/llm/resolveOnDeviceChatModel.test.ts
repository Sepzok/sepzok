import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  ONDEVICE_MODEL_QWEN35_08B_ID,
  ONDEVICE_MODEL_QWEN35_2B_ID,
} from './ondevice/ids.ts'
import { resolveOnDeviceChatModelId } from './ondevice/resolveChatModel.ts'

describe('resolveOnDeviceChatModelId', () => {
  it('keeps a loaded 0.8B SLM when prefs still point at 2B', () => {
    assert.equal(
      resolveOnDeviceChatModelId({
        activeModelId: ONDEVICE_MODEL_QWEN35_2B_ID,
        installedModelIds: [
          ONDEVICE_MODEL_QWEN35_2B_ID,
          ONDEVICE_MODEL_QWEN35_08B_ID,
        ],
        loadedModelId: ONDEVICE_MODEL_QWEN35_08B_ID,
      }),
      ONDEVICE_MODEL_QWEN35_08B_ID,
    )
  })

  it('uses the explicit active id when nothing is loaded', () => {
    assert.equal(
      resolveOnDeviceChatModelId({
        activeModelId: ONDEVICE_MODEL_QWEN35_08B_ID,
        installedModelIds: [
          ONDEVICE_MODEL_QWEN35_08B_ID,
          ONDEVICE_MODEL_QWEN35_2B_ID,
        ],
        loadedModelId: '',
      }),
      ONDEVICE_MODEL_QWEN35_08B_ID,
    )
  })

  it('does not invent a 2B fallback when the active id is missing', () => {
    assert.equal(
      resolveOnDeviceChatModelId({
        activeModelId: '',
        installedModelIds: [
          ONDEVICE_MODEL_QWEN35_2B_ID,
          ONDEVICE_MODEL_QWEN35_08B_ID,
        ],
        loadedModelId: '',
      }),
      '',
    )
  })
})
