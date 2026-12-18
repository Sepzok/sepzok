import assert from 'node:assert/strict'
import { afterEach, describe, it } from 'node:test'
import {
  __setSpeechAutoUnloadDepsForTests,
  noteAutoLoadedSpeechPack,
  noteSpeechPackUsed,
  noteSpeechPackUserManaged,
  resetSpeechAutoUnloadForTests,
  shouldAutoStartSpeechPack,
  sweepSpeechAutoUnloads,
  SPEECH_AUTO_UNLOAD_IDLE_MS,
  type OnDeviceSpeechDirection,
} from '../../../../plugins/ondevice-engine-sherpa/web/ondevice/autostart.ts'
import type { SpeechOnDeviceRuntimeStatus } from '../../../../plugins/ondevice-engine-sherpa/web/ondevice/infer.ts'

function runtime(partial: Partial<SpeechOnDeviceRuntimeStatus> = {}): SpeechOnDeviceRuntimeStatus {
  return {
    installedPackIds: [],
    loadedAsrPackId: '',
    loadedTtsPackId: '',
    asrStuck: false,
    ttsStuck: false,
    asrBusy: false,
    ttsBusy: false,
    ...partial,
  }
}

afterEach(() => {
  resetSpeechAutoUnloadForTests()
  __setSpeechAutoUnloadDepsForTests(null)
})

describe('shouldAutoStartSpeechPack', () => {
  const cases: Array<{
    name: string
    input: {
      packId: string | undefined
      canUse: boolean
      runtime: SpeechOnDeviceRuntimeStatus | null
      direction: OnDeviceSpeechDirection
    }
    expected: boolean
  }> = [
    {
      name: 'skips without a pack id',
      input: { packId: undefined, canUse: true, runtime: runtime(), direction: 'asr' },
      expected: false,
    },
    {
      name: 'skips when native engine is unavailable',
      input: {
        packId: 'speech-asr-ondevice-zh',
        canUse: false,
        runtime: runtime(),
        direction: 'asr',
      },
      expected: false,
    },
    {
      name: 'skips when runtime status is unknown',
      input: {
        packId: 'speech-asr-ondevice-zh',
        canUse: true,
        runtime: null,
        direction: 'asr',
      },
      expected: false,
    },
    {
      name: 'loads when the wired ASR pack is not loaded',
      input: {
        packId: 'speech-asr-ondevice-zh',
        canUse: true,
        runtime: runtime({ loadedAsrPackId: '' }),
        direction: 'asr',
      },
      expected: true,
    },
    {
      name: 'loads when another ASR pack is loaded',
      input: {
        packId: 'speech-asr-ondevice-zh',
        canUse: true,
        runtime: runtime({ loadedAsrPackId: 'speech-asr-ondevice-multilang' }),
        direction: 'asr',
      },
      expected: true,
    },
    {
      name: 'skips when the wired ASR pack is already loaded',
      input: {
        packId: 'speech-asr-ondevice-zh',
        canUse: true,
        runtime: runtime({ loadedAsrPackId: 'speech-asr-ondevice-zh' }),
        direction: 'asr',
      },
      expected: false,
    },
    {
      name: 'loads when the wired TTS pack is not loaded',
      input: {
        packId: 'speech-tts-ondevice-xiaoya',
        canUse: true,
        runtime: runtime({ loadedTtsPackId: '' }),
        direction: 'tts',
      },
      expected: true,
    },
    {
      name: 'skips when the wired TTS pack is already loaded',
      input: {
        packId: 'speech-tts-ondevice-xiaoya',
        canUse: true,
        runtime: runtime({ loadedTtsPackId: 'speech-tts-ondevice-xiaoya' }),
        direction: 'tts',
      },
      expected: false,
    },
  ]

  for (const c of cases) {
    it(c.name, () => {
      assert.equal(shouldAutoStartSpeechPack(c.input), c.expected)
    })
  }
})

describe('speech auto-load idle unload', () => {
  it('unloads an auto-loaded pack once the idle window passes', () => {
    const unloaded: string[] = []
    __setSpeechAutoUnloadDepsForTests({
      canUse: () => true,
      runtime: () => runtime(),
      unload: (packId) => unloaded.push(packId),
      isImeAsrActive: () => false,
      now: () => 1_000,
    })
    noteAutoLoadedSpeechPack('speech-tts-ondevice-xiaoya', 'tts')
    const done = sweepSpeechAutoUnloads(1_000 + SPEECH_AUTO_UNLOAD_IDLE_MS + 1)
    assert.deepEqual(done, ['speech-tts-ondevice-xiaoya'])
    assert.deepEqual(unloaded, ['speech-tts-ondevice-xiaoya'])
  })

  it('keeps a pack loaded while it is used within the idle window', () => {
    const unloaded: string[] = []
    let clock = 0
    __setSpeechAutoUnloadDepsForTests({
      canUse: () => true,
      runtime: () => runtime(),
      unload: (packId) => unloaded.push(packId),
      isImeAsrActive: () => false,
      now: () => clock,
    })
    noteAutoLoadedSpeechPack('speech-asr-ondevice-zh', 'asr') // lastUsed=0
    clock = SPEECH_AUTO_UNLOAD_IDLE_MS - 1
    assert.deepEqual(sweepSpeechAutoUnloads(clock), [])
    // A use resets the idle window to the current clock.
    noteSpeechPackUsed('speech-asr-ondevice-zh') // lastUsed=IDLE-1
    clock = SPEECH_AUTO_UNLOAD_IDLE_MS - 1 + SPEECH_AUTO_UNLOAD_IDLE_MS - 1
    assert.deepEqual(sweepSpeechAutoUnloads(clock), [])
    clock += 2 // past the reset window
    assert.deepEqual(sweepSpeechAutoUnloads(clock), ['speech-asr-ondevice-zh'])
    assert.deepEqual(unloaded, ['speech-asr-ondevice-zh'])
  })

  it('does not unload the ASR pack while the Sepzok IME input view is active', () => {
    const unloaded: string[] = []
    __setSpeechAutoUnloadDepsForTests({
      canUse: () => true,
      runtime: () => runtime(),
      unload: (packId) => unloaded.push(packId),
      isImeAsrActive: () => true,
      now: () => 1_000,
    })
    noteAutoLoadedSpeechPack('speech-asr-ondevice-zh', 'asr')
    assert.deepEqual(
      sweepSpeechAutoUnloads(1_000 + SPEECH_AUTO_UNLOAD_IDLE_MS + 1),
      [],
    )
    // TTS is not IME-critical, so it still unloads.
    noteAutoLoadedSpeechPack('speech-tts-ondevice-xiaoya', 'tts')
    assert.deepEqual(
      sweepSpeechAutoUnloads(1_000 + SPEECH_AUTO_UNLOAD_IDLE_MS + 1),
      ['speech-tts-ondevice-xiaoya'],
    )
  })

  it('skips a busy pack and unloads it on the next sweep', () => {
    const unloaded: string[] = []
    let busy = true
    __setSpeechAutoUnloadDepsForTests({
      canUse: () => true,
      runtime: () => runtime({ ttsBusy: busy }),
      unload: (packId) => unloaded.push(packId),
      isImeAsrActive: () => false,
      now: () => 1_000,
    })
    noteAutoLoadedSpeechPack('speech-tts-ondevice-xiaoya', 'tts')
    assert.deepEqual(
      sweepSpeechAutoUnloads(1_000 + SPEECH_AUTO_UNLOAD_IDLE_MS + 1),
      [],
    )
    busy = false
    assert.deepEqual(
      sweepSpeechAutoUnloads(1_000 + SPEECH_AUTO_UNLOAD_IDLE_MS + 1),
      ['speech-tts-ondevice-xiaoya'],
    )
  })

  it('stops auto-managing a pack the user loaded in settings', () => {
    const unloaded: string[] = []
    __setSpeechAutoUnloadDepsForTests({
      canUse: () => true,
      runtime: () => runtime(),
      unload: (packId) => unloaded.push(packId),
      isImeAsrActive: () => false,
      now: () => 1_000,
    })
    noteAutoLoadedSpeechPack('speech-asr-ondevice-zh', 'asr')
    noteSpeechPackUserManaged('speech-asr-ondevice-zh')
    assert.deepEqual(
      sweepSpeechAutoUnloads(1_000 + SPEECH_AUTO_UNLOAD_IDLE_MS + 1),
      [],
    )
    assert.deepEqual(unloaded, [])
  })
})
