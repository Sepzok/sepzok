import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { installChannelSlot } from '../capability/query.ts'
import { resetHostPluginRuntimeForTests } from '../capability/context.ts'
import { registerChannelRegistrars } from '../capability/registrars.assembled.ts'
import { LLM_ENGINE_PACK_ID } from '../llm/ondevice/engine.ts'
import { ONDEVICE_MODEL_QWEN35_08B_ID } from '../llm/ondevice/ids.ts'
import { SPEECH_ENGINE_PACK_ID } from '../../../plugins/ondevice-engine-sherpa/web/ondevice/engine.ts'
import { SPEECH_ASR_ONDEVICE_ZH_ID } from '../speech/ondevice/ids.ts'
import {
  listOnDeviceEngineCatalog,
  getOnDeviceEngineCatalogRow,
} from './engineCatalog.ts'
import {
  formatModuleListDownloadLabel,
  moduleListDownloadCopyKind,
  moduleListDownloadPercent,
  moduleListDownloadStatus,
} from './moduleListStatus.ts'
import type { SetupQueueSnapshot } from './setupQueue.ts'

describe('on-device engine catalog', () => {
  it('lists the four base engines and skips wasm / needle / emotion', () => {
    assert.deepEqual(listOnDeviceEngineCatalog(), [])
    installChannelSlot({
      capabilities: {
        'ondevice.speech': 'on',
        'ondevice.llm': 'on',
        'ondevice.image': 'on',
        'ondevice.ocr': 'on',
      },
    })
    try {
    registerChannelRegistrars()
    const ids = listOnDeviceEngineCatalog().map((row) => row.id)
    assert.deepEqual(ids, [
      SPEECH_ENGINE_PACK_ID,
      LLM_ENGINE_PACK_ID,
      'image-engine-ondevice',
      'ocr-engine-ondevice',
    ])
    assert.equal(ids.includes('speech-engine-ondevice-wasm'), false)
    assert.equal(ids.includes('needle-engine-ondevice'), false)
    assert.equal(ids.includes('speech-emotion-engine-ondevice'), false)
    assert.equal(getOnDeviceEngineCatalogRow(SPEECH_ENGINE_PACK_ID)?.openPage, 'speech-engine')
    assert.equal(getOnDeviceEngineCatalogRow(LLM_ENGINE_PACK_ID)?.openPage, 'modules-item')
    } finally {
      resetHostPluginRuntimeForTests()
      installChannelSlot(null)
    }
  })
})

describe('module list download status', () => {
  it('shows engine progress on the model row while the engine job is still running', () => {
    const snap: SetupQueueSnapshot = {
      activeIndex: 0,
      items: [
        {
          kind: 'engine',
          id: SPEECH_ENGINE_PACK_ID,
          phase: 'downloading',
          received: 40,
          total: 100,
        },
        {
          kind: 'speech',
          id: SPEECH_ASR_ONDEVICE_ZH_ID,
          phase: 'queued',
          received: 0,
          total: 0,
        },
      ],
    }
    const engine = moduleListDownloadStatus(SPEECH_ENGINE_PACK_ID, snap)
    assert.equal(engine.phase, 'downloading')
    assert.equal(engine.source, 'self')
    assert.equal(moduleListDownloadPercent(engine), 40)
    assert.equal(moduleListDownloadCopyKind(SPEECH_ENGINE_PACK_ID, engine), 'engine')
    const model = moduleListDownloadStatus(SPEECH_ASR_ONDEVICE_ZH_ID, snap)
    assert.equal(model.phase, 'downloading')
    assert.equal(model.source, 'engine')
    assert.equal(moduleListDownloadPercent(model), 40)
    assert.equal(moduleListDownloadCopyKind(SPEECH_ASR_ONDEVICE_ZH_ID, model), 'engine')
    assert.notEqual(model.phase, 'waiting')
    assert.equal(
      formatModuleListDownloadLabel(SPEECH_ASR_ONDEVICE_ZH_ID, model, {
        engine: '正在下载引擎',
        enginePct: (pct) => `正在下载引擎 ${pct}%`,
        model: '正在下载模型',
        modelPct: (pct) => `正在下载模型 ${pct}%`,
        waiting: '排队中',
        loading: '正在加载',
      }),
      '正在下载引擎 40%',
    )
  })

  it('uses the model pack progress only after the engine job is done', () => {
    const snap: SetupQueueSnapshot = {
      activeIndex: 1,
      items: [
        {
          kind: 'engine',
          id: LLM_ENGINE_PACK_ID,
          phase: 'done',
          received: 10,
          total: 10,
        },
        {
          kind: 'slm',
          id: ONDEVICE_MODEL_QWEN35_08B_ID,
          phase: 'downloading',
          received: 20,
          total: 80,
        },
      ],
    }
    assert.equal(moduleListDownloadStatus(LLM_ENGINE_PACK_ID, snap).phase, 'idle')
    const model = moduleListDownloadStatus(ONDEVICE_MODEL_QWEN35_08B_ID, snap)
    assert.equal(model.phase, 'downloading')
    assert.equal(model.source, 'self')
    assert.equal(moduleListDownloadPercent(model), 25)
    assert.equal(moduleListDownloadCopyKind(ONDEVICE_MODEL_QWEN35_08B_ID, model), 'model')
  })

  it('keeps a queued model waiting when its engine is also still queued', () => {
    const snap: SetupQueueSnapshot = {
      activeIndex: 0,
      items: [
        {
          kind: 'engine',
          id: SPEECH_ENGINE_PACK_ID,
          phase: 'queued',
          received: 0,
          total: 0,
        },
        {
          kind: 'speech',
          id: SPEECH_ASR_ONDEVICE_ZH_ID,
          phase: 'queued',
          received: 0,
          total: 0,
        },
      ],
    }
    const model = moduleListDownloadStatus(SPEECH_ASR_ONDEVICE_ZH_ID, snap)
    assert.equal(model.phase, 'waiting')
    assert.equal(model.source, 'self')
    assert.equal(moduleListDownloadCopyKind(SPEECH_ASR_ONDEVICE_ZH_ID, model), 'waiting')
  })

  it('does not paint engine progress on a pack that is not in the queue', () => {
    const snap: SetupQueueSnapshot = {
      activeIndex: 0,
      items: [
        {
          kind: 'engine',
          id: SPEECH_ENGINE_PACK_ID,
          phase: 'downloading',
          received: 40,
          total: 100,
        },
      ],
    }
    const model = moduleListDownloadStatus(SPEECH_ASR_ONDEVICE_ZH_ID, snap)
    assert.equal(model.phase, 'idle')
    assert.equal(moduleListDownloadCopyKind(SPEECH_ASR_ONDEVICE_ZH_ID, model), '')
  })

  it('does not treat a missing queue row as a 0% download', () => {
    const snap: SetupQueueSnapshot = { activeIndex: -1, items: [] }
    const status = moduleListDownloadStatus(SPEECH_ASR_ONDEVICE_ZH_ID, snap)
    assert.equal(status.phase, 'idle')
    assert.equal(moduleListDownloadPercent(status), 0)
  })
})
