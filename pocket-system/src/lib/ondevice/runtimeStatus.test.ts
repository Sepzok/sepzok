import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { parseOnDeviceLlmRuntimeStatus } from '../llm/ondevice/infer.ts'

describe('on-device LLM runtime status', () => {
  it('parses loaded model separately from installed files', () => {
    const status = parseOnDeviceLlmRuntimeStatus({
      models: ['qwen35-08b', 'smollm-135m'],
      loadedModelId: '',
    })
    assert.deepEqual(status.installedModelIds, ['qwen35-08b', 'smollm-135m'])
    assert.equal(status.loadedModelId, '')
    assert.equal(status.llmStuck, false)
    assert.equal(status.llmBusy, false)
  })

  it('keeps a running model id and stuck flag', () => {
    const status = parseOnDeviceLlmRuntimeStatus({
      models: ['qwen35-08b'],
      loadedModelId: 'qwen35-08b',
      llmStuck: false,
      llmBusy: true,
    })
    assert.equal(status.loadedModelId, 'qwen35-08b')
    assert.equal(status.llmBusy, true)
  })

  it('parses the tool model separately from the chat SLM', () => {
    const status = parseOnDeviceLlmRuntimeStatus({
      models: ['qwen35-08b', 'needle2'],
      loadedModelId: 'qwen35-08b',
      loadedToolModelId: 'needle2',
    })
    assert.equal(status.loadedModelId, 'qwen35-08b')
    assert.equal(status.loadedToolModelId, 'needle2')
  })
})
