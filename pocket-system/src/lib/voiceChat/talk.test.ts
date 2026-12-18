import assert from 'node:assert/strict'
import { afterEach, before, describe, it } from 'node:test'
import {
  loadVoiceChatMessages,
  resetVoiceChatForTests,
} from './store.ts'
import { t } from '../i18n/runtime.ts'
import { ApiRequestError } from '../chatClient.ts'
import {
  buildVoiceChatMessages,
  sanitizeVoiceChatReplyForSpeech,
  voiceChatTurnsFromMessages,
} from './reply.ts'
import {
  abortVoiceChatTalkForSessionChange,
  enqueueVoiceChatTurn,
  isVoiceChatBusy,
  readVoiceChatReplyPhase,
  resetVoiceChatTalkForTests,
  retryVoiceChatReply,
  talkVoiceChat,
  type VoiceChatFailure,
} from './talk.ts'
import { resolveVoiceChatRoute } from './route.ts'

const memory = new Map<string, string>()

before(() => {
  Object.defineProperty(globalThis, 'localStorage', {
    value: {
      get length() {
        return memory.size
      },
      clear: () => memory.clear(),
      getItem: (k: string) => (memory.has(k) ? memory.get(k)! : null),
      key: (i: number) => [...memory.keys()][i] ?? null,
      removeItem: (k: string) => void memory.delete(k),
      setItem: (k: string, v: string) => void memory.set(k, String(v)),
    } satisfies Storage,
    configurable: true,
    writable: true,
  })
})

afterEach(() => {
  memory.clear()
  resetVoiceChatForTests()
  resetVoiceChatTalkForTests()
})

describe('voiceChat route', () => {
  it('pinned local never silently falls to official', () => {
    assert.equal(
      resolveVoiceChatRoute({ ondeviceReady: false, officialReady: true, pinLocal: true }),
      'none',
    )
    assert.equal(
      resolveVoiceChatRoute({ ondeviceReady: true, officialReady: true }),
      'official',
    )
    assert.equal(
      resolveVoiceChatRoute({ ondeviceReady: true, officialReady: false }),
      'ondevice',
    )
  })
})

describe('voiceChat reply helpers', () => {
  it('keeps only user/assistant turns and caps history', () => {
    const rows = Array.from({ length: 20 }, (_, i) => ({
      id: String(i),
      role: i % 2 ? 'assistant' : 'user',
      content: `m${i}`,
      createdAt: i,
    })) as never[]
    const turns = voiceChatTurnsFromMessages(rows, 6)
    assert.equal(turns.length, 6)
    assert.equal(turns.at(-1)?.content, 'm19')
    assert.equal(buildVoiceChatMessages(turns)[0]?.role, 'system')
  })

  it('maps user attachments into multimodal content parts', () => {
    const png =
      'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='
    const turns = voiceChatTurnsFromMessages([
      {
        id: '1',
        role: 'user',
        content: '',
        createdAt: 1,
        attachments: [{ id: 'a', mime: 'image/png', dataUrl: png }],
      },
    ] as never[])
    assert.equal(turns.length, 1)
    assert.ok(Array.isArray(turns[0]?.content))
  })

  it('strips markdown from the spoken reply', () => {
    assert.equal(sanitizeVoiceChatReplyForSpeech('**好** ```x```的'), '好 的')
  })
})

describe('voiceChat talk', () => {
  it('serializes turns and keeps only the latest waiting line', () => {
    assert.deepEqual(enqueueVoiceChatTurn('a', false, null), {
      play: { text: 'a' },
      pending: null,
    })
    assert.deepEqual(enqueueVoiceChatTurn('b', true, { text: 'a' }), {
      play: null,
      pending: { text: 'b' },
    })
    assert.deepEqual(enqueueVoiceChatTurn('  ', true, { text: 'a' }), {
      play: null,
      pending: { text: 'a' },
    })
  })

  it('refuses route none before appending the user line', async () => {
    const failures: VoiceChatFailure[] = []
    await talkVoiceChat('你好', {
      ready: false,
      officialReady: false,
      pinLocal: false,
      onFailure: (f) => failures.push(f),
    })
    assert.deepEqual(loadVoiceChatMessages().map((r) => r.role), [])
    assert.equal(failures.length, 1)
    assert.equal(failures[0]?.reason, 'route_unavailable')
    assert.equal(isVoiceChatBusy(), false)
  })

  it('still records the user line when official route fails after send', async () => {
    const failures: VoiceChatFailure[] = []
    await talkVoiceChat('你好', {
      ready: false,
      officialReady: true,
      pinLocal: false,
      onFailure: (f) => failures.push(f),
      officialChat: async () => {
        throw new ApiRequestError(t('errors.soft.network'), 0, 'Failed to fetch')
      },
    })
    assert.deepEqual(loadVoiceChatMessages().map((r) => r.role), ['user'])
    assert.equal(failures.length, 1)
    assert.equal(failures[0]?.reason, 'network')
    assert.notEqual(failures[0]?.message, t('voiceChat.reply.failed'))
    assert.equal(isVoiceChatBusy(), false)
  })

  it('times out a hung official reply instead of locking the composer', async () => {
    const failures: VoiceChatFailure[] = []
    await talkVoiceChat('你好', {
      officialReady: true,
      pinLocal: false,
      ready: false,
      timeoutMs: 20,
      onFailure: (f) => failures.push(f),
      officialChat: ({ signal }) =>
        new Promise<string>((_resolve, reject) => {
          if (signal.aborted) {
            reject(new DOMException('aborted', 'AbortError'))
            return
          }
          signal.addEventListener('abort', () => {
            reject(new DOMException('aborted', 'AbortError'))
          })
        }),
    })
    assert.deepEqual(loadVoiceChatMessages().map((r) => r.role), ['user'])
    assert.equal(failures.length, 1)
    assert.notEqual(failures[0]?.message, t('voiceChat.reply.failed'))
    assert.equal(isVoiceChatBusy(), false)
  })

  it('retry reuses the last user line without duplicating it', async () => {
    const failures: VoiceChatFailure[] = []
    await talkVoiceChat('再问一次', {
      officialReady: true,
      pinLocal: false,
      ready: false,
      onFailure: (f) => failures.push(f),
      officialChat: async () => {
        throw new ApiRequestError(t('errors.soft.network'), 0, 'Failed to fetch')
      },
    })
    assert.deepEqual(loadVoiceChatMessages().map((r) => r.role), ['user'])
    const ok = await retryVoiceChatReply({
      officialReady: true,
      pinLocal: false,
      ready: false,
      officialChat: async () => '收到',
    })
    assert.equal(ok, true)
    assert.deepEqual(
      loadVoiceChatMessages().map((r) => [r.role, r.content]),
      [
        ['user', '再问一次'],
        ['assistant', '收到'],
      ],
    )
    assert.equal(failures.length, 1)
  })

  it('appends the model reply after the user line', async () => {
    await talkVoiceChat('你好', {
      officialReady: true,
      pinLocal: false,
      ready: false,
      officialChat: async () => '你好呀',
    })
    assert.deepEqual(
      loadVoiceChatMessages().map((r) => [r.role, r.content]),
      [['user', '你好'], ['assistant', '你好呀']],
    )
  })

  it('drops in-flight assistant append after session abort', async () => {
    let release!: (text: string) => void
    const hung = new Promise<string>((resolve) => {
      release = resolve
    })
    const done = talkVoiceChat('切换前还在答', {
      officialReady: true,
      pinLocal: false,
      ready: false,
      officialChat: async () => hung,
    })
    // User line is written before the await; abort must block the assistant.
    await Promise.resolve()
    assert.equal(isVoiceChatBusy(), true)
    abortVoiceChatTalkForSessionChange()
    assert.equal(isVoiceChatBusy(), false)
    // Simulate a clean target workspace after transfer blank+restore.
    resetVoiceChatForTests()
    release('不应写入新账号')
    await done
    assert.deepEqual(loadVoiceChatMessages(), [])
    assert.equal(isVoiceChatBusy(), false)
  })

  it('stores user images and forwards multimodal turns to official chat', async () => {
    const png =
      'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='
    let sawImage = false
    await talkVoiceChat(
      {
        text: '看图',
        images: [{ id: 'img1', mime: 'image/png', dataUrl: png }],
      },
      {
        officialReady: true,
        pinLocal: false,
        ready: false,
        officialChat: async ({ messages }) => {
          const last = messages.at(-1)
          sawImage = Array.isArray(last?.content)
            ? last.content.some(
                (part) =>
                  typeof part === 'object' &&
                  part != null &&
                  (part as { type?: string }).type === 'image_url',
              )
            : false
          return '看到了'
        },
      },
    )
    const user = loadVoiceChatMessages()[0]
    assert.equal(user?.role, 'user')
    assert.equal(user?.attachments?.length, 1)
    assert.equal(user?.attachments?.[0]?.dataUrl, png)
    assert.equal(sawImage, true)
    assert.equal(loadVoiceChatMessages()[1]?.content, '看到了')
  })

  it('shows the user line and a busy thinking state while the reply is pending', async () => {
    let release!: (text: string) => void
    const hung = new Promise<string>((resolve) => {
      release = resolve
    })
    const done = talkVoiceChat('在吗', {
      officialReady: true,
      pinLocal: false,
      ready: false,
      officialChat: async () => hung,
    })
    await Promise.resolve()
    assert.equal(isVoiceChatBusy(), true)
    assert.equal(readVoiceChatReplyPhase(), 'thinking')
    assert.deepEqual(loadVoiceChatMessages().map((r) => r.role), ['user'])
    release('在的')
    await done
    assert.equal(isVoiceChatBusy(), false)
    assert.deepEqual(loadVoiceChatMessages().map((r) => r.role), ['user', 'assistant'])
  })
})
