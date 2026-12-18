import assert from 'node:assert/strict'
import { afterEach, describe, it } from 'node:test'
import {
  canStoreTtsClip,
  createMemoryTtsClipCacheStore,
  HOST_TTS_CACHE_APP_ID,
  clearTtsClipCache,
  listTtsClipCache,
  normalizeTtsClipText,
  resetTtsClipCacheForTests,
  ttsClipCacheBytesByAppId,
  setTtsClipCacheLimitsForTests,
  setTtsClipCacheNowForTests,
  setTtsClipCacheStoreForTests,
  ttsClipCacheAppIdFromArgs,
  ttsClipCacheKey,
  ttsClipCacheKeyMaterial,
  withTtsClipCache,
} from '../../../plugins/speech-synthesis/web/ttsClipCache.ts'

afterEach(() => {
  resetTtsClipCacheForTests()
})

describe('ttsClipCache key', () => {
  it('normalizes text and changes when speaker / emotion / style / speed / backend change', async () => {
    assert.equal(normalizeTtsClipText('  开始   游戏  '), '开始 游戏')
    const base = {
      text: '  开始   游戏  ',
      speaker: 'xiaoya',
      emotion: 'happy',
      style: 'soft',
      speed: 1,
      backendId: 'speech-tts',
    }
    const same = ttsClipCacheKeyMaterial({
      ...base,
      text: '开始 游戏',
    })
    assert.equal(ttsClipCacheKeyMaterial(base), same)
    assert.notEqual(
      ttsClipCacheKeyMaterial(base),
      ttsClipCacheKeyMaterial({ ...base, speaker: 'zf_001' }),
    )
    assert.notEqual(
      ttsClipCacheKeyMaterial(base),
      ttsClipCacheKeyMaterial({ ...base, emotion: 'sad' }),
    )
    assert.notEqual(
      ttsClipCacheKeyMaterial(base),
      ttsClipCacheKeyMaterial({ ...base, style: '' }),
    )
    assert.notEqual(
      ttsClipCacheKeyMaterial(base),
      ttsClipCacheKeyMaterial({ ...base, speed: 1.2 }),
    )
    assert.notEqual(
      ttsClipCacheKeyMaterial(base),
      ttsClipCacheKeyMaterial({ ...base, backendId: 'speech-tts-ondevice-xiaoya' }),
    )
    const hashed = await ttsClipCacheKey(base)
    assert.match(hashed, /^[0-9a-f]{64}$/)
    assert.notEqual(hashed, await ttsClipCacheKey({ ...base, speaker: 'zf_001' }))
  })

  it('does not store empty played clips', () => {
    assert.equal(canStoreTtsClip({ audioBase64: '', mimeType: 'audio/wav', played: true }), false)
    assert.equal(canStoreTtsClip({ audioBase64: 'QQ==', mimeType: 'audio/wav' }), true)
    assert.equal(ttsClipCacheAppIdFromArgs({}), HOST_TTS_CACHE_APP_ID)
    assert.equal(ttsClipCacheAppIdFromArgs({ appId: ' shop ' }), 'shop')
  })
})

describe('withTtsClipCache', () => {
  it('hits skip synthesize; miss synthesizes once and stores both button and customer lines', async () => {
    let calls = 0
    const speak = (text: string, speaker: string) =>
      withTtsClipCache({
        appId: 'shop',
        backendId: 'speech-tts',
        text,
        speaker,
        speed: 1,
        synthesize: async () => {
          calls += 1
          return {
            audioBase64: `${text}:${speaker}:${calls}`,
            mimeType: 'audio/mpeg',
            speaker,
          }
        },
      })

    const firstShort = await speak('开始', 'xiaoya')
    const firstLong = await speak('欢迎光临小雅面馆，今日特色是番茄牛腩。', 'zf_001')
    assert.equal(calls, 2)
    const againShort = await speak('开始', 'xiaoya')
    const againLong = await speak('欢迎光临小雅面馆，今日特色是番茄牛腩。', 'zf_001')
    assert.equal(calls, 2)
    assert.equal(againShort.audioBase64, firstShort.audioBase64)
    assert.equal(againLong.audioBase64, firstLong.audioBase64)
    await speak('开始', 'zf_001')
    assert.equal(calls, 3)
  })

  it('shares one synthesize for concurrent same key', async () => {
    let calls = 0
    let release!: () => void
    const gate = new Promise<void>((resolve) => {
      release = resolve
    })
    const speak = () =>
      withTtsClipCache({
        appId: 'shop',
        backendId: 'speech-tts',
        text: '开始',
        speaker: 'xiaoya',
        synthesize: async () => {
          calls += 1
          await gate
          return { audioBase64: 'clip', mimeType: 'audio/mpeg', speaker: 'xiaoya' }
        },
      })
    const a = speak()
    const b = speak()
    release()
    const [ra, rb] = await Promise.all([a, b])
    assert.equal(calls, 1)
    assert.equal(ra.audioBase64, 'clip')
    assert.equal(rb.audioBase64, 'clip')
  })

  it('does not persist empty played audio', async () => {
    let calls = 0
    const speak = () =>
      withTtsClipCache({
        appId: 'shop',
        backendId: 'speech-tts-ondevice-xiaoya',
        text: '本机直出',
        synthesize: async () => {
          calls += 1
          return { audioBase64: '', mimeType: 'audio/wav', played: true }
        },
      })
    await speak()
    await speak()
    assert.equal(calls, 2)
  })

  it('evicts unpinned before pinned when the app quota fills', async () => {
    setTtsClipCacheLimitsForTests({
      appBytes: 25,
      appEntries: 10,
      globalBytes: 1000,
    })
    let clock = 1
    setTtsClipCacheNowForTests(() => clock++)
    const speak = (text: string, pin: boolean, audio: string) =>
      withTtsClipCache({
        appId: 'shop',
        backendId: 'speech-tts',
        text,
        pin,
        synthesize: async () => ({
          audioBase64: audio,
          mimeType: 'audio/mpeg',
        }),
      })

    await speak('钉住按钮', true, '1234567890')
    await speak('一次性长文', false, 'abcdefghij')
    await speak('新的客户句', false, 'ABCDEFGHIJ')

    let laterCalls = 0
    await withTtsClipCache({
      appId: 'shop',
      backendId: 'speech-tts',
      text: '钉住按钮',
      pin: true,
      synthesize: async () => {
        laterCalls += 1
        return { audioBase64: 'miss', mimeType: 'audio/mpeg' }
      },
    })
    assert.equal(laterCalls, 0)

    let evictedCalls = 0
    await withTtsClipCache({
      appId: 'shop',
      backendId: 'speech-tts',
      text: '一次性长文',
      synthesize: async () => {
        evictedCalls += 1
        return { audioBase64: 'again', mimeType: 'audio/mpeg' }
      },
    })
    assert.equal(evictedCalls, 1)
  })

  it('keeps isolated memory store for tests', async () => {
    const other = createMemoryTtsClipCacheStore()
    await other.put({
      appId: 'other',
      key: 'x',
      audioBase64: 'nope',
      mimeType: 'audio/mpeg',
      pinned: false,
      lastAccess: 1,
      bytes: 4,
    })
    const out = await withTtsClipCache({
      appId: 'shop',
      backendId: 'speech-tts',
      text: '你好',
      synthesize: async () => ({ audioBase64: 'yes', mimeType: 'audio/mpeg' }),
    })
    assert.equal(out.audioBase64, 'yes')
  })
})

describe('ttsClipCache list and clear', () => {
  it('sums bytes by appId and clears one app including pinned rows', async () => {
    const store = createMemoryTtsClipCacheStore()
    setTtsClipCacheStoreForTests(store)
    await store.put({
      appId: HOST_TTS_CACHE_APP_ID,
      key: 'a',
      audioBase64: 'aa',
      mimeType: 'audio/mpeg',
      pinned: true,
      lastAccess: 1,
      bytes: 10,
    })
    await store.put({
      appId: 'shop',
      key: 'b',
      audioBase64: 'bb',
      mimeType: 'audio/mpeg',
      pinned: true,
      lastAccess: 2,
      bytes: 7,
    })
    await store.put({
      appId: 'shop',
      key: 'c',
      audioBase64: 'cc',
      mimeType: 'audio/mpeg',
      pinned: false,
      lastAccess: 3,
      bytes: 3,
    })
    const byApp = await ttsClipCacheBytesByAppId()
    assert.equal(byApp.get(HOST_TTS_CACHE_APP_ID), 10)
    assert.equal(byApp.get('shop'), 10)
    const cleared = await clearTtsClipCache({ appId: 'shop' })
    assert.equal(cleared, 2)
    const left = await listTtsClipCache()
    assert.equal(left.length, 1)
    assert.equal(left[0]?.appId, HOST_TTS_CACHE_APP_ID)
    assert.equal(left[0]?.pinned, true)
  })
})
