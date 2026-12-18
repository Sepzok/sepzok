import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  ONDEVICE_MODEL_QWEN35_08B_ID,
  ONDEVICE_MODEL_SMOLLM_135M_ID,
} from '../llm/ondevice/ids.ts'
import { LLM_ENGINE_BYTES, LLM_ENGINE_PACK_ID } from '../llm/ondevice/engine.ts'
import { SPEECH_ENGINE_BYTES, SPEECH_ENGINE_PACK_ID } from '../../../plugins/ondevice-engine-sherpa/web/ondevice/engine.ts'
import {
  SPEECH_ASR_ONDEVICE_ZH_ID,
  SPEECH_TTS_ONDEVICE_XIAOYA_ID,
} from '../speech/ondevice/ids.ts'
import {
  buildDefaultSetupJobs,
  DEFAULT_ONDEVICE_ASR_ID,
  DEFAULT_ONDEVICE_TTS_ID,
  estimateDefaultStackBytes,
  resolveDefaultOnDeviceStack,
  resolveDefaultSlm,
} from './defaultStack.ts'

describe('default on-device stack', () => {
  it('uses Paraformer + Piper and prefers Qwen 0.8B on typical phones', () => {
    assert.equal(DEFAULT_ONDEVICE_ASR_ID, SPEECH_ASR_ONDEVICE_ZH_ID)
    assert.equal(DEFAULT_ONDEVICE_TTS_ID, SPEECH_TTS_ONDEVICE_XIAOYA_ID)
    const stack = resolveDefaultOnDeviceStack({
      abi: 'arm64-v8a',
      totalRamMb: 3800,
    })
    assert.ok(stack)
    assert.equal(stack.asrId, SPEECH_ASR_ONDEVICE_ZH_ID)
    assert.equal(stack.ttsId, SPEECH_TTS_ONDEVICE_XIAOYA_ID)
    assert.equal(stack.slmId, ONDEVICE_MODEL_QWEN35_08B_ID)
    assert.equal(
      resolveDefaultSlm({ abi: 'arm64-v8a', totalRamMb: 8000 })?.id,
      ONDEVICE_MODEL_QWEN35_08B_ID,
    )
  })

  it('falls back to SmolLM when Qwen 0.8B does not fit', () => {
    assert.equal(
      resolveDefaultSlm({ abi: 'arm64-v8a', totalRamMb: 2472 })?.id,
      ONDEVICE_MODEL_SMOLLM_135M_ID,
    )
  })

  it('skips SLM jobs that are already installed', () => {
    const stack = resolveDefaultOnDeviceStack({
      abi: 'arm64-v8a',
      totalRamMb: 3800,
    })
    assert.ok(stack)
    const jobs = buildDefaultSetupJobs({
      stack,
      installedSpeechIds: [stack.asrId],
      installedSlmIds: [stack.slmId!],
      installedEngineIds: [SPEECH_ENGINE_PACK_ID, LLM_ENGINE_PACK_ID],
    })
    assert.deepEqual(jobs, [{ kind: 'speech', id: stack.ttsId }])
  })

  it('still queues missing engines when models are already installed', () => {
    const stack = resolveDefaultOnDeviceStack({
      abi: 'arm64-v8a',
      totalRamMb: 3800,
    })
    assert.ok(stack)
    const jobs = buildDefaultSetupJobs({
      stack,
      installedSpeechIds: [stack.asrId, stack.ttsId],
      installedSlmIds: [stack.slmId!],
    })
    assert.deepEqual(jobs, [
      { kind: 'engine', id: SPEECH_ENGINE_PACK_ID },
      { kind: 'engine', id: LLM_ENGINE_PACK_ID },
    ])
  })

  it('includes speech and chat engine bytes until those engines are installed', () => {
    const stack = resolveDefaultOnDeviceStack({
      abi: 'arm64-v8a',
      totalRamMb: 3800,
    })
    assert.ok(stack)
    const withEngines = estimateDefaultStackBytes(stack, {
      speechEngine: true,
      llmEngine: true,
    })
    const withoutSpeech = estimateDefaultStackBytes(stack, {
      speechEngine: false,
      llmEngine: true,
    })
    const withoutBoth = estimateDefaultStackBytes(stack, {
      speechEngine: false,
      llmEngine: false,
    })
    assert.equal(withoutSpeech, withEngines + SPEECH_ENGINE_BYTES)
    assert.equal(withoutBoth, withEngines + SPEECH_ENGINE_BYTES + LLM_ENGINE_BYTES)
    assert.ok(withoutBoth > 800_000_000)
  })
})
