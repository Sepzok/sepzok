import assert from 'node:assert/strict'
import { afterEach, describe, it } from 'node:test'
import {
  canSpeakHostTtsText,
  clearHostTtsUserSpeech,
  isHostTtsHeld,
  isHostTtsPlaying,
  noteHostTtsUserSpeech,
  playHostTts,
  setHostTtsLabMuted,
  shouldHoldHostTts,
  stopHostTts,
  subscribeHostTtsPlaying,
} from '../../../plugins/speech-synthesis/web/playHostTts.ts'

type FakeAudio = HTMLAudioElement & {
  ended?: () => void
}

function makeAudio(): {
  created: string[]
  last: FakeAudio | null
  createAudio: (src: string) => HTMLAudioElement
} {
  const created: string[] = []
  let last: FakeAudio | null = null
  return {
    created,
    get last() {
      return last
    },
    createAudio(src: string) {
      created.push(src)
      const audio = {
        src,
        paused: true,
        onended: null as ((this: HTMLAudioElement, ev: Event) => void) | null,
        play() {
          this.paused = false
          return Promise.resolve()
        },
        pause() {
          this.paused = true
        },
      } as FakeAudio
      last = audio
      return audio
    },
  }
}

afterEach(() => {
  setHostTtsLabMuted(false)
  stopHostTts()
  clearHostTtsUserSpeech()
})

describe('playHostTts', () => {
  it('lab mute skips synthesize so create e2e does not own the main thread', async () => {
    setHostTtsLabMuted(true)
    let calls = 0
    const result = await playHostTts('首次朗读', {
      synthesize: async () => {
        calls += 1
        return { audioBase64: 'QQ==', mimeType: 'audio/wav' }
      },
    })
    assert.equal(result.ok, false)
    if (!result.ok) assert.equal(result.reason, 'cancelled')
    assert.equal(calls, 0)
  })

  it('rejects empty text without synthesizing', async () => {
    let calls = 0
    const result = await playHostTts('   ', {
      synthesize: async () => {
        calls += 1
        return { audioBase64: 'QQ==', mimeType: 'audio/wav' }
      },
    })
    assert.equal(result.ok, false)
    if (!result.ok) assert.equal(result.reason, 'empty')
    assert.equal(calls, 0)
    assert.equal(canSpeakHostTtsText(''), false)
    assert.equal(canSpeakHostTtsText('  hi  '), true)
  })

  it('treats native playback as already playing', async () => {
    const fake = makeAudio()
    const result = await playHostTts('本机朗读', {
      synthesize: async (args) => {
        assert.equal(args.play, true)
        return { audioBase64: '', mimeType: 'audio/wav', played: true }
      },
      createAudio: fake.createAudio,
    })
    assert.equal(result.ok, true)
    assert.equal(fake.created.length, 0)
    assert.equal(isHostTtsPlaying(), false)
  })

  it('plays host synthesis audio', async () => {
    const fake = makeAudio()
    const result = await playHostTts('今天也要加油呀', {
      synthesize: async (args) => {
        assert.equal(args.text, '今天也要加油呀')
        return { audioBase64: 'QQ==', mimeType: 'audio/mpeg' }
      },
      createAudio: fake.createAudio,
    })
    assert.equal(result.ok, true)
    assert.match(fake.created[0] || '', /^(blob:|data:audio\/mpeg;base64,QQ==)/)
    assert.equal(isHostTtsPlaying(), true)
  })

  it('treats missing audio as unavailable', async () => {
    const result = await playHostTts('你好', {
      synthesize: async () => ({ audioBase64: '', mimeType: 'audio/wav' }),
    })
    assert.equal(result.ok, false)
    if (!result.ok) assert.equal(result.reason, 'unavailable')
  })

  it('returns failed for other synthesize errors', async () => {
    const result = await playHostTts('你好', {
      synthesize: async () => {
        throw new Error('豆包语音合成未返回音频')
      },
    })
    assert.equal(result.ok, false)
    if (!result.ok) assert.equal(result.reason, 'failed')
  })

  it('maps preview / unpaired errors to unavailable', async () => {
    const result = await playHostTts('你好', {
      synthesize: async () => {
        throw new Error('Audio unavailable')
      },
    })
    assert.equal(result.ok, false)
    if (!result.ok) assert.equal(result.reason, 'unavailable')
  })

  it('does not notify onEnded after stop', async () => {
    const fake = makeAudio()
    let ended = 0
    const result = await playHostTts('停', {
      synthesize: async () => ({ audioBase64: 'QQ==', mimeType: 'audio/wav' }),
      createAudio: fake.createAudio,
      onEnded: () => {
        ended += 1
      },
    })
    assert.equal(result.ok, true)
    stopHostTts()
    fake.last?.onended?.call(fake.last as HTMLAudioElement, {} as Event)
    assert.equal(ended, 0)
  })

  it('notifies when playback ends', async () => {
    const fake = makeAudio()
    let ended = 0
    const result = await playHostTts('结束', {
      synthesize: async () => ({ audioBase64: 'QQ==', mimeType: 'audio/wav' }),
      createAudio: fake.createAudio,
      onEnded: () => {
        ended += 1
      },
    })
    assert.equal(result.ok, true)
    fake.last?.onended?.call(fake.last as HTMLAudioElement, {} as Event)
    assert.equal(ended, 1)
    assert.equal(isHostTtsPlaying(), false)
  })

  it('does not let a stale native result cancel the next line', async () => {
    let releaseFirst!: () => void
    let beganFirst!: () => void
    const pendingFirst = new Promise<{
      audioBase64: string
      mimeType: string
      played?: boolean
    }>((resolve) => {
      releaseFirst = () =>
        resolve({ audioBase64: '', mimeType: 'audio/wav', played: true })
    })
    const firstStarted = new Promise<void>((resolve) => {
      beganFirst = resolve
    })
    const fake = makeAudio()
    const first = playHostTts('先本机', {
      synthesize: async () => {
        beganFirst()
        return pendingFirst
      },
      createAudio: fake.createAudio,
    })
    await firstStarted
    const second = playHostTts('再云端', {
      synthesize: async () => ({ audioBase64: 'QQ==', mimeType: 'audio/wav' }),
      createAudio: fake.createAudio,
    })
    releaseFirst()
    const [firstResult, secondResult] = await Promise.all([first, second])
    assert.equal(firstResult.ok, false)
    if (!firstResult.ok) assert.equal(firstResult.reason, 'cancelled')
    assert.equal(secondResult.ok, true)
    assert.match(fake.created[0] || '', /^(blob:|data:audio\/wav)/)
  })

  it('stops native playback when a stale play:true synthesize returns', async () => {
    let releaseFirst!: () => void
    let beganFirst!: () => void
    let nativeStops = 0
    const pendingFirst = new Promise<{
      audioBase64: string
      mimeType: string
      played?: boolean
    }>((resolve) => {
      releaseFirst = () =>
        resolve({ audioBase64: '', mimeType: 'audio/wav', played: true })
    })
    const firstStarted = new Promise<void>((resolve) => {
      beganFirst = resolve
    })
    const fake = makeAudio()
    const first = playHostTts('先本机', {
      synthesize: async () => {
        beganFirst()
        return pendingFirst
      },
      createAudio: fake.createAudio,
      stopNative: () => {
        nativeStops += 1
      },
    })
    await firstStarted
    const second = playHostTts('再云端', {
      synthesize: async () => ({ audioBase64: 'QQ==', mimeType: 'audio/wav' }),
      createAudio: fake.createAudio,
    })
    releaseFirst()
    const [firstResult, secondResult] = await Promise.all([first, second])
    assert.equal(firstResult.ok, false)
    if (!firstResult.ok) assert.equal(firstResult.reason, 'cancelled')
    assert.equal(secondResult.ok, true)
    assert.equal(nativeStops, 1)
    assert.equal(fake.created.length, 1)
  })

  it('stop cancels an in-flight synthesize', async () => {
    let release!: () => void
    const pending = new Promise<{ audioBase64: string; mimeType: string }>(
      (resolve) => {
        release = () => resolve({ audioBase64: 'QQ==', mimeType: 'audio/wav' })
      },
    )
    const playing = playHostTts('慢一点', {
      synthesize: async () => pending,
    })
    stopHostTts()
    release()
    const result = await playing
    assert.equal(result.ok, false)
    if (!result.ok) assert.equal(result.reason, 'cancelled')
    assert.equal(isHostTtsPlaying(), false)
  })

  it('only synthesizes the latest line when several are queued', async () => {
    const texts: string[] = []
    const fake = makeAudio()
    const first = playHostTts('状态甲', {
      synthesize: async (args) => {
        texts.push(args.text)
        return { audioBase64: 'QQ==', mimeType: 'audio/wav' }
      },
      createAudio: fake.createAudio,
    })
    const middle = playHostTts('状态乙', {
      synthesize: async (args) => {
        texts.push(args.text)
        return { audioBase64: 'QUE=', mimeType: 'audio/wav' }
      },
      createAudio: fake.createAudio,
    })
    const last = playHostTts('先看看预览，还要改什么？', {
      synthesize: async (args) => {
        texts.push(args.text)
        return { audioBase64: 'QUI=', mimeType: 'audio/wav' }
      },
      createAudio: fake.createAudio,
    })
    const [firstResult, middleResult, lastResult] = await Promise.all([
      first,
      middle,
      last,
    ])
    assert.equal(firstResult.ok, false)
    if (!firstResult.ok) assert.equal(firstResult.reason, 'cancelled')
    assert.equal(middleResult.ok, false)
    if (!middleResult.ok) assert.equal(middleResult.reason, 'cancelled')
    assert.equal(lastResult.ok, true)
    assert.deepEqual(texts, ['先看看预览，还要改什么？'])
  })

  it('skips a superseded middle line after the in-flight synthesize', async () => {
    const texts: string[] = []
    let releaseFirst!: () => void
    let beganFirst!: () => void
    const pendingFirst = new Promise<{ audioBase64: string; mimeType: string }>(
      (resolve) => {
        releaseFirst = () =>
          resolve({ audioBase64: 'QQ==', mimeType: 'audio/wav' })
      },
    )
    const firstStarted = new Promise<void>((resolve) => {
      beganFirst = resolve
    })
    const fake = makeAudio()
    const first = playHostTts('状态甲', {
      synthesize: async (args) => {
        texts.push(args.text)
        beganFirst()
        return pendingFirst
      },
      createAudio: fake.createAudio,
    })
    await firstStarted
    const middle = playHostTts('状态乙', {
      synthesize: async (args) => {
        texts.push(args.text)
        return { audioBase64: 'QUE=', mimeType: 'audio/wav' }
      },
      createAudio: fake.createAudio,
    })
    const last = playHostTts('先看看预览，还要改什么？', {
      synthesize: async (args) => {
        texts.push(args.text)
        return { audioBase64: 'QUI=', mimeType: 'audio/wav' }
      },
      createAudio: fake.createAudio,
    })
    releaseFirst()
    const [firstResult, middleResult, lastResult] = await Promise.all([
      first,
      middle,
      last,
    ])
    assert.equal(firstResult.ok, false)
    if (!firstResult.ok) assert.equal(firstResult.reason, 'cancelled')
    assert.equal(middleResult.ok, false)
    if (!middleResult.ok) assert.equal(middleResult.reason, 'cancelled')
    assert.equal(lastResult.ok, true)
    assert.deepEqual(texts, ['状态甲', '先看看预览，还要改什么？'])
  })

  it('notifies subscribers when playback starts and stops', async () => {
    const seen: boolean[] = []
    const unsub = subscribeHostTtsPlaying((playing) => {
      seen.push(playing)
    })
    const fake = makeAudio()
    await playHostTts('订阅', {
      synthesize: async () => ({ audioBase64: 'QQ==', mimeType: 'audio/wav' }),
      createAudio: fake.createAudio,
    })
    stopHostTts()
    unsub()
    assert.equal(seen[0], false)
    assert.ok(seen.includes(true))
    assert.equal(seen.at(-1), false)
  })

  it('holds playback while the user is speaking', async () => {
    assert.equal(
      shouldHoldHostTts({ userSpokeAt: 1000, now: 1500, holding: false }),
      true,
    )
    assert.equal(
      shouldHoldHostTts({ userSpokeAt: 1000, now: 1900, holding: false }),
      false,
    )
    assert.equal(
      shouldHoldHostTts({ userSpokeAt: null, now: 9000, holding: true }),
      true,
    )
    const fake = makeAudio()
    await playHostTts('先说', {
      synthesize: async () => ({ audioBase64: 'QQ==', mimeType: 'audio/wav' }),
      createAudio: fake.createAudio,
    })
    assert.equal(isHostTtsPlaying(), true)
    noteHostTtsUserSpeech()
    assert.equal(isHostTtsHeld(), true)
    assert.equal(isHostTtsPlaying(), false)
    const blocked = await playHostTts('再说', {
      synthesize: async () => ({ audioBase64: 'QQ==', mimeType: 'audio/wav' }),
      createAudio: fake.createAudio,
    })
    assert.equal(blocked.ok, false)
    if (!blocked.ok) assert.equal(blocked.reason, 'cancelled')
  })
})
