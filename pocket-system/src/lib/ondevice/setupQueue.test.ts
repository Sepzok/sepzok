import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { ONDEVICE_MODEL_QWEN35_08B_ID } from '../llm/ondevice/ids.ts'
import { LLM_ENGINE_PACK_ID } from '../llm/ondevice/engine.ts'
import { SPEECH_ENGINE_PACK_ID } from '../../../plugins/ondevice-engine-sherpa/web/ondevice/engine.ts'
import { SPEECH_ASR_ONDEVICE_LIGHT_ID, SPEECH_ASR_ONDEVICE_ZH_ID } from '../speech/ondevice/ids.ts'
import { createSetupQueue, type SetupQueueDeps } from './setupQueue.ts'

function mockDeps(): SetupQueueDeps & {
  started: string[]
  loaded: string[]
  installed: string[]
} {
  const started: string[] = []
  const loaded: string[] = []
  const installed: string[] = []
  return {
    started,
    loaded,
    installed,
    startDownload: (id) => {
      started.push(id)
    },
    cancelDownload: () => {},
    loadSpeech: async (id) => {
      loaded.push(`speech:${id}`)
    },
    loadSlm: async (id) => {
      loaded.push(`slm:${id}`)
    },
    afterSpeechInstalled: (id) => {
      installed.push(id)
    },
    afterSlmInstalled: (id) => {
      installed.push(id)
    },
  }
}

describe('setupQueue', () => {
  it('downloads then loads each job before starting the next', async () => {
    const deps = mockDeps()
    const q = createSetupQueue(deps)
    q.enqueue([
      { kind: 'speech', id: 'asr-a' },
      { kind: 'speech', id: 'tts-b' },
      { kind: 'slm', id: 'slm-c' },
    ])
    assert.deepEqual(deps.started, ['asr-a'])
    assert.deepEqual(deps.loaded, [])
    q.notifyProgress(SPEECH_ENGINE_PACK_ID, 10, 100)
    assert.equal(
      (q.snapshot() as { engine?: unknown }).engine,
      undefined,
      'engine must be a queue job, not a sidecar field',
    )
    q.notifyProgress('asr-a', 40, 80)
    assert.equal(q.snapshot().items[0]?.phase, 'downloading')
    await q.notifyDone('asr-a')
    assert.deepEqual(deps.installed, ['asr-a'])
    assert.deepEqual(deps.loaded, ['speech:asr-a'])
    assert.deepEqual(deps.started, ['asr-a', 'tts-b'])
    await q.notifyDone('tts-b')
    await q.notifyDone('slm-c')
    assert.deepEqual(deps.loaded, ['speech:asr-a', 'speech:tts-b', 'slm:slm-c'])
    assert.deepEqual(
      q.snapshot().items.map((row) => row.phase),
      ['done', 'done', 'done'],
    )
  })

  it('retries loading the installed speech or chat model without downloading twice', async () => {
    for (const kind of ['speech', 'slm'] as const) {
      const deps = mockDeps()
      let tries = 0
      deps.loadSpeech = deps.loadSlm = async () => {
        if (++tries === 1) throw new Error('load failed')
      }
      const q = createSetupQueue(deps)
      q.enqueue([{ kind, id: 'model' }, { kind: 'pack', id: 'other' }])
      await q.notifyDone('model')
      assert.equal(q.snapshot().items[0].failedAt, 'load')
      assert.equal(q.snapshot().items[1].phase, 'downloading')
      q.retryLoad('model')
      assert.equal(tries, 1)
      await q.notifyDone('other')
      assert.equal(tries, 2)
      assert.equal(q.snapshot().items[0].phase, 'done')
      assert.deepEqual(deps.started, ['model', 'other'])
      assert.deepEqual(deps.installed, ['model'])
    }
  })

  it('restores the load failure if a queued retry is cancelled', async () => {
    for (const cancelAll of [false, true]) {
      const deps = mockDeps()
      let attempts = 0
      deps.loadSpeech = async () => {
        if (++attempts === 1) throw new Error('load failed')
      }
      const q = createSetupQueue(deps)
      q.enqueue([{ kind: 'speech', id: 'model' }, { kind: 'pack', id: 'other' }])
      await q.notifyDone('model')
      q.retryLoad('model')
      assert.equal(q.snapshot().items[0].phase, 'queued')
      if (cancelAll) q.cancelRemaining()
      else q.cancelJobs(['model'])
      const failed = q.snapshot().items[0]
      assert.equal(failed.phase, 'error')
      assert.equal(failed.failedAt, 'load')
      assert.equal(failed.error, 'load failed')
      await q.notifyDone('other')
      assert.equal(attempts, 1)
      q.retryLoad('model')
      await Promise.resolve()
      assert.equal(q.snapshot().items[0].phase, 'done')
      assert.equal(q.snapshot().items[0].error, undefined)
      assert.deepEqual(deps.started, ['model', 'other'])
    }
  })

  it('fails siblings waiting for an engine, runs unrelated work and retries the engine first', async () => {
    const deps = mockDeps()
    deps.isEngineInstalled = () => false
    const q = createSetupQueue(deps)
    const first = { kind: 'speech' as const, id: SPEECH_ASR_ONDEVICE_ZH_ID }
    q.enqueue([first, { kind: 'speech', id: SPEECH_ASR_ONDEVICE_LIGHT_ID }])
    q.notifyError('failed', SPEECH_ENGINE_PACK_ID)
    assert.deepEqual(q.snapshot().items.map((job) => job.failedAt), ['download', 'engine', 'engine'])
    q.enqueue([{ kind: 'pack', id: 'other' }])
    q.enqueue([first])
    await q.notifyDone('other')
    await q.notifyDone(SPEECH_ENGINE_PACK_ID)
    assert.deepEqual(deps.started, [SPEECH_ENGINE_PACK_ID, 'other', SPEECH_ENGINE_PACK_ID, first.id])
  })

  it('ignores a cancelled download error delivered after another job starts', () => {
    const deps = mockDeps()
    const q = createSetupQueue(deps)
    q.enqueue([{ kind: 'pack', id: 'a' }, { kind: 'pack', id: 'b' }])
    q.cancelJobs(['a'])
    q.notifyError('cancelled', 'a')
    assert.equal(q.snapshot().items[1].phase, 'downloading')
    q.enqueue([{ kind: 'pack', id: 'c' }])
    assert.deepEqual(deps.started, ['a', 'b'])
  })

  it('does not start the next job until load finishes', async () => {
    let release: () => void = () => {}
    const hold = new Promise<void>((resolve) => {
      release = resolve
    })
    const started: string[] = []
    const q = createSetupQueue({
      startDownload: (id) => {
        started.push(id)
      },
      cancelDownload: () => {},
      loadSpeech: async () => hold,
      loadSlm: async () => {},
      afterSpeechInstalled: () => {},
      afterSlmInstalled: () => {},
    })
    q.enqueue([
      { kind: 'speech', id: 'asr-a' },
      { kind: 'speech', id: 'tts-b' },
    ])
    const pending = q.notifyDone('asr-a')
    assert.deepEqual(started, ['asr-a'])
    release()
    await pending
    assert.deepEqual(started, ['asr-a', 'tts-b'])
  })

  it('dismiss does not cancel; cancelRemaining stops the rest', () => {
    const deps = mockDeps()
    const q = createSetupQueue(deps)
    q.enqueue([
      { kind: 'speech', id: 'asr-a' },
      { kind: 'speech', id: 'tts-b' },
    ])
    assert.equal(q.snapshot().items[1]?.phase, 'queued')
    q.cancelRemaining()
    assert.equal(q.snapshot().items[0]?.phase, 'error')
    assert.equal(q.snapshot().items[1]?.phase, 'error')
  })

  it('cancelJobs only stops the named ids and continues the rest', async () => {
    const deps = mockDeps()
    const q = createSetupQueue({ ...deps, isEngineInstalled: () => true })
    q.enqueue([
      { kind: 'speech', id: SPEECH_ASR_ONDEVICE_ZH_ID },
      { kind: 'slm', id: ONDEVICE_MODEL_QWEN35_08B_ID },
    ])
    assert.deepEqual(deps.started, [SPEECH_ASR_ONDEVICE_ZH_ID])
    q.cancelJobs([SPEECH_ASR_ONDEVICE_ZH_ID])
    assert.equal(q.snapshot().items[0]?.phase, 'error')
    assert.deepEqual(deps.started, [SPEECH_ASR_ONDEVICE_ZH_ID, ONDEVICE_MODEL_QWEN35_08B_ID])
    await q.notifyDone(ONDEVICE_MODEL_QWEN35_08B_ID)
    assert.equal(q.snapshot().items[1]?.phase, 'done')
  })

  it('queues the speech engine as a job before the model', async () => {
    const deps = mockDeps()
    const q = createSetupQueue({ ...deps, isEngineInstalled: () => false })
    q.enqueue([{ kind: 'speech', id: SPEECH_ASR_ONDEVICE_ZH_ID }])
    assert.deepEqual(deps.started, [SPEECH_ENGINE_PACK_ID])
    assert.ok(q.snapshot().items.some((row) => row.id === SPEECH_ENGINE_PACK_ID && row.kind === 'engine'))
    assert.equal(q.snapshot().items.find((row) => row.id === SPEECH_ASR_ONDEVICE_ZH_ID)?.phase, 'queued')
    await q.notifyDone(SPEECH_ENGINE_PACK_ID)
    assert.deepEqual(deps.started, [SPEECH_ENGINE_PACK_ID, SPEECH_ASR_ONDEVICE_ZH_ID])
    assert.deepEqual(deps.loaded, [])
    await q.notifyDone(SPEECH_ASR_ONDEVICE_ZH_ID)
    assert.deepEqual(deps.loaded, [`speech:${SPEECH_ASR_ONDEVICE_ZH_ID}`])
  })

  it('queues the chat engine as a job before a conversation model', async () => {
    const deps = mockDeps()
    const q = createSetupQueue({ ...deps, isEngineInstalled: () => false })
    q.enqueue([{ kind: 'slm', id: ONDEVICE_MODEL_QWEN35_08B_ID }])
    assert.deepEqual(deps.started, [LLM_ENGINE_PACK_ID])
    await q.notifyDone(LLM_ENGINE_PACK_ID)
    assert.deepEqual(deps.started, [LLM_ENGINE_PACK_ID, ONDEVICE_MODEL_QWEN35_08B_ID])
    await q.notifyDone(ONDEVICE_MODEL_QWEN35_08B_ID)
    assert.deepEqual(deps.loaded, [`slm:${ONDEVICE_MODEL_QWEN35_08B_ID}`])
  })

  it('canceling an engine also cancels models still waiting on it', () => {
    const deps = mockDeps()
    const q = createSetupQueue({ ...deps, isEngineInstalled: () => false })
    q.enqueue([
      { kind: 'speech', id: SPEECH_ASR_ONDEVICE_ZH_ID },
      { kind: 'slm', id: ONDEVICE_MODEL_QWEN35_08B_ID },
    ])
    assert.deepEqual(deps.started, [SPEECH_ENGINE_PACK_ID])
    q.cancelJobs([SPEECH_ENGINE_PACK_ID])
    const snap = q.snapshot()
    assert.equal(snap.items.find((row) => row.id === SPEECH_ENGINE_PACK_ID)?.phase, 'error')
    assert.equal(snap.items.find((row) => row.id === SPEECH_ASR_ONDEVICE_ZH_ID)?.phase, 'error')
    assert.equal(
      snap.items.find((row) => row.id === ONDEVICE_MODEL_QWEN35_08B_ID)?.phase,
      'queued',
    )
    assert.deepEqual(deps.started, [SPEECH_ENGINE_PACK_ID, LLM_ENGINE_PACK_ID])
  })

  it('does not enqueue an already installed engine', () => {
    const deps = mockDeps()
    const q = createSetupQueue({ ...deps, isEngineInstalled: () => true })
    q.enqueue([{ kind: 'speech', id: SPEECH_ASR_ONDEVICE_ZH_ID }])
    assert.deepEqual(deps.started, [SPEECH_ASR_ONDEVICE_ZH_ID])
    assert.equal(
      q.snapshot().items.some((row) => row.id === SPEECH_ENGINE_PACK_ID),
      false,
    )
  })
})
